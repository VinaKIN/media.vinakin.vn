begin;
-- Existing customers come in from a file; personal data leaves once a person approves. Nothing here runs by itself.
-- crm_data owns these functions, cannot log in and is bound by RLS to the tenant of the caller's session.
do $$ begin
 if not exists(select from pg_roles where rolname='crm_data') then create role crm_data nologin nosuperuser nobypassrls;end if;
 if exists(select from pg_roles where rolname='crm_data' and (rolsuper or rolbypassrls or rolcanlogin or rolcreaterole))
 or exists(select from pg_roles a where a.rolname in ('crm_runtime','crm_delivery','crm_flow','cost_reader','crm_intake','crm_web')
  and (pg_has_role(a.rolname,'crm_data','member') or pg_has_role('crm_data',a.rolname,'member')))
 then raise exception 'unsafe data role';end if;
end$$;
grant usage,create on schema crm to crm_data;

-- Adds web.privacy. Sale may look and ask within the own scope, never approve.
create or replace function crm.web_right(r text,operation text) returns boolean language sql stable security definer set search_path=pg_catalog as $$
 select exists(select from crm.identity() m join crm.grants g using(tenant,actor,position)
 where g.reviewed and g.resource='web.'||r and g.op=operation and m.position<>'dealer'
 and r in ('lead','dossier','dealer','request','event','privacy')
 and (m.position in ('manager','director') or (r in ('lead','dossier','dealer','privacy') and operation in ('read','update'))))
$$;

alter table crm.customer_profiles add column version int not null default 1 check(version>0),add column erased_at timestamptz;
alter table crm.web_leads add column contacted_at timestamptz,add column erased_at timestamptz;
alter table crm.dealer_requests add column erased_at timestamptz;

-- One row per finished import. The file itself is never stored.
create table crm.customer_imports(
 tenant uuid,id uuid default gen_random_uuid(),file_hash bytea not null check(octet_length(file_hash)=32),confirm text not null check(length(confirm)=12),
 read int not null,created int not null check(created>0),matched int not null check(matched>=0),rejected int not null check(rejected>=0),
 actor uuid not null,at timestamptz not null default clock_timestamp(),
 primary key(tenant,id),foreign key(tenant,actor) references crm.members,check(read=created+matched+rejected)
);
-- Consent of a customer who did not come through a web form. History only grows.
create table crm.customer_consents(
 tenant uuid,id uuid default gen_random_uuid(),customer uuid not null,purpose text not null check(purpose in ('contact','drawing','dealer_notice','marketing')),
 granted boolean not null,at timestamptz not null default clock_timestamp(),note text not null check(length(btrim(note)) between 1 and 500),
 import uuid,actor uuid not null,ordinal bigint generated always as identity,
 primary key(tenant,id),foreign key(tenant,customer) references crm.records,foreign key(tenant,import) references crm.customer_imports,
 foreign key(tenant,actor) references crm.members
);
create index customer_consent_subject on crm.customer_consents(tenant,customer,ordinal);
create trigger immutable before update or delete or truncate on crm.customer_imports for each statement execute function crm.immutable();
create trigger immutable before update or delete or truncate on crm.customer_consents for each statement execute function crm.immutable();
-- Provisioned by operations. Without a row the defaults of lib/web/rules.ts apply.
create table crm.web_retention(
 tenant uuid primary key,lead_months int not null default 12 check(lead_months between 1 and 120),
 drawing_days int not null default 30 check(drawing_days between 1 and 3650),erase_days int not null default 20 check(erase_days between 1 and 90)
);
-- The reason may repeat what a person said, so it is dropped once the data is gone.
create table crm.erasures(
 tenant uuid,id uuid default gen_random_uuid(),kind text not null check(kind in ('lead','request','customer','drawing','failure')),subject uuid not null,
 origin text not null check(origin in ('person','retention')),reason text check(length(reason)<=500),
 requested_by uuid not null,requested_at timestamptz not null default clock_timestamp(),due_at timestamptz not null,
 status text not null default 'open' check(status in ('open','done','refused')),decided_by uuid,decided_at timestamptz,answer text check(length(answer)<=500),
 version int not null default 1 check(version>0),ordinal bigint generated always as identity,
 primary key(tenant,id),foreign key(tenant,requested_by) references crm.members,foreign key(tenant,decided_by) references crm.members,
 check((status='open')=(decided_by is null)),check((status='open')=(decided_at is null)),
 check(status<>'refused' or coalesce(length(btrim(answer)),0)>0),check(status<>'done' or reason is null),
 check(origin='retention' or kind in ('lead','request','customer'))
);
create unique index erasure_open on crm.erasures(tenant,kind,subject) where status='open';
create index erasure_order on crm.erasures(tenant,ordinal);

do $$ declare x text; begin
 foreach x in array array['customer_imports','customer_consents','erasures'] loop
  execute format('alter table crm.%I enable row level security',x);
  execute format('alter table crm.%I force row level security',x);
  execute format('create trigger %I after insert or update or delete on crm.%I for each row execute function crm.audit_web()','log_'||x,x);
 end loop;
 alter table crm.web_retention enable row level security;
 foreach x in array array['customer_imports','customer_consents','erasures','web_retention'] loop
  execute format('revoke all on crm.%I from public,crm_runtime,crm_delivery,crm_flow,cost_reader,crm_intake,crm_web',x);
 end loop;
 foreach x in array array['customer_imports','customer_consents','erasures','web_retention','customer_profiles','web_leads','dealer_requests','web_failures','web_events','web_consents','dealers'] loop
  execute format('create policy person_data on crm.%I for all to crm_data using(tenant=(select tenant from crm.identity())) with check(tenant=(select tenant from crm.identity()))',x);
 end loop;
end$$;
create policy person_data on crm.records for select to crm_data using(resource in ('customer','deal') and tenant=(select tenant from crm.identity()));
create policy person_new on crm.records for insert to crm_data with check(resource='customer' and tenant=(select tenant from crm.identity()));
create policy person_erase on crm.records for update to crm_data using(resource in ('customer','deal') and tenant=(select tenant from crm.identity()))
 with check(resource in ('customer','deal') and tenant=(select tenant from crm.identity()));
grant select(tenant,id,resource,title,version),insert(tenant,resource,title,team,assignee),update(title,version) on crm.records to crm_data;
-- Read by the project lock trigger on crm.records. Without a policy no row is visible.
grant select on crm.project_locks to crm_data;
grant select,insert(tenant,id,name,legacy_code,phone_raw,phone,email,province,origin),update(name,phone_raw,phone,email,province,origin,erased_at,version) on crm.customer_profiles to crm_data;
grant select,update(name,phone_raw,phone,email,province,message,party,detail,status,reason,erased_at,version) on crm.web_leads to crm_data;
grant select,update(company,contact,phone_raw,phone,email,note,sale_email,status,reason,erased_at,version) on crm.dealer_requests to crm_data;
grant select,update(payload,derived,code,state) on crm.web_failures to crm_data;
grant select on crm.web_events,crm.web_consents,crm.dealers,crm.web_retention to crm_data;
grant select,insert on crm.customer_imports,crm.customer_consents to crm_data;
grant select,insert,update on crm.erasures to crm_data;
grant execute on function crm.identity(),crm.has_op(text,text),crm.record_ok(uuid,uuid,text),crm.web_right(text,text),crm.web_sees(uuid,uuid,uuid) to crm_data;

create or replace function crm.web_lead_rules() returns trigger language plpgsql set search_path=pg_catalog as $$
begin
 if new.version<>old.version+1 then raise exception 'stale' using errcode='40001';end if;
 if current_user='crm_data' then return new;end if;
 if old.status='converted' then raise exception 'already converted' using errcode='40001';end if;
 if old.erased_at is not null then raise exception 'erased' using errcode='40001';end if;
 if (new.team,new.assignee) is distinct from (old.team,old.assignee) and not crm.web_right('lead','transfer')
 then raise exception 'denied' using errcode='42501';end if;
 return new;
end$$;
create function crm.profile_rules() returns trigger language plpgsql set search_path=pg_catalog as $$
begin
 if new.version<>old.version+1 then raise exception 'stale' using errcode='40001';end if;
 return new;
end$$;
create trigger profile_rules before update on crm.customer_profiles for each row execute function crm.profile_rules();

-- Personal columns stay closed to direct writes; corrections go through privacy_correct.
grant update(contacted_at) on crm.web_leads to crm_runtime;
create policy scoped on crm.customer_consents for select to crm_runtime using(
 crm.record_ok(tenant,customer,'read') and exists(select from crm.identity() where position<>'dealer'));
create policy record on crm.customer_consents for insert to crm_runtime with check(import is null and actor=(select actor from crm.identity())
 and crm.web_right('privacy','update') and crm.record_ok(tenant,customer,'read')
 and exists(select from crm.records r where r.tenant=customer_consents.tenant and r.id=customer and r.resource='customer'));
grant select,insert(tenant,customer,purpose,granted,note,actor) on crm.customer_consents to crm_runtime;

-- Who may see one person's request. Rows about website errors and dealer requests belong to managers.
create function crm.privacy_sees(kind text,k uuid) returns boolean language sql stable security definer set search_path=pg_catalog as $$
 select exists(select from crm.identity() m where m.position<>'dealer' and case
 when kind='customer' then crm.record_ok(m.tenant,k,'read') and exists(select from crm.records r where r.tenant=m.tenant and r.id=k and r.resource='customer')
 when kind in ('lead','drawing') then exists(select from crm.web_leads l where l.tenant=m.tenant and l.id=k and crm.web_sees(l.tenant,l.team,l.assignee))
 when kind='request' then m.position in ('manager','director') and exists(select from crm.dealer_requests q where q.tenant=m.tenant and q.id=k)
 when kind='failure' then m.position in ('manager','director') and exists(select from crm.web_failures f where f.tenant=m.tenant and f.id=k)
 else false end)
$$;
create policy scoped on crm.erasures for select to crm_runtime using(
 tenant=(select tenant from crm.identity()) and crm.web_right('privacy','read') and crm.privacy_sees(kind,subject));
grant select on crm.erasures to crm_runtime;
create policy scoped on crm.web_retention for select to crm_runtime using(tenant=(select tenant from crm.identity()) and crm.web_right('privacy','read'));
grant select on crm.web_retention to crm_runtime;

-- Finds a person by exact code, phone or email, or part of a name. Matches first, then checks the scope of each match.
create function crm.privacy_find(q text,tel text) returns table(kind text,id uuid,label text,code text,at timestamptz,erased boolean)
 language plpgsql stable security definer set search_path=pg_catalog as $$
#variable_conflict use_column
declare t uuid; part text:='%'||replace(replace(replace(q,'\','\\'),'%','\%'),'_','\_')||'%';
begin
 select m.tenant into t from crm.identity() m;
 if t is null or not crm.web_right('privacy','read') then raise exception 'denied' using errcode='42501';end if;
 return query with p as materialized (select * from crm.customer_profiles p where p.tenant=t and (p.legacy_code=q or p.name ilike part or lower(p.email)=lower(q) or (tel<>'' and p.phone=tel)))
 select 'customer',p.id,p.name,p.legacy_code,null::timestamptz,p.erased_at is not null from p where crm.record_ok(t,p.id,'read')
 union all select 'lead',l.id,l.name,l.submission_id,l.received_at,l.erased_at is not null from crm.web_leads l where l.tenant=t and crm.web_right('lead','read')
  and (l.submission_id=q or l.name ilike part or lower(l.email)=lower(q) or (tel<>'' and l.phone=tel)) and crm.web_sees(t,l.team,l.assignee)
 union all select 'request',r.id,r.company,r.request_id,r.received_at,r.erased_at is not null from crm.dealer_requests r where r.tenant=t and crm.web_right('request','read')
  and (r.request_id=q or r.company ilike part or r.contact ilike part or lower(r.email)=lower(q) or (tel<>'' and r.phone=tel))
 order by 1,5 desc nulls last,3,2 limit 21;
end$$;

-- Import. The lock is taken before the known codes are read and held until the end of the transaction.
create function crm.import_tenant() returns uuid language plpgsql stable security definer set search_path=pg_catalog as $$
declare t uuid;
begin
 select tenant into t from crm.identity() where position='director' and crm.has_op('customer','import') and crm.has_op('customer','create');
 if t is null then raise exception 'denied' using errcode='42501';end if;
 return t;
end$$;
create function crm.import_known(codes text[],phones text[]) returns table(known_code text,known_phone text) language plpgsql security definer set search_path=pg_catalog as $$
declare t uuid:=crm.import_tenant();
begin
 perform pg_advisory_xact_lock(hashtextextended(t::text,11));
 return query select p.legacy_code,null::text from crm.customer_profiles p where p.tenant=t and p.legacy_code=any(codes)
  union all select distinct null::text,p.phone from crm.customer_profiles p where p.tenant=t and p.phone<>'' and p.phone=any(phones);
end$$;
create function crm.import_customers(digest bytea,confirmed text,people jsonb,matches int,rejects int) returns uuid language plpgsql security definer set search_path=pg_catalog as $$
declare t uuid:=crm.import_tenant(); who uuid; batch uuid:=gen_random_uuid(); n int:=jsonb_array_length(people); k uuid; r record;
begin
 perform pg_advisory_xact_lock(hashtextextended(t::text,11));
 select actor into strict who from crm.identity();
 insert into crm.customer_imports(tenant,id,file_hash,confirm,read,created,matched,rejected,actor) values(t,batch,digest,confirmed,n+matches+rejects,n,matches,rejects,who);
 for r in select * from jsonb_to_recordset(people) x(code text,name text,phone_raw text,phone text,email text,province text,origin text,team uuid,holder uuid,consent jsonb) loop
  insert into crm.records(tenant,resource,title,team,assignee) values(t,'customer',r.name,r.team,r.holder) returning id into k;
  insert into crm.customer_profiles(tenant,id,name,legacy_code,phone_raw,phone,email,province,origin)
  values(t,k,r.name,r.code,nullif(r.phone_raw,''),nullif(r.phone,''),nullif(r.email,''),nullif(r.province,''),nullif(r.origin,''));
  if r.consent is not null then
   insert into crm.customer_consents(tenant,customer,purpose,granted,at,note,import,actor)
   values(t,k,r.consent->>'purpose',true,(r.consent->>'at')::timestamptz,r.consent->>'source',batch,who);
  end if;
 end loop;
 return batch;
end$$;

-- What is past its period. Same rule as dueForDeletion in lib/web/rules.ts: calendar months in UTC, customers never listed.
create function crm.privacy_due() returns table(kind text,subject uuid,label text,since timestamptz,due timestamptz) language plpgsql stable security definer set search_path=pg_catalog as $$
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
 select y.kind,y.subject,y.label,y.since,y.due from y where y.due<=clock_timestamp() order by y.due,y.subject,y.kind;
end$$;

-- Replaces personal details and keeps every row, so documents, totals and the previous customer code still add up.
create function crm.erase_subject(t uuid,what text,k uuid) returns void language plpgsql set search_path=pg_catalog as $$
declare gone text:='Đã ẩn danh'; l uuid;
begin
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
  -- A deal opened from a form without a project name carries the person's name.
  update crm.records r set title=gone,version=r.version+1 from crm.web_leads w
  where w.tenant=t and w.customer=k and r.tenant=t and r.id=w.deal and r.resource='deal' and r.title=left(w.name,160) and w.erased_at is null;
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
-- Corrects the details of one person. The record title repeats the name, so both change together.
create function crm.privacy_correct(what text,k uuid,seen int,called text,tel_raw text,tel text,mail text,place text) returns void language plpgsql security definer set search_path=pg_catalog as $$
declare t uuid; n int;
begin
 select tenant into t from crm.identity();
 if t is null or not crm.web_right('privacy','update') then raise exception 'denied' using errcode='42501';end if;
 if what='lead' then
  if not crm.web_right('lead','update') then raise exception 'denied' using errcode='42501';end if;
  if not crm.privacy_sees(what,k) then raise exception 'not found' using errcode='P0002';end if;
  update crm.web_leads set name=called,phone_raw=tel_raw,phone=tel,email=mail,province=place,version=version+1
  where tenant=t and id=k and version=seen and status<>'converted' and erased_at is null;
 elsif what='customer' then
  if not crm.privacy_sees(what,k) then raise exception 'not found' using errcode='P0002';end if;
  if not crm.record_ok(t,k,'update') then raise exception 'denied' using errcode='42501';end if;
  update crm.customer_profiles set name=called,phone_raw=nullif(tel_raw,''),phone=nullif(tel,''),email=mail,province=place,version=version+1
  where tenant=t and id=k and version=seen and erased_at is null;
 else raise exception 'unknown kind' using errcode='22023';
 end if;
 get diagnostics n=row_count;
 if n<>1 then raise exception 'stale' using errcode='40001';end if;
 if what='customer' then update crm.records set title=called,version=version+1 where tenant=t and id=k and resource='customer' and title<>called;end if;
end$$;
create function crm.privacy_request(what text,k uuid,why text) returns uuid language plpgsql security definer set search_path=pg_catalog as $$
declare m crm.members; days int; made uuid;
begin
 select * into m from crm.identity();
 if m.tenant is null or not crm.web_right('privacy','update') then raise exception 'denied' using errcode='42501';end if;
 if what not in ('lead','request','customer') then raise exception 'unknown kind' using errcode='22023';end if;
 if coalesce(length(btrim(why)),0)=0 then raise exception 'reason' using errcode='22023';end if;
 if not crm.privacy_sees(what,k) then raise exception 'not found' using errcode='P0002';end if;
 -- Once there is a customer, the request is about the customer and everything linked to it.
 if exists(select from crm.web_leads where tenant=m.tenant and id=k and what='lead' and (status='converted' or erased_at is not null))
 or exists(select from crm.dealer_requests where tenant=m.tenant and id=k and what='request' and (status='accepted' or erased_at is not null))
 or exists(select from crm.customer_profiles where tenant=m.tenant and id=k and what='customer' and erased_at is not null)
 or (what='customer' and not exists(select from crm.customer_profiles where tenant=m.tenant and id=k and erased_at is null)) then raise exception 'closed' using errcode='40001';end if;
 select erase_days into days from crm.web_retention where tenant=m.tenant;
 insert into crm.erasures(tenant,kind,subject,origin,reason,requested_by,due_at)
 values(m.tenant,what,k,'person',why,m.actor,clock_timestamp()+make_interval(days=>coalesce(days,20))) returning id into made;
 return made;
end$$;
create function crm.privacy_decide(k uuid,seen int,approved boolean,checked boolean,said text) returns void language plpgsql security definer set search_path=pg_catalog as $$
declare m crm.members; e crm.erasures;
begin
 select * into m from crm.identity();
 if m.tenant is null or not crm.web_right('privacy','approve') then raise exception 'denied' using errcode='42501';end if;
 select * into e from crm.erasures where tenant=m.tenant and id=k for update;
 if e.id is null or not crm.privacy_sees(e.kind,e.subject) then raise exception 'not found' using errcode='P0002';end if;
 if e.status<>'open' or e.version<>seen then raise exception 'stale' using errcode='40001';end if;
 if approved then
  -- Orders and debts are not linked to customers here, so a person has to state they were looked at.
  if e.kind='customer' and checked is not true then raise exception 'documents' using errcode='22023';end if;
  perform crm.erase_subject(m.tenant,e.kind,e.subject);
 end if;
 update crm.erasures set status=case when approved then 'done' else 'refused' end,reason=case when not approved then reason end,answer=case when not approved then said end,
  decided_by=m.actor,decided_at=clock_timestamp(),version=version+1 where tenant=m.tenant and id=k;
end$$;
-- Approves items that are due right now. One that is not makes the whole call fail.
create function crm.privacy_expire(kinds text[],ids uuid[]) returns int language plpgsql security definer set search_path=pg_catalog as $$
declare m crm.members; r record; n int:=0;
begin
 select * into m from crm.identity();
 for r in select d.* from (select distinct * from unnest(kinds,ids) u(what,k)) u left join crm.privacy_due() d on d.kind=u.what and d.subject=u.k loop
  if r.kind is null then raise exception 'not due' using errcode='40001';end if;
  perform crm.erase_subject(m.tenant,r.kind,r.subject);
  insert into crm.erasures(tenant,kind,subject,origin,requested_by,due_at,status,decided_by,decided_at)
  values(m.tenant,r.kind,r.subject,'retention',m.actor,r.due,'done',m.actor,clock_timestamp());
  n:=n+1;
 end loop;
 return n;
end$$;

do $$ declare f regprocedure; begin
 revoke all on function crm.profile_rules() from public;
 foreach f in array array['crm.privacy_sees(text,uuid)','crm.privacy_find(text,text)','crm.import_tenant()','crm.import_known(text[],text[])','crm.import_customers(bytea,text,jsonb,int,int)',
  'crm.privacy_due()','crm.erase_subject(uuid,text,uuid)','crm.privacy_correct(text,uuid,int,text,text,text,text,text)','crm.privacy_request(text,uuid,text)','crm.privacy_decide(uuid,int,boolean,boolean,text)',
  'crm.privacy_expire(text[],uuid[])']::regprocedure[] loop
  execute format('revoke all on function %s from public',f);
  execute format('alter function %s owner to crm_data',f);
  if f not in ('crm.import_tenant()'::regprocedure,'crm.erase_subject(uuid,text,uuid)'::regprocedure) then
   execute format('grant execute on function %s to crm_runtime',f);
  end if;
 end loop;
end$$;
revoke create on schema crm from crm_data;

do $$ begin
 if exists(select from pg_class c join pg_roles r on r.oid=c.relowner where c.relnamespace in ('crm'::regnamespace,'vault'::regnamespace,'authn'::regnamespace) and r.rolname='crm_data')
 or exists(select from pg_proc p where p.pronamespace='crm'::regnamespace and p.proname<>'web_accept' and has_function_privilege('crm_intake',p.oid,'execute'))
 or exists(select from pg_class c where c.relnamespace in ('vault'::regnamespace,'authn'::regnamespace) and c.relkind in ('r','v','m','p') and has_table_privilege('crm_data',c.oid,'select,insert,update,delete,truncate'))
 or exists(select from pg_class c where c.relnamespace='crm'::regnamespace and c.relkind='r' and has_table_privilege('crm_data',c.oid,'delete,truncate'))
 or has_table_privilege('crm_runtime','crm.erasures','insert,update,delete')
 then raise exception 'Data role has too many rights';end if;
end$$;
commit;
