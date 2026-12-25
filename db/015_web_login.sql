begin;
-- Web sign-in through Google Workspace. Off until operations enable CRM_WEB_LOGIN.
-- crm_login may only call the functions below. crm_identity owns them, cannot log in and is bound by RLS.
do $$ begin
 if not exists(select from pg_roles where rolname='crm_login') then create role crm_login nologin nosuperuser nobypassrls;end if;
 if not exists(select from pg_roles where rolname='crm_identity') then create role crm_identity nologin nosuperuser nobypassrls;end if;
 if exists(select from pg_roles where rolname in ('crm_login','crm_identity') and (rolsuper or rolbypassrls or rolcanlogin or rolcreaterole))
 or exists(select from pg_roles a cross join pg_roles b where a.rolname<>b.rolname
  and a.rolname in ('crm_runtime','crm_delivery','crm_flow','cost_reader','crm_intake','crm_web','crm_data','crm_login','crm_identity')
  and b.rolname in ('crm_runtime','crm_delivery','crm_flow','cost_reader','crm_intake','crm_web','crm_data','crm_login','crm_identity')
  and (a.rolname in ('crm_login','crm_identity') or b.rolname in ('crm_login','crm_identity')) and pg_has_role(a.rolname,b.rolname,'member'))
 then raise exception 'unsafe login role';end if;
end$$;
create schema sys;
revoke all on schema sys from public;
grant usage on schema crm,authn,sys to crm_login;
grant usage,create on schema crm,authn,sys to crm_identity;

-- The administrator position. It never holds business grants and never sits beside another position.
alter table crm.members drop constraint members_position_check,
 add constraint members_position_check check(position in ('director','manager','sale','dealer','admin'));
alter table crm.role_contexts drop constraint role_contexts_position_check,
 add constraint role_contexts_position_check check(position in ('director','manager','sale','dealer','admin'));
alter table crm.grants add constraint admin_has_no_grants check(position is distinct from 'admin');
create function crm.admin_alone() returns trigger language plpgsql security definer set search_path=pg_catalog as $$
begin
 perform 1 from crm.members where tenant=new.tenant and actor=new.actor for update;
 if new.active and exists(select from crm.role_contexts r where r.tenant=new.tenant and r.actor=new.actor and r.active
  and r.position<>new.position and 'admin' in (r.position,new.position)) then
  raise exception 'administrator accounts hold no other position' using errcode='23514';
 end if;
 return new;
end$$;
revoke all on function crm.admin_alone() from public;
create trigger admin_alone before insert or update on crm.role_contexts for each row execute function crm.admin_alone();

create table sys.teams(
 tenant uuid,id uuid default gen_random_uuid(),name text not null check(length(btrim(name)) between 1 and 80),primary key(tenant,id)
);
create unique index team_name on sys.teams(tenant,lower(btrim(name)));
-- google_sub is the identity. The email only matches the very first sign-in.
create table sys.people(
 tenant uuid,actor uuid,google_sub text unique check(length(google_sub) between 1 and 255),
 email text not null check(email=lower(btrim(email)) and length(email) between 3 and 254 and position('@' in email)>1),
 full_name text not null check(length(btrim(full_name)) between 1 and 120),showroom text check(length(showroom)<=80),
 kind text not null check(kind in ('staff','admin')),status text not null default 'active' check(status in ('active','locked','left')),
 leaves_at timestamptz,version int not null default 1 check(version>0),created_at timestamptz not null default clock_timestamp(),
 primary key(tenant,actor),foreign key(tenant,actor) references crm.members
);
create unique index person_email on sys.people(email) where status<>'left';

alter table crm.sessions add column kind text not null default 'device' check(kind in ('device','web')),
 add column digest bytea unique check(octet_length(digest)=32),
 add column created timestamptz not null default clock_timestamp(),
 add column seen timestamptz,add column confirmed_at timestamptz,
 add constraint web_session check((kind='web')=(digest is not null) and (kind='web')=(seen is not null));
create index session_actor on crm.sessions(tenant,actor) where not revoked;

create table authn.logins(
 state bytea primary key check(octet_length(state)=32),browser bytea not null check(octet_length(browser)=32),
 nonce text not null check(length(nonce) between 32 and 128),verifier text not null check(length(verifier) between 43 and 128),
 back text not null check(back ~ '^/' and length(back)<=300),expires timestamptz not null
);
create index login_expiry on authn.logins(expires);
-- No email, address or token here. The retention period is not decided yet.
create table authn.login_events(
 id bigint generated always as identity primary key,at timestamptz not null default clock_timestamp(),
 tenant uuid,actor uuid,by_actor uuid,event text not null check(length(event)<=40),outcome text not null check(length(outcome)<=40),
 reason text check(length(reason)<=200)
);
create trigger immutable before update or delete or truncate on authn.login_events for each statement execute function crm.immutable();
alter table authn.factor add column active boolean not null default true;

revoke all on all tables in schema sys,authn from public,crm_runtime,crm_delivery,cost_reader,crm_intake,crm_web,crm_data,crm_flow;
do $$ declare t regclass; begin
 foreach t in array array['sys.teams','sys.people','authn.logins','authn.login_events','authn.factor','authn.recovery']::regclass[] loop
  execute format('alter table %s enable row level security',t);
  execute format('create policy owner_functions on %s to crm_identity using(true) with check(true)',t);
 end loop;
 foreach t in array array['sys.teams','sys.people','authn.logins','authn.login_events']::regclass[] loop
  execute format('alter table %s force row level security',t);
 end loop;
end$$;
grant select,insert,update on crm.members,crm.role_contexts,crm.sessions,sys.people,sys.teams to crm_identity;
grant select,insert,delete on authn.logins to crm_identity;
grant insert on authn.login_events to crm_identity;
grant select,delete on authn.factor,authn.recovery to crm_identity;
grant execute on function crm.identity() to crm_login,crm_identity;
-- One's own second factor only, and only after the session is bound in the same transaction.
create policy own on authn.factor to crm_login using(actor=(select actor from crm.identity())) with check(actor=(select actor from crm.identity()));
create policy own on authn.recovery to crm_login using(actor=(select actor from crm.identity())) with check(actor=(select actor from crm.identity()));
grant select,insert,update on authn.factor to crm_login;
grant select,insert,delete on authn.recovery to crm_login;

-- Existing device sessions: stricter, never looser.
create function sys.may_enter(t uuid,who uuid) returns boolean language sql stable security definer set search_path=pg_catalog as $$
 select not exists(select from sys.people where tenant=t and actor=who and (status<>'active' or leaves_at<=clock_timestamp()))
$$;
create or replace function crm.bind_session(handle uuid, subject_id uuid, thumbprint text) returns boolean
language plpgsql security definer set search_path=pg_catalog as $$
declare context_id uuid;
begin
 perform set_config('crm.binding','',true);
 select binding into context_id from crm.sessions
 where sid=handle and actor=subject_id and device=thumbprint and kind='device' and not revoked and expires>clock_timestamp()
 and sys.may_enter(tenant,actor);
 if context_id is null then return false;end if;
 perform set_config('crm.binding',context_id::text,true);
 return exists(select from crm.identity());
end$$;
create or replace function authn.rotate(old_digest bytea,new_digest bytea,proof text) returns boolean language plpgsql security definer set search_path=pg_catalog as $$
declare family uuid; consumed boolean;
begin
 select sid into family from authn.refreshes where digest=old_digest;
 perform 1 from crm.sessions s join crm.members m using(tenant,actor) where s.sid=family and s.kind='device' and not s.revoked and s.device=proof and s.expires>clock_timestamp() and m.enabled for update of s;
 if not found then return false; end if;
 select used into consumed from authn.refreshes where digest=old_digest for update;
 if consumed then update crm.sessions set revoked=true where sid=family;return false;end if;
 update authn.refreshes set used=true where digest=old_digest;
 insert into authn.refreshes(digest,sid) values(new_digest,family);
 return true;
end$$;

-- Idle limit 12 hours, hard limit 7 days from sign-in. seen is written at most every five minutes.
create function crm.bind_web_session(key bytea) returns boolean language plpgsql security definer set search_path=pg_catalog as $$
declare s record;
begin
 perform set_config('crm.binding','',true);
 select x.sid,x.binding,x.seen into s from crm.sessions x join sys.people p using(tenant,actor)
 where x.kind='web' and x.digest=key and not x.revoked and x.expires>clock_timestamp()
 and x.seen>clock_timestamp()-interval '12 hours' and p.status='active' and (p.leaves_at is null or p.leaves_at>clock_timestamp());
 if not found then return false;end if;
 if s.seen<clock_timestamp()-interval '5 minutes' then
  update crm.sessions set seen=clock_timestamp()
  where sid=(select sid from crm.sessions where sid=s.sid for update skip locked);
 end if;
 perform set_config('crm.binding',s.binding::text,true);
 return exists(select from crm.identity());
end$$;

create function authn.login_begin(new_state bytea,new_browser bytea,new_nonce text,new_verifier text,new_back text) returns void
language sql security definer set search_path=pg_catalog as $$
 delete from authn.logins where expires<=clock_timestamp();
 insert into authn.logins values(new_state,new_browser,new_nonce,new_verifier,new_back,clock_timestamp()+interval '10 minutes');
$$;
create function authn.login_take(old_state bytea,old_browser bytea) returns table(nonce text,verifier text,back text)
language sql security definer set search_path=pg_catalog as $$
 delete from authn.logins l where l.state=old_state and l.browser=old_browser and l.expires>clock_timestamp()
 returning l.nonce,l.verifier,l.back;
$$;
-- The caller has verified the Google token. Every refusal looks the same outside; the reason stays in the log.
create function authn.login_finish(google text,mail text,key bytea,label text) returns boolean
language plpgsql security definer set search_path=pg_catalog as $$
declare p sys.people; chosen text; refusal text;
begin
 select * into p from sys.people where google_sub=google for update;
 if not found then
  select * into p from sys.people where email=lower(btrim(mail)) and status<>'left' for update;
  if not found then refusal:='unknown';
  elsif p.google_sub is not null and p.google_sub<>google then refusal:='other_account';
  end if;
 end if;
 if refusal is null then
  if p.status<>'active' or not exists(select from crm.members m where m.tenant=p.tenant and m.actor=p.actor and m.enabled) then refusal:='locked';
  elsif p.leaves_at<=clock_timestamp() then refusal:='left';
  else
   select r.position into chosen from crm.role_contexts r join crm.members m using(tenant,actor)
   where r.tenant=p.tenant and r.actor=p.actor and r.active and r.position<>'dealer'
   order by r.position=(select s.selected_role from crm.sessions s where s.tenant=p.tenant and s.actor=p.actor and s.kind='web' order by s.created desc limit 1) desc nulls last,
    r.position=m.position desc,r.position limit 1;
   if chosen is null then refusal:='no_role';end if;
  end if;
 end if;
 if refusal is not null then
  insert into authn.login_events(tenant,actor,event,outcome) values(p.tenant,p.actor,'login',refusal);
  return false;
 end if;
 if p.google_sub is null then update sys.people set google_sub=google where tenant=p.tenant and actor=p.actor;end if;
 insert into crm.sessions(sid,tenant,actor,device,expires,selected_role,kind,digest,seen)
 values(gen_random_uuid(),p.tenant,p.actor,left(label,80),clock_timestamp()+interval '7 days',chosen,'web',key,clock_timestamp());
 insert into authn.login_events(tenant,actor,event,outcome) values(p.tenant,p.actor,'login','ok');
 return true;
end$$;

-- Everything below works on the session bound in this transaction.
create function authn.current_session() returns crm.sessions language sql stable security definer set search_path=pg_catalog as $$
 select s from crm.sessions s join crm.identity() m using(tenant,actor)
 where s.kind='web' and s.binding=nullif(current_setting('crm.binding',true),'')::uuid
$$;
create function authn.me() returns table(tenant uuid,actor uuid,sid uuid,name text,role text,roles text[],confirmed boolean,factor boolean,fresh boolean)
language sql stable security definer set search_path=pg_catalog as $$
 select s.tenant,s.actor,s.sid,p.full_name,s.selected_role,
 (select array_agg(r.position order by r.position) from crm.role_contexts r where r.tenant=s.tenant and r.actor=s.actor and r.active and r.position<>'dealer'),
 coalesce(s.confirmed_at>clock_timestamp()-interval '10 minutes',false),
 exists(select from authn.factor f where f.actor=s.actor and f.active),s.created>clock_timestamp()-interval '10 minutes'
 from authn.current_session() s join sys.people p using(tenant,actor) where s.sid is not null
$$;
create function authn.sessions() returns table(sid uuid,device text,created timestamptz,seen timestamptz,here boolean)
language sql stable security definer set search_path=pg_catalog as $$
 select s.sid,s.device,s.created,s.seen,s.sid=c.sid from authn.current_session() c join crm.sessions s using(tenant,actor)
 where s.kind='web' and not s.revoked and s.expires>clock_timestamp() and s.seen>clock_timestamp()-interval '12 hours' order by s.seen desc
$$;
-- New token after a role change or a fresh confirmation; the old token and binding stop working.
create function authn.renew(key bytea,new_role text,confirm boolean) returns boolean language plpgsql security definer set search_path=pg_catalog as $$
declare c crm.sessions; context_id uuid:=gen_random_uuid();
begin
 c:=authn.current_session();
 if c.sid is null then return false;end if;
 if new_role is not null and not exists(select from crm.role_contexts r where r.tenant=c.tenant and r.actor=c.actor and r.active and r.position=new_role and r.position<>'dealer') then return false;end if;
 update crm.sessions set digest=key,binding=context_id,selected_role=coalesce(new_role,selected_role),
 confirmed_at=case when new_role is not null then null when confirm then clock_timestamp() else confirmed_at end
 where sid=c.sid and binding=c.binding and not revoked;
 if not found then return false;end if;
 perform set_config('crm.binding',context_id::text,true);
 insert into authn.login_events(tenant,actor,event,outcome) values(c.tenant,c.actor,case when new_role is null then 'confirm' else 'role' end,coalesce(new_role,'ok'));
 return true;
end$$;
create function authn.sign_out(target uuid,everywhere boolean) returns boolean language plpgsql security definer set search_path=pg_catalog as $$
declare c crm.sessions; n int;
begin
 c:=authn.current_session();
 if c.sid is null then return false;end if;
 update crm.sessions set revoked=true where tenant=c.tenant and actor=c.actor and kind='web' and not revoked and (everywhere or sid=coalesce(target,c.sid));
 get diagnostics n=row_count;
 insert into authn.login_events(tenant,actor,event,outcome) values(c.tenant,c.actor,case when everywhere then 'logout_all' else 'logout' end,'ok');
 return n>0;
end$$;
create function authn.note_factor(what text) returns void language sql security definer set search_path=pg_catalog as $$
 insert into authn.login_events(tenant,actor,event,outcome) select tenant,actor,'factor',what from authn.current_session() where sid is not null
$$;

-- People. Only a confirmed administrator session may write; nobody changes their own account.
create function sys.admin_state() returns text language sql stable security definer set search_path=pg_catalog as $$
 select case when s.sid is null or s.selected_role<>'admin' then 'FORBIDDEN'
 when s.confirmed_at is null or s.confirmed_at<=clock_timestamp()-interval '10 minutes' then 'REAUTH_REQUIRED' else 'ok' end
 from (select (authn.current_session()).*) s
$$;
create function sys.people_list() returns table(id uuid,name text,email text,kind text,showroom text,status text,linked boolean,factor boolean,leaves_at timestamptz,roles jsonb,version int,mine boolean)
language sql stable security definer set search_path=pg_catalog as $$
 select p.actor,p.full_name,p.email,p.kind,p.showroom,p.status,p.google_sub is not null,exists(select from authn.factor f where f.actor=p.actor and f.active),p.leaves_at,
 coalesce((select jsonb_agg(jsonb_build_object('role',r.position,'team',r.team) order by r.position) from crm.role_contexts r where r.tenant=p.tenant and r.actor=p.actor and r.active),'[]'),
 p.version,p.actor=m.actor
 from crm.identity() m join sys.people p using(tenant) where m.position='admin' order by p.status,p.full_name,p.actor
$$;
create function sys.teams_list() returns table(id uuid,name text) language sql stable security definer set search_path=pg_catalog as $$
 select t.id,t.name from crm.identity() m join sys.teams t using(tenant) where m.position='admin' order by t.name
$$;
create function sys.team_add(label text) returns text language plpgsql security definer set search_path=pg_catalog as $$
declare c crm.sessions; state text:=sys.admin_state();
begin
 if state<>'ok' then return state;end if;
 c:=authn.current_session();
 insert into sys.teams(tenant,name) values(c.tenant,btrim(label)) on conflict do nothing;
 if not found then return 'NAME_TAKEN';end if;
 insert into authn.login_events(tenant,by_actor,event,outcome) values(c.tenant,c.actor,'team','ok');
 return 'ok';
end$$;
create function sys.set_roles(t uuid,who uuid,wanted jsonb) returns void language plpgsql security definer set search_path=pg_catalog as $$
begin
 update crm.role_contexts r set active=false where r.tenant=t and r.actor=who and r.active
 and not exists(select from jsonb_array_elements(wanted) w where w->>'role'=r.position);
 insert into crm.role_contexts(tenant,actor,position,team,active)
 select t,who,w->>'role',(w->>'team')::uuid,true from jsonb_array_elements(wanted) w
 on conflict(tenant,actor,position) do update set team=excluded.team,active=true;
end$$;
create function sys.person_save(target uuid,expected int,new_name text,mail text,new_kind text,room text,leaves timestamptz,wanted jsonb) returns text
language plpgsql security definer set search_path=pg_catalog as $$
declare c crm.sessions; p sys.people; state text; who uuid:=target; before jsonb;
begin
 -- Same key as person_state: two administrators cannot act on each other at once.
 perform pg_advisory_xact_lock(hashtextextended('sys.people',11));
 state:=sys.admin_state();
 if state<>'ok' then return state;end if;
 c:=authn.current_session();
 if target=c.actor then return 'SELF';end if;
 if jsonb_typeof(wanted)<>'array' or jsonb_array_length(wanted)=0
 or exists(select from jsonb_array_elements(wanted) w where w->>'role' not in ('director','manager','sale','admin') or w->>'role' is null
  or (w->>'role' in ('manager','sale'))<>((w->>'team') is not null)
  or ((w->>'team') is not null and not exists(select from sys.teams x where x.tenant=c.tenant and x.id=(w->>'team')::uuid)))
 or (select count(distinct w->>'role') from jsonb_array_elements(wanted) w)<>jsonb_array_length(wanted)
 or (new_kind='admin')<>exists(select from jsonb_array_elements(wanted) w where w->>'role'='admin')
 or (new_kind='admin' and jsonb_array_length(wanted)<>1) then return 'ROLES';end if;
 if exists(select from sys.people x where x.email=lower(btrim(mail)) and x.status<>'left' and x.actor is distinct from target) then return 'EMAIL_TAKEN';end if;
 if target is null then
  who:=gen_random_uuid();
  insert into crm.members(tenant,actor,position,team,enabled) values(c.tenant,who,wanted->0->>'role',(wanted->0->>'team')::uuid,true);
  insert into sys.people(tenant,actor,email,full_name,showroom,kind,leaves_at) values(c.tenant,who,lower(btrim(mail)),btrim(new_name),nullif(btrim(room),''),new_kind,leaves);
  perform sys.set_roles(c.tenant,who,wanted);
 else
  select * into p from sys.people where tenant=c.tenant and actor=target for update;
  if not found then return 'NOT_FOUND';end if;
  if p.version<>expected then return 'CONFLICT';end if;
  if p.kind<>new_kind then return 'ROLES';end if;
  if p.status='left' then return 'STATE';end if;
  -- An email change matters only before the first sign-in; afterwards the Google identity decides.
  update sys.people set email=lower(btrim(mail)),full_name=btrim(new_name),showroom=nullif(btrim(room),''),leaves_at=leaves,version=version+1 where tenant=c.tenant and actor=target;
  select jsonb_object_agg(r.position,coalesce(r.team::text,'')) into before from crm.role_contexts r where r.tenant=c.tenant and r.actor=target and r.active;
  if before is distinct from (select jsonb_object_agg(w->>'role',coalesce(w->>'team','')) from jsonb_array_elements(wanted) w) then
   perform sys.set_roles(c.tenant,target,wanted);
   update crm.members set position=wanted->0->>'role',team=(wanted->0->>'team')::uuid where tenant=c.tenant and actor=target;
   update crm.sessions set revoked=true where tenant=c.tenant and actor=target and not revoked;
  end if;
  -- A leave time that has passed ends the sessions for good; clearing it later must not revive them.
  if least(p.leaves_at,leaves)<=clock_timestamp() then update crm.sessions set revoked=true where tenant=c.tenant and actor=target and not revoked;end if;
  -- Whoever controls the email decides who signs in next, so this never looks like an ordinary edit. No address is kept.
  if p.email<>lower(btrim(mail)) then
   insert into authn.login_events(tenant,actor,by_actor,event,outcome) values(c.tenant,target,c.actor,'person_email',case when p.google_sub is null then 'next_login' else 'linked' end);
  end if;
 end if;
 insert into authn.login_events(tenant,actor,by_actor,event,outcome,reason)
 values(c.tenant,who,c.actor,case when target is null then 'person_add' else 'person_edit' end,'ok',(select string_agg(w->>'role',',' order by w->>'role') from jsonb_array_elements(wanted) w));
 return 'ok';
end$$;
create function sys.person_state(target uuid,expected int,new_status text,why text) returns text language plpgsql security definer set search_path=pg_catalog as $$
declare c crm.sessions; p sys.people; state text;
begin
 perform pg_advisory_xact_lock(hashtextextended('sys.people',11));
 state:=sys.admin_state();
 if state<>'ok' then return state;end if;
 c:=authn.current_session();
 if target=c.actor then return 'SELF';end if;
 if new_status not in ('active','locked','left') or length(btrim(coalesce(why,''))) not between 1 and 200 then return 'REASON';end if;
 select * into p from sys.people where tenant=c.tenant and actor=target for update;
 if not found then return 'NOT_FOUND';end if;
 if p.version<>expected then return 'CONFLICT';end if;
 if new_status<>'left' and exists(select from sys.people x where x.email=p.email and x.status<>'left' and x.actor<>target) then return 'EMAIL_TAKEN';end if;
 update sys.people set status=new_status,version=version+1,leaves_at=case when new_status='active' and leaves_at<=clock_timestamp() then null else leaves_at end where tenant=c.tenant and actor=target;
 update crm.members set enabled=(new_status='active') where tenant=c.tenant and actor=target;
 update crm.sessions set revoked=true where tenant=c.tenant and actor=target and not revoked;
 insert into authn.login_events(tenant,actor,by_actor,event,outcome,reason) values(c.tenant,target,c.actor,'person_'||new_status,'ok',btrim(why));
 return 'ok';
end$$;
create function sys.person_reset(target uuid,expected int,what text,why text) returns text language plpgsql security definer set search_path=pg_catalog as $$
declare c crm.sessions; p sys.people; state text;
begin
 perform pg_advisory_xact_lock(hashtextextended('sys.people',11));
 state:=sys.admin_state();
 if state<>'ok' then return state;end if;
 c:=authn.current_session();
 if target=c.actor then return 'SELF';end if;
 if what not in ('factor','google') or length(btrim(coalesce(why,''))) not between 1 and 200 then return 'REASON';end if;
 select * into p from sys.people where tenant=c.tenant and actor=target for update;
 if not found then return 'NOT_FOUND';end if;
 if p.version<>expected then return 'CONFLICT';end if;
 update sys.people set version=version+1,google_sub=case when what='google' then null else google_sub end where tenant=c.tenant and actor=target;
 if what='factor' then
  delete from authn.factor where actor=target;
  delete from authn.recovery where actor=target;
 end if;
 update crm.sessions set revoked=true where tenant=c.tenant and actor=target and not revoked;
 insert into authn.login_events(tenant,actor,by_actor,event,outcome,reason) values(c.tenant,target,c.actor,'reset_'||what,'ok',btrim(why));
 return 'ok';
end$$;
-- Run once by a person on the database host. Nobody is granted this function.
create function sys.first_admin(t uuid,mail text,new_name text) returns uuid language plpgsql security definer set search_path=pg_catalog as $$
declare who uuid:=gen_random_uuid();
begin
 perform pg_advisory_xact_lock(hashtextextended('sys.people',11));
 if t is null or exists(select from sys.people where kind='admin') then raise exception 'an administrator already exists';end if;
 insert into crm.members(tenant,actor,position,enabled) values(t,who,'admin',true);
 insert into crm.role_contexts(tenant,actor,position,active) values(t,who,'admin',true);
 insert into sys.people(tenant,actor,email,full_name,kind) values(t,who,lower(btrim(mail)),btrim(new_name),'admin');
 insert into authn.login_events(tenant,actor,event,outcome) values(t,who,'first_admin','ok');
 return who;
end$$;

do $$ declare f regprocedure; owner name:=current_user; begin
 foreach f in array array['crm.bind_web_session(bytea)','sys.may_enter(uuid,uuid)','authn.login_begin(bytea,bytea,text,text,text)','authn.login_take(bytea,bytea)','authn.login_finish(text,text,bytea,text)',
  'authn.current_session()','authn.me()','authn.sessions()','authn.renew(bytea,text,boolean)','authn.sign_out(uuid,boolean)','authn.note_factor(text)','sys.admin_state()','sys.people_list()','sys.teams_list()','sys.team_add(text)',
  'sys.set_roles(uuid,uuid,jsonb)','sys.person_save(uuid,int,text,text,text,text,timestamptz,jsonb)','sys.person_state(uuid,int,text,text)','sys.person_reset(uuid,int,text,text)','sys.first_admin(uuid,text,text)']::regprocedure[] loop
  execute format('revoke all on function %s from public',f);
  execute format('alter function %s owner to crm_identity',f);
  if f not in ('sys.may_enter(uuid,uuid)'::regprocedure,'authn.current_session()'::regprocedure,'sys.admin_state()'::regprocedure,'sys.set_roles(uuid,uuid,jsonb)'::regprocedure,'sys.first_admin(uuid,text,text)'::regprocedure) then
   execute format('grant execute on function %s to crm_login',f);
  end if;
 end loop;
 grant execute on function crm.bind_web_session(bytea) to crm_runtime;
 -- bind_session belongs to the migration role and must still reach the check.
 execute format('grant usage on schema sys to %I',owner);
 execute format('grant execute on function sys.may_enter(uuid,uuid) to %I',owner);
 execute format('grant execute on function sys.first_admin(uuid,text,text) to %I',owner);
end$$;
revoke create on schema crm,authn,sys from crm_identity;

do $$ begin
 if exists(select from pg_class c join pg_roles r on r.oid=c.relowner where c.relnamespace in ('crm'::regnamespace,'vault'::regnamespace,'authn'::regnamespace,'sys'::regnamespace) and r.rolname in ('crm_login','crm_identity'))
 or exists(select from pg_class c where c.relnamespace in ('crm'::regnamespace,'vault'::regnamespace,'sys'::regnamespace) and c.relkind in ('r','v','m','p') and has_table_privilege('crm_login',c.oid,'select,insert,update,delete,truncate'))
 or exists(select from pg_class c where c.relnamespace in ('authn'::regnamespace,'sys'::regnamespace) and c.relkind in ('r','v','m','p') and has_table_privilege('crm_runtime',c.oid,'select,insert,update,delete,truncate'))
 or has_table_privilege('crm_login','authn.logins','select') or has_table_privilege('crm_login','authn.login_events','select')
 or exists(select from pg_proc p where p.pronamespace='crm'::regnamespace and p.proname not in ('bind_web_session','identity') and has_function_privilege('crm_login',p.oid,'execute'))
 then raise exception 'Login role has too many rights';end if;
end$$;
commit;
