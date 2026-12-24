begin;
-- Leads and dealer dossiers sent by the public websites. Off until operations enable a channel.
-- crm_intake may call one function. crm_web owns that function, cannot log in and is bound by RLS.
do $$ begin
 if not exists(select from pg_roles where rolname='crm_intake') then create role crm_intake nologin nosuperuser nobypassrls;end if;
 if not exists(select from pg_roles where rolname='crm_web') then create role crm_web nologin nosuperuser nobypassrls;end if;
 if exists(select from pg_roles where rolname in ('crm_intake','crm_web') and (rolsuper or rolbypassrls or rolcanlogin or rolcreaterole))
 or exists(select from pg_roles a cross join pg_roles b where a.rolname<>b.rolname
  and a.rolname in ('crm_runtime','crm_delivery','crm_flow','cost_reader','crm_intake','crm_web')
  and b.rolname in ('crm_runtime','crm_delivery','crm_flow','cost_reader','crm_intake','crm_web')
  and 'crm_intake' in (a.rolname,b.rolname) and pg_has_role(a.rolname,b.rolname,'member'))
 or exists(select from pg_roles a where a.rolname in ('crm_runtime','crm_delivery','crm_flow','cost_reader') and pg_has_role(a.rolname,'crm_web','member'))
 then raise exception 'unsafe intake role';end if;
end$$;
grant usage on schema crm to crm_intake;
grant usage,create on schema crm to crm_web;

-- Independent reviewed grants (resource web.*). Dealers never qualify, whatever was granted.
create function crm.web_right(r text,operation text) returns boolean language sql stable security definer set search_path=pg_catalog as $$
 select exists(select from crm.identity() m join crm.grants g using(tenant,actor,position)
 where g.reviewed and g.resource='web.'||r and g.op=operation and m.position<>'dealer'
 and r in ('lead','dossier','dealer','request','event')
 and (m.position in ('manager','director') or (r in ('lead','dossier','dealer') and operation in ('read','update'))))
$$;
-- Rows nobody holds yet belong to the managers' queue.
create function crm.web_sees(t uuid,grp uuid,who uuid) returns boolean language sql stable security definer set search_path=pg_catalog as $$
 select exists(select from crm.identity() m where m.tenant=t and case m.position when 'director' then true
 when 'manager' then m.team=grp or (grp is null and who is null) when 'sale' then m.actor=who else false end)
$$;
create function crm.web_active(t uuid,grp uuid,who uuid) returns boolean language sql stable security definer set search_path=pg_catalog as $$
 select exists(select from crm.role_contexts c join crm.members m using(tenant,actor)
 where c.tenant=t and c.actor=who and c.team=grp and c.position='sale' and c.active and m.enabled)
$$;
revoke all on function crm.web_right(text,text),crm.web_sees(uuid,uuid,uuid),crm.web_active(uuid,uuid,uuid) from public;
grant execute on function crm.web_right(text,text),crm.web_sees(uuid,uuid,uuid) to crm_runtime,crm_web;
grant execute on function crm.web_active(uuid,uuid,uuid) to crm_web;
grant execute on function crm.identity() to crm_web;

-- Provisioned explicitly by operations. A key alone cannot open a channel.
create table crm.web_channels(
 tenant uuid,source text check(source ~ '^[a-z][a-z0-9_-]{1,30}$'),enabled boolean not null default false,
 primary key(tenant,source)
);
create table crm.web_routes(
 tenant uuid,province text check(length(btrim(province)) between 1 and 80),assignee uuid,team uuid not null,
 primary key(tenant,province,assignee),foreign key(tenant,assignee) references crm.members
);
create table crm.web_staff(
 tenant uuid,actor uuid,label text not null check(length(btrim(label)) between 1 and 80),
 primary key(tenant,actor),foreign key(tenant,actor) references crm.members
);
create table crm.web_counts(
 tenant uuid,source text,day date,duplicates int not null default 0,conflicts int not null default 0,
 primary key(tenant,source,day),foreign key(tenant,source) references crm.web_channels
);

-- Personal details of a customer record. The previous customer code is kept character for character.
create table crm.customer_profiles(
 tenant uuid,id uuid,name text not null check(length(name) between 1 and 160),legacy_code text check(length(legacy_code) between 1 and 80),
 phone_raw text check(length(phone_raw)<=60),phone text check(length(phone)<=30),email text check(length(email)<=254),
 province text check(length(province)<=80),origin text check(length(origin)<=120),
 primary key(tenant,id),unique(tenant,legacy_code),foreign key(tenant,id) references crm.records
);
create index customer_phone on crm.customer_profiles(tenant,phone);
create index customer_email on crm.customer_profiles(tenant,lower(email));

-- No names, phones or messages here. The content of a failed event waits in web_failures only.
create table crm.web_events(
 tenant uuid,id uuid,source text not null,event_id uuid not null,
 type text not null check(type in ('lead.submitted','dealer.requested','dossier.upserted','consent.changed')),
 ref text not null check(length(ref) between 1 and 80),occurred_at timestamptz not null,
 received_at timestamptz not null default clock_timestamp(),content_hash bytea not null check(octet_length(content_hash)=32),
 outcome text not null check(outcome in ('applied','repeat','late','pending','failed')),code text check(length(code)<=40),
 ordinal bigint generated always as identity,
 primary key(tenant,id),unique(tenant,source,event_id),foreign key(tenant,source) references crm.web_channels
);
create index web_event_order on crm.web_events(tenant,ordinal);
create trigger immutable before update or delete or truncate on crm.web_events for each statement execute function crm.immutable();
create table crm.web_failures(
 tenant uuid,id uuid,payload jsonb,derived jsonb,code text not null check(length(code)<=40),attempts int not null default 1,
 state text not null default 'open' check(state in ('open','done')),
 primary key(tenant,id),foreign key(tenant,id) references crm.web_events,
 check((state='open')=(payload is not null)),check(state='open' or derived is null)
);
create table crm.web_leads(
 tenant uuid,id uuid default gen_random_uuid(),source text not null,submission_id text not null check(length(submission_id) between 1 and 80),
 form text not null check(form in ('contact','sample_box','showroom','documents','drawing_consult','footer','advice')),
 name text not null check(length(name) between 1 and 160),phone_raw text not null check(length(phone_raw)<=30),phone text not null check(length(phone)<=30),
 email text check(length(email)<=254),province text check(length(province)<=80),message text check(length(message)<=4000),
 party text,detail jsonb not null default '{}' check(jsonb_typeof(detail)='object'),
 received_at timestamptz not null default clock_timestamp(),respond_by timestamptz not null,replied_at timestamptz,
 status text not null default 'new' check(status in ('new','contacting','qualified','converted','rejected')),reason text check(length(reason)<=500),
 team uuid,assignee uuid,customer uuid,deal uuid,version int not null default 1 check(version>0),
 ordinal bigint generated always as identity,
 primary key(tenant,id),unique(tenant,source,submission_id),foreign key(tenant,source) references crm.web_channels,
 foreign key(tenant,assignee) references crm.members,foreign key(tenant,customer) references crm.records,foreign key(tenant,deal) references crm.records,
 check((assignee is null)=(team is null)),check(status<>'rejected' or coalesce(length(btrim(reason)),0)>0),
 check((status='converted')=(deal is not null)),check(deal is null or customer is not null)
);
create index web_lead_order on crm.web_leads(tenant,ordinal);
create index web_lead_holder on crm.web_leads(tenant,assignee) where status='new';
create table crm.dealers(
 tenant uuid,id uuid default gen_random_uuid(),customer uuid not null,joined date not null default current_date,
 status text not null default 'active' check(status in ('active','paused')),version int not null default 1 check(version>0),
 ordinal bigint generated always as identity,
 primary key(tenant,id),unique(tenant,customer),foreign key(tenant,customer) references crm.records
);
-- One dealer may hold several web accounts; an account belongs to one dealer.
create table crm.dealer_accounts(
 tenant uuid,id uuid default gen_random_uuid(),source text not null,dealer_ref text not null check(length(dealer_ref) between 1 and 80),
 dealer uuid not null,linked_by uuid not null,linked_at timestamptz not null default clock_timestamp(),
 primary key(tenant,id),unique(tenant,source,dealer_ref),foreign key(tenant,source) references crm.web_channels,
 foreign key(tenant,dealer) references crm.dealers,foreign key(tenant,linked_by) references crm.members
);
create table crm.dealer_requests(
 tenant uuid,id uuid default gen_random_uuid(),source text not null,request_id text not null check(length(request_id) between 1 and 80),
 company text not null check(length(company) between 1 and 200),contact text not null check(length(contact) between 1 and 160),
 phone_raw text not null check(length(phone_raw)<=30),phone text not null check(length(phone)<=30),email text check(length(email)<=254),
 province text check(length(province)<=80),note text check(length(note)<=4000),sale_email text check(length(sale_email)<=254),lead uuid,
 received_at timestamptz not null default clock_timestamp(),
 status text not null default 'open' check(status in ('open','accepted','rejected')),reason text check(length(reason)<=500),
 dealer uuid,version int not null default 1 check(version>0),ordinal bigint generated always as identity,
 primary key(tenant,id),unique(tenant,source,request_id),foreign key(tenant,source) references crm.web_channels,
 foreign key(tenant,lead) references crm.web_leads,foreign key(tenant,dealer) references crm.dealers,
 check((status='accepted')=(dealer is not null)),check(status<>'rejected' or coalesce(length(btrim(reason)),0)>0)
);
create table crm.web_dossiers(
 tenant uuid,id uuid default gen_random_uuid(),source text not null,dossier_code text not null check(length(dossier_code) between 1 and 80),
 dealer_ref text not null check(length(dealer_ref) between 1 and 80),stage_raw text not null check(length(stage_raw)<=80),
 stage text check(stage in ('intake','technical','quoting','consulting','supply_check','contract','production','delivery','installation','settlement','aftercare','done','failed')),
 stage_since timestamptz not null,est_value_vnd bigint check(est_value_vnd>=0),updated_at timestamptz not null,revision int not null check(revision>0),
 dossier_url text not null check(dossier_url ~ '^https://' and length(dossier_url)<=500),
 project_name text check(length(project_name)<=200),province text check(length(province)<=80),brand text check(length(brand)<=80),
 product_groups jsonb not null default '[]' check(jsonb_typeof(product_groups)='array'),
 deliverables jsonb not null default '[]' check(jsonb_typeof(deliverables)='array'),
 approach text check(approach in ('as_submitted','propose')),pending_approvals int not null default 0 check(pending_approvals between 0 and 1000),
 received_at timestamptz not null default clock_timestamp(),dealer uuid,deal uuid,version int not null default 1 check(version>0),
 ordinal bigint generated always as identity,
 primary key(tenant,id),unique(tenant,source,dossier_code),foreign key(tenant,source) references crm.web_channels,
 foreign key(tenant,dealer) references crm.dealers,foreign key(tenant,deal) references crm.records
);
create index web_dossier_account on crm.web_dossiers(tenant,source,dealer_ref);
create index web_dossier_order on crm.web_dossiers(tenant,ordinal);
-- History only grows. The latest entry per purpose decides, see hasConsent in lib/web/rules.ts.
create table crm.web_consents(
 tenant uuid,id uuid default gen_random_uuid(),source text not null,subject text not null check(subject in ('submission','request','dealer')),
 ref text not null check(length(ref) between 1 and 80),purpose text not null check(purpose in ('contact','drawing','dealer_notice','marketing')),
 granted boolean not null,at timestamptz not null default clock_timestamp(),policy_version text check(length(policy_version)<=80),
 notice_id text check(length(notice_id)<=80),note text check(length(note)<=500),event uuid,actor uuid,ordinal bigint generated always as identity,
 primary key(tenant,id),foreign key(tenant,source) references crm.web_channels,
 foreign key(tenant,event) references crm.web_events deferrable initially deferred,foreign key(tenant,actor) references crm.members,
 check((event is null)<>(actor is null)),check(actor is null or coalesce(length(btrim(note)),0)>0)
);
create index web_consent_subject on crm.web_consents(tenant,source,subject,ref,ordinal);
create trigger immutable before update or delete or truncate on crm.web_consents for each statement execute function crm.immutable();

-- Same chain as the other tables. Rows written for a website carry the nil actor.
-- Who can be given work: a manager sees the own team, Sale only themselves.
create function crm.web_holders() returns table(actor uuid,team uuid,label text) language sql stable security definer set search_path=pg_catalog as $$
 select c.actor,c.team,s.label from crm.identity() m join crm.role_contexts c on c.tenant=m.tenant and c.position='sale' and c.active and c.team is not null
 join crm.members u on u.tenant=c.tenant and u.actor=c.actor and u.enabled left join crm.web_staff s on s.tenant=c.tenant and s.actor=c.actor
 where case m.position when 'director' then true when 'manager' then c.team=m.team when 'sale' then c.actor=m.actor else false end
 order by s.label,c.actor
$$;
revoke all on function crm.web_holders() from public;
grant execute on function crm.web_holders() to crm_runtime;
create function crm.audit_web() returns trigger language plpgsql security definer set search_path=pg_catalog as $$
declare t uuid; k uuid; a uuid; n bigint; prev bytea; h bytea; stamp bigint; e text;
begin
 t:=coalesce(new.tenant,old.tenant); k:=coalesce(new.id,old.id);
 select actor into a from crm.identity() where tenant=t;
 if a is null then
  if current_setting('crm.web_tenant',true) is distinct from t::text then raise exception 'denied' using errcode='42501';end if;
  a:='00000000-0000-0000-0000-000000000000';
 end if;
 insert into crm.audit_heads values(t,0,decode(repeat('00',32),'hex')) on conflict do nothing;
 select seq+1,hash into strict n,prev from crm.audit_heads where tenant=t for update;
 stamp:=(extract(epoch from clock_timestamp())*1000000)::bigint;
 e:=tg_table_name||'.'||tg_op;
 h:=sha256(prev||convert_to(concat_ws('|','v1',t,n,a,k,e,stamp),'UTF8'));
 insert into crm.audit_log values(t,n,a,k,e,stamp,prev,h);
 update crm.audit_heads set seq=n,hash=h where tenant=t;
 return null;
end$$;
revoke all on function crm.audit_web() from public;
do $$ declare x text; begin
 foreach x in array array['customer_profiles','web_events','web_failures','web_leads','dealers','dealer_accounts','dealer_requests','web_dossiers','web_consents'] loop
  execute format('alter table crm.%I enable row level security',x);
  execute format('alter table crm.%I force row level security',x);
  execute format('create trigger %I after insert or update or delete on crm.%I for each row execute function crm.audit_web()','log_'||x,x);
 end loop;
 -- Operations provision these as owner, so RLS is enabled but not forced.
 foreach x in array array['web_channels','web_routes','web_staff','web_counts'] loop
  execute format('alter table crm.%I enable row level security',x);
 end loop;
 foreach x in array array['customer_profiles','web_events','web_failures','web_leads','dealers','dealer_accounts','dealer_requests','web_dossiers','web_consents','web_channels','web_routes','web_staff','web_counts'] loop
  execute format('revoke all on crm.%I from public,crm_runtime,crm_delivery,crm_flow,cost_reader,crm_intake',x);
  execute format('create policy machine on crm.%I for all to crm_web using(tenant::text=current_setting(''crm.web_tenant'',true)) with check(tenant::text=current_setting(''crm.web_tenant'',true))',x);
 end loop;
end$$;

create trigger check_assignment before insert or update of team,assignee on crm.web_leads for each row execute function crm.check_assignment();
create function crm.web_lead_rules() returns trigger language plpgsql set search_path=pg_catalog as $$
begin
 if new.version<>old.version+1 then raise exception 'stale' using errcode='40001';end if;
 if old.status='converted' then raise exception 'already converted' using errcode='40001';end if;
 if (new.team,new.assignee) is distinct from (old.team,old.assignee) and not crm.web_right('lead','transfer')
 then raise exception 'denied' using errcode='42501';end if;
 return new;
end$$;
revoke all on function crm.web_lead_rules() from public;
create trigger web_lead_rules before update on crm.web_leads for each row execute function crm.web_lead_rules();

create function crm.web_dossier_rules() returns trigger language plpgsql set search_path=pg_catalog as $$
begin
 if new.version<>old.version+1 then raise exception 'stale' using errcode='40001';end if;
 if current_user<>'crm_web' and ((new.stage is distinct from old.stage and not crm.web_right('dossier','approve'))
 or (new.dealer is distinct from old.dealer and not crm.web_right('dealer','approve')))
 then raise exception 'denied' using errcode='42501';end if;
 return new;
end$$;
revoke all on function crm.web_dossier_rules() from public;
create trigger web_dossier_rules before update on crm.web_dossiers for each row execute function crm.web_dossier_rules();

-- People. Every policy needs a reviewed web.* grant and the scope of the selected position.
create policy scoped on crm.web_leads for select to crm_runtime using(crm.web_right('lead','read') and crm.web_sees(tenant,team,assignee));
create policy handle on crm.web_leads for update to crm_runtime using(crm.web_right('lead','update') and crm.web_sees(tenant,team,assignee))
 with check(crm.web_right('lead','update') and crm.web_sees(tenant,team,assignee)
 and (customer is null or crm.record_ok(tenant,customer,'read')) and (deal is null or crm.record_ok(tenant,deal,'read')));
grant select,update(status,reason,replied_at,team,assignee,customer,deal,version) on crm.web_leads to crm_runtime;

create policy scoped on crm.customer_profiles for select to crm_runtime using(
 crm.record_ok(tenant,id,'read') and exists(select from crm.identity() where position<>'dealer'));
create policy register on crm.customer_profiles for insert to crm_runtime with check(
 crm.record_ok(tenant,id,'create') and exists(select from crm.records r where r.tenant=customer_profiles.tenant and r.id=customer_profiles.id and r.resource='customer'));
grant select,insert(tenant,id,name,phone_raw,phone,email,province,origin) on crm.customer_profiles to crm_runtime;

create policy scoped on crm.dealers for select to crm_runtime using(crm.web_right('dealer','read') and crm.record_ok(tenant,customer,'read'));
create policy register on crm.dealers for insert to crm_runtime with check(crm.web_right('request','approve') and crm.record_ok(tenant,customer,'read')
 and exists(select from crm.records r where r.tenant=dealers.tenant and r.id=dealers.customer and r.resource='customer'));
grant select,insert(tenant,customer) on crm.dealers to crm_runtime;

create policy scoped on crm.dealer_accounts for select to crm_runtime using(
 exists(select from crm.dealers d where d.tenant=dealer_accounts.tenant and d.id=dealer_accounts.dealer));
create policy link on crm.dealer_accounts for insert to crm_runtime with check(
 crm.web_right('dealer','approve') and linked_by=(select actor from crm.identity())
 and exists(select from crm.dealers d where d.tenant=dealer_accounts.tenant and d.id=dealer_accounts.dealer));
grant select,insert(tenant,source,dealer_ref,dealer,linked_by) on crm.dealer_accounts to crm_runtime;

create policy scoped on crm.dealer_requests for select to crm_runtime using(tenant=(select tenant from crm.identity()) and crm.web_right('request','read'));
create policy decide on crm.dealer_requests for update to crm_runtime using(tenant=(select tenant from crm.identity()) and status='open' and crm.web_right('request','approve'))
 with check(tenant=(select tenant from crm.identity()) and status<>'open' and crm.web_right('request','approve'));
grant select,update(status,reason,dealer,version) on crm.dealer_requests to crm_runtime;

create policy scoped on crm.web_dossiers for select to crm_runtime using(crm.web_right('dossier','read') and case when dealer is null
 then crm.web_sees(tenant,null,null) else exists(select from crm.dealers d where d.tenant=web_dossiers.tenant and d.id=web_dossiers.dealer) end);
-- A dossier follows the dealer its web account is linked to, never a free choice.
create policy handle on crm.web_dossiers for update to crm_runtime using(crm.web_right('dossier','update') and case when dealer is null
 then crm.web_sees(tenant,null,null) else exists(select from crm.dealers d where d.tenant=web_dossiers.tenant and d.id=web_dossiers.dealer) end)
 with check(crm.web_right('dossier','update') and (deal is null or crm.record_ok(tenant,deal,'read')) and case when dealer is null
 then crm.web_sees(tenant,null,null) else exists(select from crm.dealer_accounts a where a.tenant=web_dossiers.tenant and a.source=web_dossiers.source
 and a.dealer_ref=web_dossiers.dealer_ref and a.dealer=web_dossiers.dealer) end);
grant select,update(dealer,stage,stage_since,deal,version) on crm.web_dossiers to crm_runtime;

create policy scoped on crm.web_consents for select to crm_runtime using(case subject
 when 'submission' then exists(select from crm.web_leads l where l.tenant=web_consents.tenant and l.source=web_consents.source and l.submission_id=ref)
 when 'request' then exists(select from crm.dealer_requests q where q.tenant=web_consents.tenant and q.source=web_consents.source and q.request_id=ref)
 else exists(select from crm.dealer_accounts a where a.tenant=web_consents.tenant and a.source=web_consents.source and a.dealer_ref=ref) end);
create policy record on crm.web_consents for insert to crm_runtime with check(subject='submission' and event is null and actor=(select actor from crm.identity())
 and crm.web_right('lead','update') and exists(select from crm.web_leads l where l.tenant=web_consents.tenant and l.source=web_consents.source and l.submission_id=ref));
grant select,insert(tenant,source,subject,ref,purpose,granted,note,actor) on crm.web_consents to crm_runtime;

create policy scoped on crm.web_events for select to crm_runtime using(tenant=(select tenant from crm.identity()) and crm.web_right('event','read'));
grant select(tenant,id,source,type,ref,occurred_at,received_at,outcome,code,ordinal) on crm.web_events to crm_runtime;
-- The stored content of a failed event is never readable, only its state.
create policy scoped on crm.web_failures for select to crm_runtime using(tenant=(select tenant from crm.identity()) and crm.web_right('event','read'));
grant select(tenant,id,code,attempts,state) on crm.web_failures to crm_runtime;
create policy scoped on crm.web_channels for select to crm_runtime using(tenant=(select tenant from crm.identity()) and crm.web_right('event','read'));
grant select on crm.web_channels to crm_runtime;
create policy scoped on crm.web_counts for select to crm_runtime using(tenant=(select tenant from crm.identity()) and crm.web_right('event','read'));
grant select on crm.web_counts to crm_runtime;

-- The machine side. Column values are checked by the shared contract first and by the tables again.
grant select on crm.web_channels,crm.web_routes,crm.dealer_accounts to crm_web;
grant select(tenant,id,name,legacy_code,phone,email) on crm.customer_profiles to crm_web;
grant select,insert,update on crm.web_counts,crm.web_failures,crm.web_dossiers to crm_web;
grant select,insert on crm.web_events,crm.web_leads,crm.dealer_requests,crm.web_consents to crm_web;

create function crm.web_consent(t uuid,src text,kind text,k text,c jsonb,at_time timestamptz,ev uuid) returns void language sql set search_path=pg_catalog as $$
 -- A clock running ahead on the web server must not outrank a later withdrawal.
 insert into crm.web_consents(tenant,source,subject,ref,purpose,granted,at,policy_version,notice_id,event)
 values(t,src,kind,k,c->>'purpose',(c->>'granted')::boolean,least(at_time,clock_timestamp()),c->>'policy_version',c->>'notice_id',ev)
$$;
create function crm.web_apply(t uuid,src text,ev uuid,kind text,occurred timestamptz,d jsonb,x jsonb) returns text[]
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
  perform crm.web_consent(t,src,'submission',d->>'submission_id',d->'consent',(d#>>'{consent,at}')::timestamptz,ev);
  if d->>'form'='footer' and d->>'party'='dealer' then
   insert into crm.dealer_requests(tenant,source,request_id,company,contact,phone_raw,phone,email,province,note,lead)
   values(t,src,d->>'submission_id',d->>'name',d->>'name',d->>'phone',x->>'phone',d->>'email',d->>'province',d->>'message',k);
  end if;
 elsif kind='dealer.requested' then
  if exists(select from crm.dealer_requests where tenant=t and source=src and request_id=d->>'request_id') then return array['repeat',null];end if;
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

-- Stores the event and its effect in one transaction. If the effect fails, the event is kept for another try.
create function crm.web_accept(t uuid,src text,ev uuid,kind text,occurred timestamptz,digest bytea,d jsonb,x jsonb) returns text
 language plpgsql security definer set search_path=pg_catalog as $$
declare known bytea; k uuid:=gen_random_uuid(); r text[];
begin
 perform set_config('crm.binding','',true),set_config('crm.web_tenant',t::text,true);
 if not exists(select from crm.web_channels where tenant=t and source=src and enabled) then raise exception 'channel disabled' using errcode='P0503';end if;
 perform pg_advisory_xact_lock(hashtextextended(t::text,10));
 select content_hash into known from crm.web_events where tenant=t and source=src and event_id=ev;
 if found then
  insert into crm.web_counts as c values(t,src,(clock_timestamp() at time zone 'Asia/Ho_Chi_Minh')::date,(known=digest)::int,(known<>digest)::int)
  on conflict(tenant,source,day) do update set duplicates=c.duplicates+excluded.duplicates,conflicts=c.conflicts+excluded.conflicts;
  return case when known=digest then 'duplicate' else 'conflict' end;
 end if;
 begin
  r:=crm.web_apply(t,src,k,kind,occurred,d,x);
 exception when others then
  -- Trouble in the database itself is not the event's fault: report it, the web sends again.
  if left(sqlstate,2) in ('40','53','55','57','58','XX') then raise;end if;
  r:=array['failed',sqlstate];
 end;
 insert into crm.web_events(tenant,id,source,event_id,type,ref,occurred_at,content_hash,outcome,code)
 values(t,k,src,ev,kind,coalesce(d->>'submission_id',d->>'request_id',d->>'dossier_code',d->>'dealer_ref'),occurred,digest,r[1],r[2]);
 if r[1]='failed' then insert into crm.web_failures(tenant,id,payload,derived,code) values(t,k,d,x,r[2]);end if;
 return 'stored';
end$$;
create function crm.web_retry(k uuid) returns text language plpgsql security definer set search_path=pg_catalog as $$
declare t uuid; f crm.web_failures; e crm.web_events; r text[];
begin
 select tenant into t from crm.identity();
 if t is null or not crm.web_right('event','replay') then raise exception 'denied' using errcode='42501';end if;
 perform set_config('crm.web_tenant',t::text,true);
 perform pg_advisory_xact_lock(hashtextextended(t::text,10));
 select * into f from crm.web_failures where tenant=t and id=k and state='open' for update;
 if f.id is null then raise exception 'not found' using errcode='P0002';end if;
 select * into strict e from crm.web_events where tenant=t and id=k;
 begin
  r:=crm.web_apply(t,e.source,k,e.type,e.occurred_at,f.payload,f.derived);
 exception when others then
  if left(sqlstate,2) in ('40','53','55','57','58','XX') then raise;end if;
  r:=array['failed',sqlstate];
 end;
 update crm.web_failures set attempts=attempts+1,code=coalesce(r[2],r[1]),state=case when r[1]='failed' then 'open' else 'done' end,
  payload=case when r[1]='failed' then payload end,derived=case when r[1]='failed' then derived end where tenant=t and id=k;
 perform set_config('crm.web_tenant','',true);
 return r[1];
end$$;
-- Customers with the same phone or email. Those outside the caller's scope come back without an id.
create function crm.web_matches(kind text,k uuid) returns table(customer uuid,label text,code text) language plpgsql security definer set search_path=pg_catalog as $$
declare t uuid; l crm.web_leads; q crm.dealer_requests; tel text; mail text;
begin
 select m.tenant into t from crm.identity() m;
 perform set_config('crm.web_tenant',coalesce(t::text,''),true);
 if kind='lead' and crm.web_right('lead','read') then
  select * into l from crm.web_leads w where w.tenant=t and w.id=k and crm.web_sees(t,w.team,w.assignee);
  tel:=l.phone;mail:=l.email;
 elsif kind='request' and crm.web_right('request','read') then
  select * into q from crm.dealer_requests w where w.tenant=t and w.id=k;
  tel:=q.phone;mail:=q.email;
 end if;
 return query select case when x.ok then x.id end,case when x.ok then x.name end,case when x.ok then x.legacy_code end
 from (select p.id,p.name,p.legacy_code,crm.record_ok(t,p.id,'read') ok from crm.customer_profiles p
 where p.tenant=t and ((tel<>'' and p.phone=tel) or (mail<>'' and lower(p.email)=lower(mail))) order by p.id limit 20) x;
 perform set_config('crm.web_tenant','',true);
end$$;
grant execute on function crm.record_ok(uuid,uuid,text) to crm_web;
revoke all on function crm.web_consent(uuid,text,text,text,jsonb,timestamptz,uuid),crm.web_apply(uuid,text,uuid,text,timestamptz,jsonb,jsonb),
 crm.web_accept(uuid,text,uuid,text,timestamptz,bytea,jsonb,jsonb),crm.web_retry(uuid),crm.web_matches(text,uuid) from public;
alter function crm.web_consent(uuid,text,text,text,jsonb,timestamptz,uuid) owner to crm_web;
alter function crm.web_apply(uuid,text,uuid,text,timestamptz,jsonb,jsonb) owner to crm_web;
alter function crm.web_accept(uuid,text,uuid,text,timestamptz,bytea,jsonb,jsonb) owner to crm_web;
alter function crm.web_retry(uuid) owner to crm_web;
alter function crm.web_matches(text,uuid) owner to crm_web;
grant execute on function crm.web_accept(uuid,text,uuid,text,timestamptz,bytea,jsonb,jsonb) to crm_intake;
grant execute on function crm.web_retry(uuid),crm.web_matches(text,uuid) to crm_runtime;
revoke create on schema crm from crm_web;

do $$ begin
 if exists(select from pg_class c join pg_roles r on r.oid=c.relowner where c.relnamespace in ('crm'::regnamespace,'vault'::regnamespace,'authn'::regnamespace) and r.rolname in ('crm_intake','crm_web'))
 or exists(select from pg_proc p where p.pronamespace in ('crm'::regnamespace,'vault'::regnamespace,'authn'::regnamespace) and p.proname<>'web_accept' and has_function_privilege('crm_intake',p.oid,'execute'))
 or exists(select from pg_class c where c.relnamespace in ('crm'::regnamespace,'vault'::regnamespace,'authn'::regnamespace) and c.relkind in ('r','v','m','p') and has_table_privilege('crm_intake',c.oid,'select,insert,update,delete,truncate'))
 then raise exception 'Intake role has too many rights';end if;
end$$;
commit;
