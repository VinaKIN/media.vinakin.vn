begin;
-- Repairs found while reviewing 010 to 012. Nothing here opens a channel or widens a right of the machine roles.
grant usage,create on schema crm to crm_data,crm_web;

-- A form and a dealer request are numbered separately by a website, so the same number may name two people.
alter table crm.dealer_requests drop constraint dealer_requests_tenant_source_request_id_key;
create unique index dealer_request_number on crm.dealer_requests(tenant,source,request_id) where lead is null;
create unique index dealer_request_form on crm.dealer_requests(tenant,lead) where lead is not null;

-- A form can also become a customer through its dealer request, and then there is no deal yet.
do $$ declare c text; begin
 select conname into strict c from pg_constraint where conrelid='crm.web_leads'::regclass and contype='c'
  and pg_get_constraintdef(oid) like '%converted%' and pg_get_constraintdef(oid) like '%deal IS NOT NULL%';
 execute format('alter table crm.web_leads drop constraint %I',c);
end$$;
alter table crm.web_leads add constraint web_lead_deal check(deal is null or status='converted'),
 add constraint web_lead_customer check(status<>'converted' or customer is not null);

create policy person_data on crm.dealer_accounts for select to crm_data using(tenant=(select tenant from crm.identity()));
grant select on crm.dealer_accounts to crm_data;
grant insert on crm.web_consents to crm_data;
grant update(customer,replied_at) on crm.web_leads to crm_data;
grant update(province) on crm.dealer_requests to crm_data;

-- Deciding a dealer request answers the form behind it.
create function crm.request_settled() returns trigger language plpgsql security definer set search_path=pg_catalog as $$
begin
 if new.status='accepted' then
  update crm.web_leads set status='converted',customer=(select d.customer from crm.dealers d where d.tenant=new.tenant and d.id=new.dealer),
   replied_at=coalesce(replied_at,clock_timestamp()),version=version+1
  where tenant=new.tenant and id=new.lead and status<>'converted' and erased_at is null;
 else
  update crm.web_leads set replied_at=clock_timestamp(),version=version+1
  where tenant=new.tenant and id=new.lead and status='new' and replied_at is null and erased_at is null;
 end if;
 return null;
end$$;
create trigger request_settled after update on crm.dealer_requests for each row
 when(old.status='open' and new.status<>'open' and new.lead is not null and new.erased_at is null) execute function crm.request_settled();

-- The latest answer about being contacted, wherever this person gave it: the form, the dealer request,
-- the customer's file or a dealer's web account. Null when nobody asked. Within one instant a refusal wins.
create function crm.person_contact(what text,k uuid) returns boolean language sql stable security definer set search_path=pg_catalog as $$
 with m as (select tenant from crm.identity() where crm.privacy_sees(what,k)),
 form as (select l.tenant,l.source,l.submission_id from m join crm.web_leads l on l.tenant=m.tenant and l.id=case what
  when 'lead' then k when 'request' then (select q.lead from crm.dealer_requests q where q.tenant=m.tenant and q.id=k) end),
 who as (select m.tenant,crm.person_customer(what,k) customer from m)
 select c.granted from (
  select w.granted,w.at from form f join crm.web_consents w on w.tenant=f.tenant and w.source=f.source and w.subject='submission' and w.ref=f.submission_id and w.purpose='contact'
  union all select w.granted,w.at from m join crm.dealer_requests q on q.tenant=m.tenant and q.id=k and what='request' and q.lead is null
   join crm.web_consents w on w.tenant=q.tenant and w.source=q.source and w.subject='request' and w.ref=q.request_id and w.purpose='contact'
  union all select s.granted,s.at from who join crm.customer_consents s on s.tenant=who.tenant and s.customer=who.customer and s.purpose='contact'
  union all select w.granted,w.at from who join crm.dealers d on d.tenant=who.tenant and d.customer=who.customer
   join crm.dealer_accounts a on a.tenant=d.tenant and a.dealer=d.id
   join crm.web_consents w on w.tenant=a.tenant and w.source=a.source and w.subject='dealer' and w.ref=a.dealer_ref and w.purpose='contact'
 ) c order by c.at desc,c.granted limit 1
$$;
-- What a dealer request's person says to staff, kept where that person's answers already are.
create function crm.privacy_consent(k uuid,aim text,agreed boolean,why text) returns void language plpgsql security definer set search_path=pg_catalog as $$
declare m crm.members; q crm.dealer_requests; code text;
begin
 select * into m from crm.identity();
 if m.tenant is null or not crm.web_right('privacy','update') then raise exception 'denied' using errcode='42501';end if;
 if not crm.privacy_sees('request',k) then raise exception 'not found' using errcode='P0002';end if;
 select * into q from crm.dealer_requests where tenant=m.tenant and id=k;
 if q.erased_at is not null or crm.person_customer('request',k) is not null then raise exception 'closed' using errcode='40001';end if;
 select submission_id into code from crm.web_leads where tenant=m.tenant and id=q.lead;
 insert into crm.web_consents(tenant,source,subject,ref,purpose,granted,note,actor)
 values(m.tenant,q.source,case when code is null then 'request' else 'submission' end,coalesce(code,q.request_id),aim,agreed,why,m.actor);
end$$;

-- Same as in 011, plus: dealer requests can be corrected, and a form and its dealer request change together.
create or replace function crm.privacy_correct(what text,k uuid,seen int,called text,tel_raw text,tel text,mail text,place text) returns void language plpgsql security definer set search_path=pg_catalog as $$
declare t uuid; n int; born uuid;
begin
 select tenant into t from crm.identity();
 if t is null or not crm.web_right('privacy','update') then raise exception 'denied' using errcode='42501';end if;
 if what='lead' then
  if not crm.web_right('lead','update') then raise exception 'denied' using errcode='42501';end if;
  if not crm.privacy_sees(what,k) then raise exception 'not found' using errcode='P0002';end if;
  update crm.web_leads set name=called,phone_raw=tel_raw,phone=tel,email=mail,province=place,version=version+1
  where tenant=t and id=k and version=seen and status<>'converted' and erased_at is null;
  get diagnostics n=row_count;
  born:=k;
 elsif what='request' then
  if not crm.privacy_sees(what,k) then raise exception 'not found' using errcode='P0002';end if;
  -- The company is not a person. It changes only when the form gave one name for both.
  update crm.dealer_requests set company=case when company=contact then called else company end,contact=called,
   phone_raw=tel_raw,phone=tel,email=mail,province=place,version=version+1
  where tenant=t and id=k and version=seen and status<>'accepted' and erased_at is null returning lead into born;
  get diagnostics n=row_count;
  if n=1 then
   update crm.web_leads set name=called,phone_raw=tel_raw,phone=tel,email=mail,province=place,version=version+1
   where tenant=t and id=born and status<>'converted' and erased_at is null;
  end if;
 elsif what='customer' then
  if not crm.privacy_sees(what,k) then raise exception 'not found' using errcode='P0002';end if;
  if not crm.record_ok(t,k,'update') then raise exception 'denied' using errcode='42501';end if;
  update crm.customer_profiles set name=called,phone_raw=nullif(tel_raw,''),phone=nullif(tel,''),email=mail,province=place,version=version+1
  where tenant=t and id=k and version=seen and erased_at is null;
  get diagnostics n=row_count;
 else raise exception 'unknown kind' using errcode='22023';
 end if;
 if n<>1 then raise exception 'stale' using errcode='40001';end if;
 if what='lead' then
  update crm.dealer_requests set company=case when company=contact then called else company end,contact=called,
   phone_raw=tel_raw,phone=tel,email=mail,province=place,version=version+1
  where tenant=t and lead=born and status<>'accepted' and erased_at is null;
 elsif what='customer' then
  update crm.records set title=called,version=version+1 where tenant=t and id=k and resource='customer' and title<>called;
 end if;
end$$;

-- Same as in 011, plus: a person who became a customer, through either the form or the dealer request, is never listed.
create or replace function crm.privacy_due() returns table(kind text,subject uuid,label text,since timestamptz,due timestamptz) language plpgsql stable security definer set search_path=pg_catalog as $$
#variable_conflict use_column
declare t uuid; months int; days int;
begin
 select m.tenant into t from crm.identity() m;
 if t is null or not crm.web_right('privacy','approve') then raise exception 'denied' using errcode='42501';end if;
 select r.lead_months,r.drawing_days into months,days from (select t tenant) a left join crm.web_retention r using(tenant);
 months:=coalesce(months,12);days:=coalesce(days,30);
 return query with x as (
  select 'lead' kind,l.id subject,l.name label,greatest(l.received_at,l.replied_at,l.contacted_at,(select max(c.at) from crm.web_consents c
   where c.tenant=t and c.source=l.source and c.subject='submission' and c.ref=l.submission_id)) since,true monthly
  from crm.web_leads l where l.tenant=t and l.status<>'converted' and l.erased_at is null and crm.web_sees(t,l.team,l.assignee)
  union all select 'request',q.id,q.company,q.received_at,true from crm.dealer_requests q left join crm.web_leads l on l.tenant=q.tenant and l.id=q.lead
  where q.tenant=t and q.status<>'accepted' and q.erased_at is null and (q.lead is null or l.status='converted')
  union all select 'drawing',l.id,l.name,l.received_at,false from crm.web_leads l where l.tenant=t and l.detail ? 'file_ref' and crm.web_sees(t,l.team,l.assignee)
  union all select 'failure',f.id,e.ref,e.received_at,true from crm.web_failures f join crm.web_events e using(tenant,id) where f.tenant=t and f.state='open'
 ), y as (select x.kind,x.subject,x.label,x.since,(x.since at time zone 'UTC'+case when x.monthly then make_interval(months=>months) else make_interval(days=>days) end) at time zone 'UTC' due from x)
 select y.kind,y.subject,y.label,y.since,y.due from y where y.due<=clock_timestamp()
  and case when y.kind in ('lead','request') then crm.person_customer(y.kind,y.subject) is null else true end order by y.due,y.subject,y.kind;
end$$;

-- Same as in 011, plus: a failed event of the same person goes too, and every deal opened from a form loses its title.
create or replace function crm.erase_subject(t uuid,what text,k uuid) returns void language plpgsql set search_path=pg_catalog as $$
declare gone text:='Đã ẩn danh'; l uuid; tel text; mail text;
begin
 if what='lead' then select phone,email into tel,mail from crm.web_leads where tenant=t and id=k;
 elsif what='request' then select phone,email into tel,mail from crm.dealer_requests where tenant=t and id=k;
 elsif what='customer' then select phone,email into tel,mail from crm.customer_profiles where tenant=t and id=k;
 end if;
 -- Trying such an event again would bring the details back.
 update crm.web_failures set payload=null,derived=null,code='erased',state='done' where tenant=t and state='open'
  and ((tel<>'' and derived->>'phone'=tel) or (mail<>'' and lower(payload->>'email')=lower(mail)));
 if what='drawing' then
  update crm.web_leads set detail=detail-'file_ref',version=version+1 where tenant=t and id=k and detail ? 'file_ref';
 elsif what='failure' then
  update crm.web_failures set payload=null,derived=null,code='erased',state='done' where tenant=t and id=k and state='open';
 elsif what='request' then
  select lead into l from crm.dealer_requests where tenant=t and id=k;
  if exists(select from crm.web_leads where tenant=t and id=l and status<>'converted') then perform crm.erase_subject(t,'lead',l);end if;
  update crm.dealer_requests set company=gone,contact=gone,phone_raw='',phone='',email=null,note=null,sale_email=null,
   status=case when status='accepted' then status else 'rejected' end,reason=case when status<>'accepted' then gone end,erased_at=clock_timestamp(),version=version+1
  where tenant=t and id=k and erased_at is null;
 elsif what='lead' then
  update crm.web_leads set name=gone,phone_raw='',phone='',email=null,message=null,party=null,detail='{}',
   status=case when status='converted' then status else 'rejected' end,reason=case when status<>'converted' then gone end,erased_at=clock_timestamp(),version=version+1
  where tenant=t and id=k and erased_at is null;
  update crm.dealer_requests set company=gone,contact=gone,phone_raw='',phone='',email=null,note=null,sale_email=null,
   status=case when status='accepted' then status else 'rejected' end,reason=case when status<>'accepted' then gone end,erased_at=clock_timestamp(),version=version+1
  where tenant=t and lead=k and erased_at is null;
 elsif what='customer' then
  -- A deal opened from a form is titled with what that person typed.
  update crm.records r set title=gone,version=r.version+1 from crm.web_leads w
  where w.tenant=t and w.customer=k and r.tenant=t and r.id=w.deal and r.resource='deal' and r.title<>gone;
  for l in select w.id from crm.web_leads w where w.tenant=t and w.customer=k loop perform crm.erase_subject(t,'lead',l);end loop;
  for l in select q.id from crm.dealer_requests q join crm.dealers d on d.tenant=q.tenant and d.id=q.dealer where q.tenant=t and d.customer=k loop perform crm.erase_subject(t,'request',l);end loop;
  update crm.records set title=gone,version=version+1 where tenant=t and id=k and resource='customer' and title<>gone;
  update crm.customer_profiles set name=gone,phone_raw=null,phone=null,email=null,origin=case when origin like 'web:%' then origin end,erased_at=clock_timestamp(),version=version+1
  where tenant=t and id=k and erased_at is null;
 else raise exception 'unknown kind' using errcode='22023';
 end if;
 -- Earlier requests about the same person may repeat what they said. Anything still open is settled by this.
 update crm.erasures set status=case when status='open' then 'done' else status end,reason=null,answer=case when answer is not null then gone end,
  decided_by=coalesce(decided_by,(select actor from crm.identity())),decided_at=coalesce(decided_at,clock_timestamp()),version=version+1
 where tenant=t and (status='open' or reason is not null or answer is not null)
  and ((kind=what and subject=k) or (what='lead' and kind='request' and subject in (select id from crm.dealer_requests where tenant=t and lead=k)));
end$$;

-- Same as in 010, plus: a dealer request is known by its own number only, and a form never outranks what was said after it.
create or replace function crm.web_apply(t uuid,src text,ev uuid,kind text,occurred timestamptz,d jsonb,x jsonb) returns text[]
 language plpgsql set search_path=pg_catalog as $$
declare grp uuid; who uuid; k uuid; held uuid; cur crm.web_dossiers; mapped text;
begin
 if kind='lead.submitted' then
  if exists(select from crm.web_leads where tenant=t and source=src and submission_id=d->>'submission_id') then return array['repeat',null];end if;
  -- Same rule as assignLead in lib/web/rules.ts: by province, then whoever holds the fewest new leads.
  select r.team,r.assignee into grp,who from crm.web_routes r where r.tenant=t and r.province=d->>'province' and crm.web_active(t,r.team,r.assignee)
  order by (select count(*) from crm.web_leads l where l.tenant=t and l.assignee=r.assignee and l.status='new'),r.assignee::text collate "C" limit 1;
  insert into crm.web_leads(tenant,source,submission_id,form,name,phone_raw,phone,email,province,message,party,detail,respond_by,team,assignee)
  values(t,src,d->>'submission_id',d->>'form',d->>'name',d->>'phone',x->>'phone',d->>'email',d->>'province',d->>'message',d->>'party',
   d-array['submission_id','form','name','phone','email','province','message','party','consent'],(x->>'respond_by')::timestamptz,grp,who) returning id into k;
  -- What was said later may arrive first. The form itself is always the earliest answer, whatever its clock says.
  perform crm.web_consent(t,src,'submission',d->>'submission_id',d->'consent',least((d#>>'{consent,at}')::timestamptz,(select min(w.at) from crm.web_consents w
   where w.tenant=t and w.source=src and w.subject='submission' and w.ref=d->>'submission_id' and w.purpose=d#>>'{consent,purpose}')),ev);
  if d->>'form'='footer' and d->>'party'='dealer' then
   insert into crm.dealer_requests(tenant,source,request_id,company,contact,phone_raw,phone,email,province,note,lead)
   values(t,src,d->>'submission_id',d->>'name',d->>'name',d->>'phone',x->>'phone',d->>'email',d->>'province',d->>'message',k);
  end if;
 elsif kind='dealer.requested' then
  if exists(select from crm.dealer_requests where tenant=t and source=src and request_id=d->>'request_id' and lead is null) then return array['repeat',null];end if;
  insert into crm.dealer_requests(tenant,source,request_id,company,contact,phone_raw,phone,email,note,sale_email)
  values(t,src,d->>'request_id',d->>'company_name',d->>'contact_name',d->>'phone',x->>'phone',d->>'email',d->>'note',d->>'sale_email');
  perform crm.web_consent(t,src,'request',d->>'request_id',d->'consent',(d#>>'{consent,at}')::timestamptz,ev);
 elsif kind='dossier.upserted' then
  select * into cur from crm.web_dossiers where tenant=t and source=src and dossier_code=d->>'dossier_code' for update;
  if cur.id is not null and (d->>'revision')::int<=cur.revision then return array['late',null];end if;
  select dealer into held from crm.dealer_accounts where tenant=t and source=src and dealer_ref=d->>'dealer_ref';
  -- A stage a person chose for an unknown value stays while the web still sends that value.
  mapped:=coalesce(x->>'stage',case when cur.stage_raw=d->>'stage' then cur.stage end);
  if cur.id is null then
   insert into crm.web_dossiers(tenant,source,dossier_code,dealer_ref,stage_raw,stage,stage_since,est_value_vnd,updated_at,revision,dossier_url,
    project_name,province,brand,product_groups,deliverables,approach,pending_approvals,dealer)
   values(t,src,d->>'dossier_code',d->>'dealer_ref',d->>'stage',mapped,(d->>'updated_at')::timestamptz,(d->>'est_value_vnd')::bigint,(d->>'updated_at')::timestamptz,
    (d->>'revision')::int,d->>'dossier_url',d->>'project_name',d->>'province',d->>'brand',coalesce(d->'product_groups','[]'),coalesce(d->'deliverables','[]'),
    d->>'approach',coalesce((d->>'pending_approvals')::int,0),held);
  else
   update crm.web_dossiers set dealer_ref=d->>'dealer_ref',stage_raw=d->>'stage',stage=mapped,
    stage_since=case when stage_raw=d->>'stage' then stage_since else (d->>'updated_at')::timestamptz end,
    est_value_vnd=(d->>'est_value_vnd')::bigint,updated_at=(d->>'updated_at')::timestamptz,revision=(d->>'revision')::int,dossier_url=d->>'dossier_url',
    project_name=coalesce(d->>'project_name',project_name),province=coalesce(d->>'province',province),brand=coalesce(d->>'brand',brand),
    product_groups=coalesce(d->'product_groups',product_groups),deliverables=coalesce(d->'deliverables',deliverables),approach=coalesce(d->>'approach',approach),
    pending_approvals=coalesce((d->>'pending_approvals')::int,0),dealer=held,version=version+1 where tenant=t and id=cur.id;
  end if;
  if held is null then return array['pending','unknown_dealer'];end if;
  if mapped is null then return array['pending','unknown_stage'];end if;
 elsif kind='consent.changed' then
  -- Kept even when the subject is still unknown, so a withdrawal that overtakes its form is not lost.
  if d ? 'submission_id' then
   perform crm.web_consent(t,src,'submission',d->>'submission_id',d,occurred,ev);
   if not exists(select from crm.web_leads where tenant=t and source=src and submission_id=d->>'submission_id') then return array['pending','unknown_subject'];end if;
  else
   perform crm.web_consent(t,src,'dealer',d->>'dealer_ref',d,occurred,ev);
   if not exists(select from crm.dealer_accounts where tenant=t and source=src and dealer_ref=d->>'dealer_ref') then return array['pending','unknown_subject'];end if;
  end if;
 else raise exception 'unknown type' using errcode='22023';
 end if;
 return array['applied',null];
end$$;

do $$ declare f regprocedure; begin
 foreach f in array array['crm.request_settled()','crm.person_contact(text,uuid)','crm.privacy_consent(uuid,text,boolean,text)']::regprocedure[] loop
  execute format('revoke all on function %s from public',f);
  execute format('alter function %s owner to crm_data',f);
 end loop;
end$$;
grant execute on function crm.person_contact(text,uuid),crm.privacy_consent(uuid,text,boolean,text) to crm_runtime;
revoke create on schema crm from crm_data,crm_web;

do $$ begin
 if exists(select from pg_proc p where p.pronamespace='crm'::regnamespace and (p.proname like 'person\_%' or p.proname like 'privacy\_%' or p.proname in ('erase_subject','request_settled'))
  and pg_get_userbyid(p.proowner)<>'crm_data')
 or (select pg_get_userbyid(proowner) from pg_proc where oid='crm.web_apply(uuid,text,uuid,text,timestamptz,jsonb,jsonb)'::regprocedure)<>'crm_web'
 or exists(select from pg_proc p where p.pronamespace='crm'::regnamespace and p.proname<>'web_accept' and has_function_privilege('crm_intake',p.oid,'execute'))
 or has_function_privilege('crm_runtime','crm.erase_subject(uuid,text,uuid)','execute')
 or has_function_privilege('crm_runtime','crm.web_apply(uuid,text,uuid,text,timestamptz,jsonb,jsonb)','execute')
 or has_schema_privilege('crm_data','crm','create') or has_schema_privilege('crm_web','crm','create')
 then raise exception 'Unsafe repaired functions';end if;
end$$;
commit;
