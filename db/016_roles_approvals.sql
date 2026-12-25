begin;
-- Rights per role, approval steps, delegation and escalation (Q133 to Q139).
-- Everything in sys belongs to crm_identity: cannot log in, bound by RLS, reached only through the functions below.
do $$ begin
 if exists(select from crm.records where phase='pending') then raise exception 'finish or return pending quotes and orders before migration 016';end if;
end$$;
grant create on schema crm,sys to crm_identity;
grant create on schema crm to crm_flow;
grant usage on schema sys to crm_flow;

alter table crm.members drop constraint members_position_check,
 add constraint members_position_check check(position in ('director','manager','sale','accountant','warehouse','dealer','admin'));
alter table crm.role_contexts drop constraint role_contexts_position_check,
 add constraint role_contexts_position_check check(position in ('director','manager','sale','accountant','warehouse','dealer','admin'));
-- Older rules say "anyone but a dealer". This one line keeps the two office roles out of project chat, web leads and visits.
alter table crm.grants add constraint office_reads_only check(position not in ('accountant','warehouse')
 or (op in ('read','export') and resource in ('customer','contact','quote','order','product','category','pricing','report')));

-- The approved table. A change here is a new migration, never a screen.
create function sys.role_rights() returns table(role text,resource text,op text) language sql immutable set search_path=pg_catalog as $$
 select x.role,r,o from (values
 ('director','customer contact deal activity quote order product category pricing report','read export'),
 ('director','quote order pricing','approve'),
 ('manager','customer contact deal activity quote order product category pricing report','read export'),
 ('manager','customer contact deal activity quote order product category pricing','create update'),
 ('manager','quote order','submit approve'),
 ('sale','customer contact deal activity quote order product category pricing report','read'),
 ('sale','customer contact deal activity quote order','create update'),
 ('sale','quote order','submit'),
 ('accountant','customer contact quote order product category pricing report','read export'),
 ('warehouse','product category','read')
 ) x(role,things,does) cross join string_to_table(x.things,' ') r cross join string_to_table(x.does,' ') o
$$;
-- Rights follow the active roles. Rights on other resources, given by operations, end only with the role itself.
create function sys.sync_rights(t uuid,who uuid) returns void language sql security definer set search_path=pg_catalog as $$
 delete from crm.grants g where g.tenant=t and g.actor=who and (g.resource in (select x.resource from sys.role_rights() x)
  or not exists(select from crm.role_contexts r where r.tenant=t and r.actor=who and r.position=g.position and r.active));
 insert into crm.grants(tenant,actor,position,resource,op,reviewed)
 select t,who,x.role,x.resource,x.op,true from sys.role_rights() x join crm.role_contexts r on r.tenant=t and r.actor=who and r.position=x.role and r.active;
$$;

-- Goods and list prices are the same for everyone inside. An accountant works for the whole company.
create or replace function crm.allowed(t uuid,r text,operation text,grp uuid,assignee uuid,shared uuid) returns boolean
language sql stable security definer set search_path=pg_catalog as $$
 select exists(select from crm.identity() m where m.tenant=t and crm.has_op(r,operation)
 and case when r in ('product','category','pricing') and m.position<>'dealer' then true
 when m.position in ('director','accountant') then true when m.position='manager' then m.team=grp
 when m.position='sale' then m.actor=assignee and (operation<>'create' or m.team is not distinct from grp)
 when m.position='dealer' then m.dealer=shared else false end)
$$;
-- Q24: cost prices are for the director and the accountant.
create or replace function vault.readable(t uuid,k uuid) returns boolean language sql stable security definer set search_path=pg_catalog as $$
 select exists(select from crm.identity() m join vault.approvals a using(tenant,actor) join crm.records r using(tenant)
 where m.tenant=t and r.id=k and a.expires>statement_timestamp() and m.position in ('director','accountant')
 and not exists(select from crm.role_contexts x where x.tenant=t and x.actor=m.actor and x.position in ('dealer','sale') and x.active))
$$;

create table sys.holidays(tenant uuid,day date,primary key(tenant,day));
create table sys.approvals(
 tenant uuid,id uuid default gen_random_uuid(),kind text not null check(kind in ('people','quote','order','release')),
 subject uuid not null,version int not null,title text not null check(length(title) between 1 and 160),team uuid,
 requester uuid not null,author uuid not null,body jsonb,chain text[] not null check(cardinality(chain)>0 and chain<@array['manager','accountant','director']),
 step int not null default 1,status text not null default 'open' check(status in ('open','approved','rejected','void')),
 created timestamptz not null default clock_timestamp(),due_at timestamptz not null,closed timestamptz,
 primary key(tenant,id),foreign key(tenant,requester) references crm.members,check(step between 1 and cardinality(chain)),check((status='open')=(closed is null))
);
create unique index open_approval on sys.approvals(tenant,kind,subject) where status='open';
create index approval_sender on sys.approvals(tenant,requester,created);
-- role is the seat that decided; actor is the person; on_behalf_of is whose authority was lent.
create table sys.decisions(
 tenant uuid,id uuid default gen_random_uuid(),approval uuid not null,step int not null,role text not null,actor uuid not null,on_behalf_of uuid,
 mode text not null check(mode in ('own','delegate','escalated')),accepted boolean not null,reason text check(length(reason)<=500),
 at timestamptz not null default clock_timestamp(),
 primary key(tenant,id),unique(tenant,approval,step),unique(tenant,approval,actor),foreign key(tenant,approval) references sys.approvals,
 foreign key(tenant,actor) references crm.members,check((mode='delegate')=(on_behalf_of is not null)),check(accepted or length(btrim(reason))>0)
);
create table sys.delegations(
 tenant uuid,id uuid default gen_random_uuid(),from_actor uuid not null,role text not null check(role in ('manager','accountant','director')),
 to_actor uuid not null check(to_actor<>from_actor),kinds text[] not null check(cardinality(kinds)>0 and kinds<@array['quote','order','release']),
 starts timestamptz not null,ends timestamptz not null check(ends>starts),reason text not null check(length(btrim(reason)) between 1 and 200),
 created timestamptz not null default clock_timestamp(),revoked_at timestamptz,
 primary key(tenant,id),foreign key(tenant,from_actor) references crm.members,foreign key(tenant,to_actor) references crm.members
);
create index delegation_from on sys.delegations(tenant,from_actor) where revoked_at is null;
create index delegation_to on sys.delegations(tenant,to_actor) where revoked_at is null;
create table sys.exports(
 id bigint generated always as identity primary key,at timestamptz not null default clock_timestamp(),
 tenant uuid not null,actor uuid not null,role text not null,what text not null check(length(what)<=40),rows int not null check(rows>=0)
);
create trigger immutable before update or delete or truncate on sys.decisions for each statement execute function crm.immutable();
create trigger immutable before update or delete or truncate on sys.exports for each statement execute function crm.immutable();
create trigger log_approvals after insert on sys.approvals for each row execute function crm.audit_change();
create trigger log_decisions after insert on sys.decisions for each row execute function crm.audit_change();
revoke all on all tables in schema sys from public,crm_runtime,crm_delivery,cost_reader,crm_intake,crm_web,crm_data,crm_flow,crm_login;
do $$ declare t regclass; begin
 foreach t in array array['sys.holidays','sys.approvals','sys.decisions','sys.delegations','sys.exports']::regclass[] loop
  execute format('alter table %s enable row level security',t);
  execute format('alter table %s force row level security',t);
  execute format('create policy owner_functions on %s to crm_identity using(true) with check(true)',t);
 end loop;
end$$;
grant select,insert,delete on sys.holidays to crm_identity;
grant select,insert,update on sys.approvals,sys.delegations to crm_identity;
grant select,insert on sys.decisions,sys.exports to crm_identity;
grant select,insert,delete on crm.grants to crm_identity;

-- 24 clock hours in Vietnam time. The clock stands still from Saturday noon to Monday 08:00 and on holidays.
create function sys.due(t uuid,since timestamptz) returns timestamptz language plpgsql stable security definer set search_path=pg_catalog as $$
declare at timestamp:=since at time zone interval '7 hours'; remaining interval:='24 hours'; stop timestamp; wd int;
begin
 loop
  wd:=extract(isodow from at);
  if exists(select from sys.holidays h where h.tenant=t and h.day=at::date) then at:=date_trunc('day',at)+interval '1 day';continue;end if;
  if wd=7 or (wd=6 and at::time>='12:00') then at:=date_trunc('week',at)+interval '7 days 8 hours';continue;end if;
  if wd=1 and at::time<'08:00' then at:=date_trunc('day',at)+interval '8 hours';continue;end if;
  stop:=date_trunc('day',at)+case when wd=6 then interval '12 hours' else interval '1 day' end;
  if at+remaining<=stop then return (at+remaining) at time zone interval '7 hours';end if;
  remaining:=remaining-(stop-at);
  at:=stop;
 end loop;
end$$;

-- Whoever already has a hand in this request, in person or through someone else. None of them may decide again.
create function sys.taken(a sys.approvals) returns uuid[] language sql stable security definer set search_path=pg_catalog as $$
 select array_agg(x) from (select a.requester x union select a.author union select actor from sys.decisions where tenant=a.tenant and approval=a.id
 union select on_behalf_of from sys.decisions where tenant=a.tenant and approval=a.id and on_behalf_of is not null) s
$$;
create function sys.may_stand_in(seat text,role text) returns boolean language sql immutable set search_path=pg_catalog as $$
 select case seat when 'manager' then role in ('manager','director') when 'accountant' then role in ('accountant','director')
 when 'director' then role in ('director','manager','sale','accountant','warehouse') else false end
$$;
create function sys.stand_ins(a sys.approvals) returns table(holder uuid,stand_in uuid) language sql stable security definer set search_path=pg_catalog as $$
 select d.from_actor,d.to_actor from sys.delegations d
 join crm.members f on f.tenant=d.tenant and f.actor=d.from_actor and f.enabled
 join crm.role_contexts r on r.tenant=d.tenant and r.actor=d.from_actor and r.position=d.role and r.active
 where d.tenant=a.tenant and d.role=a.chain[a.step] and a.kind=any(d.kinds) and d.revoked_at is null
 and d.starts<=clock_timestamp() and d.ends>clock_timestamp() and (d.role<>'manager' or r.team=a.team)
 and sys.may_enter(d.tenant,d.from_actor) and sys.may_enter(d.tenant,d.to_actor)
 and exists(select from crm.members m join crm.role_contexts x using(tenant,actor) where m.tenant=d.tenant and m.actor=d.to_actor and m.enabled and x.active and sys.may_stand_in(d.role,x.position))
 and not array[d.from_actor,d.to_actor]&&sys.taken(a)
$$;
-- How this person, acting in this role, may decide the current step. No row: not at all.
create function sys.step_mode(a sys.approvals,who uuid,acting text,grp uuid) returns table(mode text,behalf uuid) language sql stable security definer set search_path=pg_catalog as $$
 select x.mode,x.behalf from (
  select 'own' mode,null::uuid behalf,1 rank where acting=a.chain[a.step] and (acting<>'manager' or grp=a.team)
  union all select 'delegate',s.holder,2 from sys.stand_ins(a) s where s.stand_in=who and sys.may_stand_in(a.chain[a.step],acting)
  union all select 'escalated',null,3 where acting='director' and a.chain[a.step]<>'director' and a.due_at<=clock_timestamp() and not exists(select from sys.stand_ins(a))
 ) x where a.status='open' and not who=any(sys.taken(a)) order by x.rank,x.behalf limit 1
$$;
create function sys.open_approval(t uuid,what text,about uuid,rev int,label text,grp uuid,who uuid,maker uuid,content jsonb,steps text[]) returns void
language sql security definer set search_path=pg_catalog as $$
 update sys.approvals set status='void',closed=clock_timestamp() where tenant=t and kind=what and subject=about and status='open';
 insert into sys.approvals(tenant,kind,subject,version,title,team,requester,author,body,chain,due_at)
 values(t,what,about,rev,left(label,160),grp,who,maker,content,steps,sys.due(t,clock_timestamp()));
$$;

-- Quotes and orders. crm_flow keeps the only right to change a phase.
create function crm.lock_record(k uuid) returns void language plpgsql security definer set search_path=pg_catalog as $$
begin perform 1 from crm.records where id=k and tenant=(select tenant from crm.identity()) for update;end$$;
create function crm.set_phase(k uuid,expected int,new_phase text) returns boolean language plpgsql security definer set search_path=pg_catalog as $$
begin
 update crm.records set phase=new_phase where id=k and tenant=(select tenant from crm.identity()) and version=expected and phase='pending';
 return found;
end$$;
create function sys.void_stale() returns trigger language plpgsql security definer set search_path=pg_catalog as $$
begin
 update sys.approvals set status='void',closed=clock_timestamp() where tenant=old.tenant and subject=old.id and kind in ('quote','order') and status='open';
 return null;
end$$;
create trigger void_stale after update of version or delete on crm.records for each row execute function sys.void_stale();

-- People. Admins ask; for the roles below a director confirms (Q138).
create function sys.high(role text) returns boolean language sql immutable set search_path=pg_catalog as $$select role in ('director','manager','accountant')$$;
-- Whoever stands in for one of them right now counts too: taking over that account takes over the lent authority.
create function sys.holds_high(t uuid,who uuid) returns boolean language sql stable security definer set search_path=pg_catalog as $$
 select exists(select from crm.role_contexts where tenant=t and actor=who and active and sys.high(position))
 or exists(select from sys.delegations where tenant=t and to_actor=who and revoked_at is null and ends>clock_timestamp())
$$;
create or replace function sys.set_roles(t uuid,who uuid,wanted jsonb) returns void language plpgsql security definer set search_path=pg_catalog as $$
begin
 update crm.role_contexts r set active=false where r.tenant=t and r.actor=who and r.active
 and not exists(select from jsonb_array_elements(wanted) w where w->>'role'=r.position);
 insert into crm.role_contexts(tenant,actor,position,team,active)
 select t,who,w->>'role',(w->>'team')::uuid,true from jsonb_array_elements(wanted) w
 on conflict(tenant,actor,position) do update set team=excluded.team,active=true;
 update sys.delegations d set revoked_at=clock_timestamp() where d.tenant=t and d.revoked_at is null
 and (d.from_actor=who and not exists(select from jsonb_array_elements(wanted) w where w->>'role'=d.role)
  or d.to_actor=who and not exists(select from jsonb_array_elements(wanted) w where sys.may_stand_in(d.role,w->>'role')));
end$$;
create function sys.person_problem(t uuid,target uuid,mail text,new_kind text,wanted jsonb) returns text language plpgsql stable security definer set search_path=pg_catalog as $$
begin
 if jsonb_typeof(wanted)<>'array' or jsonb_array_length(wanted)=0
 or exists(select from jsonb_array_elements(wanted) w where w->>'role' not in ('director','manager','sale','accountant','warehouse','admin') or w->>'role' is null
  or (w->>'role' in ('manager','sale'))<>((w->>'team') is not null)
  or ((w->>'team') is not null and not exists(select from sys.teams x where x.tenant=t and x.id=(w->>'team')::uuid)))
 or (select count(distinct w->>'role') from jsonb_array_elements(wanted) w)<>jsonb_array_length(wanted)
 or (new_kind='admin')<>exists(select from jsonb_array_elements(wanted) w where w->>'role'='admin')
 or (new_kind='admin' and jsonb_array_length(wanted)<>1) then return 'ROLES';end if;
 if exists(select from sys.people x where x.email=lower(btrim(mail)) and x.status<>'left' and x.actor is distinct from target) then return 'EMAIL_TAKEN';end if;
 return null;
end$$;
-- The write itself, either at once or after a director agreed. by_who is always the administrator who asked.
create function sys.write_person(t uuid,by_who uuid,who uuid,b jsonb) returns void language plpgsql security definer set search_path=pg_catalog as $$
declare p sys.people; before jsonb; wanted jsonb:=b->'roles'; mail text:=lower(btrim(b->>'mail')); leaves timestamptz:=(b->>'leaves')::timestamptz; found_one boolean; note text:=b->>'why';
begin
 select * into p from sys.people where tenant=t and actor=who for update;
 found_one:=found;
 if b->>'op'='google' then
  update sys.people set version=version+1,google_sub=null where tenant=t and actor=who;
  update crm.sessions set revoked=true where tenant=t and actor=who and not revoked;
 elsif b->>'op'='return' then
  update sys.people set status='active',version=version+1,leaves_at=case when leaves_at<=clock_timestamp() then null else leaves_at end where tenant=t and actor=who;
  update crm.members set enabled=true where tenant=t and actor=who;
  update sys.delegations set revoked_at=clock_timestamp() where tenant=t and who in (from_actor,to_actor) and revoked_at is null;
 else
  note:=(select string_agg(w->>'role',',' order by w->>'role') from jsonb_array_elements(wanted) w);
  if not found_one then
   insert into crm.members(tenant,actor,position,team,enabled) values(t,who,wanted->0->>'role',(wanted->0->>'team')::uuid,true);
   insert into sys.people(tenant,actor,email,full_name,showroom,kind,leaves_at) values(t,who,mail,btrim(b->>'name'),nullif(btrim(b->>'room'),''),b->>'kind',leaves);
   perform sys.set_roles(t,who,wanted);
  else
   update sys.people set email=mail,full_name=btrim(b->>'name'),showroom=nullif(btrim(b->>'room'),''),leaves_at=leaves,version=version+1 where tenant=t and actor=who;
   select jsonb_object_agg(r.position,coalesce(r.team::text,'')) into before from crm.role_contexts r where r.tenant=t and r.actor=who and r.active;
   if before is distinct from (select jsonb_object_agg(w->>'role',coalesce(w->>'team','')) from jsonb_array_elements(wanted) w) then
    perform sys.set_roles(t,who,wanted);
    update crm.members set position=wanted->0->>'role',team=(wanted->0->>'team')::uuid where tenant=t and actor=who;
    update crm.sessions set revoked=true where tenant=t and actor=who and not revoked;
   end if;
   -- A leave time that has passed ends the sessions for good; clearing it later must not revive them.
   if least(p.leaves_at,leaves)<=clock_timestamp() then
    update crm.sessions set revoked=true where tenant=t and actor=who and not revoked;
    update sys.delegations set revoked_at=clock_timestamp() where tenant=t and who in (from_actor,to_actor) and revoked_at is null;
   end if;
   -- The Google account goes with the email it was linked under. Otherwise a director could approve one address while
   -- somebody else keeps the key. Whoever controls the email signs in next, so this leaves its own mark. No address is kept.
   if p.email<>mail then
    update sys.people set google_sub=null where tenant=t and actor=who;
    update crm.sessions set revoked=true where tenant=t and actor=who and not revoked;
    insert into authn.login_events(tenant,actor,by_actor,event,outcome) values(t,who,by_who,'person_email',case when p.google_sub is null then 'next_login' else 'unlinked' end);
   end if;
  end if;
  perform sys.sync_rights(t,who);
 end if;
 update sys.approvals set status='void',closed=clock_timestamp() where tenant=t and kind='people' and subject=who and status='open';
 insert into authn.login_events(tenant,actor,by_actor,event,outcome,reason)
 values(t,who,by_who,case b->>'op' when 'google' then 'reset_google' when 'return' then 'person_active' else case when found_one then 'person_edit' else 'person_add' end end,'ok',note);
end$$;
create or replace function sys.person_save(target uuid,expected int,new_name text,mail text,new_kind text,room text,leaves timestamptz,wanted jsonb) returns text
language plpgsql security definer set search_path=pg_catalog as $$
declare c crm.sessions; p sys.people; state text; who uuid:=coalesce(target,gen_random_uuid()); content jsonb;
begin
 -- Same key as person_state: two administrators cannot act on each other at once.
 perform pg_advisory_xact_lock(hashtextextended('sys.people',11));
 state:=sys.admin_state();
 if state<>'ok' then return state;end if;
 c:=authn.current_session();
 if target=c.actor then return 'SELF';end if;
 state:=sys.person_problem(c.tenant,target,mail,new_kind,wanted);
 if state is not null then return state;end if;
 if exists(select from sys.approvals a where a.tenant=c.tenant and a.kind='people' and a.status='open' and a.subject<>who and a.body->>'mail'=lower(btrim(mail))) then return 'EMAIL_TAKEN';end if;
 if target is not null then
  select * into p from sys.people where tenant=c.tenant and actor=target for update;
  if not found then return 'NOT_FOUND';end if;
  if p.version is distinct from expected then return 'CONFLICT';end if;
  if p.kind<>new_kind then return 'ROLES';end if;
  if p.status='left' then return 'STATE';end if;
 end if;
 content:=jsonb_build_object('op','save','name',btrim(new_name),'mail',lower(btrim(mail)),'kind',new_kind,'room',room,'leaves',leaves,'roles',wanted);
 if (exists(select from jsonb_array_elements(wanted) w where sys.high(w->>'role')
   and not exists(select from crm.role_contexts r where r.tenant=c.tenant and r.actor=target and r.active and r.position=w->>'role' and r.team is not distinct from (w->>'team')::uuid))
  or (sys.holds_high(c.tenant,target) and p.email<>lower(btrim(mail)))
  -- Past the leave time they are gone. Moving that time is a new appointment, as in person_state.
  or (p.leaves_at<=clock_timestamp() and coalesce(leaves>clock_timestamp(),true) and exists(select from jsonb_array_elements(wanted) w where sys.high(w->>'role'))))
 -- Only the very first director needs nobody's consent. Locking a director does not bring this back.
 and not (wanted @> '[{"role":"director"}]' and not exists(select from crm.role_contexts r where r.tenant=c.tenant and r.position='director')) then
  perform sys.open_approval(c.tenant,'people',who,coalesce(p.version,0),new_name,null,c.actor,c.actor,content,array['director']);
  return 'PENDING';
 end if;
 perform sys.write_person(c.tenant,c.actor,who,content);
 return 'ok';
end$$;
create or replace function sys.person_state(target uuid,expected int,new_status text,why text) returns text language plpgsql security definer set search_path=pg_catalog as $$
declare c crm.sessions; p sys.people; state text; content jsonb;
begin
 perform pg_advisory_xact_lock(hashtextextended('sys.people',11));
 state:=sys.admin_state();
 if state<>'ok' then return state;end if;
 c:=authn.current_session();
 if target=c.actor then return 'SELF';end if;
 if new_status not in ('active','locked','left') or length(btrim(coalesce(why,''))) not between 1 and 200 then return 'REASON';end if;
 select * into p from sys.people where tenant=c.tenant and actor=target for update;
 if not found then return 'NOT_FOUND';end if;
 if p.version is distinct from expected then return 'CONFLICT';end if;
 if new_status<>'left' and exists(select from sys.people x where x.email=p.email and x.status<>'left' and x.actor<>target) then return 'EMAIL_TAKEN';end if;
 -- Coming back after leaving with a high role is a new appointment. A locked person keeps the roles they had.
 if new_status='active' and (p.status='left' or coalesce(p.leaves_at<=clock_timestamp(),false)) and sys.holds_high(c.tenant,target) then
  content:=jsonb_build_object('op','return','mail',p.email,'why',btrim(why));
  perform sys.open_approval(c.tenant,'people',target,p.version,p.full_name,null,c.actor,c.actor,content,array['director']);
  return 'PENDING';
 end if;
 update sys.people set status=new_status,version=version+1,leaves_at=case when new_status='active' and leaves_at<=clock_timestamp() then null else leaves_at end where tenant=c.tenant and actor=target;
 update crm.members set enabled=(new_status='active') where tenant=c.tenant and actor=target;
 update crm.sessions set revoked=true where tenant=c.tenant and actor=target and not revoked;
 -- What a locked administrator asked for goes with them.
 update sys.approvals set status='void',closed=clock_timestamp() where tenant=c.tenant and kind='people' and (subject=target or (requester=target and new_status<>'active')) and status='open';
 if new_status<>'active' or p.leaves_at<=clock_timestamp() then
  update sys.delegations set revoked_at=clock_timestamp() where tenant=c.tenant and target in (from_actor,to_actor) and revoked_at is null;
 end if;
 insert into authn.login_events(tenant,actor,by_actor,event,outcome,reason) values(c.tenant,target,c.actor,'person_'||new_status,'ok',btrim(why));
 return 'ok';
end$$;
create or replace function sys.person_reset(target uuid,expected int,what text,why text) returns text language plpgsql security definer set search_path=pg_catalog as $$
declare c crm.sessions; p sys.people; state text; content jsonb;
begin
 perform pg_advisory_xact_lock(hashtextextended('sys.people',11));
 state:=sys.admin_state();
 if state<>'ok' then return state;end if;
 c:=authn.current_session();
 if target=c.actor then return 'SELF';end if;
 if what not in ('factor','google') or length(btrim(coalesce(why,''))) not between 1 and 200 then return 'REASON';end if;
 select * into p from sys.people where tenant=c.tenant and actor=target for update;
 if not found then return 'NOT_FOUND';end if;
 if p.version is distinct from expected then return 'CONFLICT';end if;
 if what='google' then
  content:=jsonb_build_object('op','google','mail',p.email,'why',btrim(why));
  if sys.holds_high(c.tenant,target) then
   perform sys.open_approval(c.tenant,'people',target,p.version,p.full_name,null,c.actor,c.actor,content,array['director']);
   return 'PENDING';
  end if;
  perform sys.write_person(c.tenant,c.actor,target,content);
  return 'ok';
 end if;
 update sys.people set version=version+1 where tenant=c.tenant and actor=target;
 delete from authn.factor where actor=target;
 delete from authn.recovery where actor=target;
 update crm.sessions set revoked=true where tenant=c.tenant and actor=target and not revoked;
 update sys.approvals set status='void',closed=clock_timestamp() where tenant=c.tenant and kind='people' and subject=target and status='open';
 insert into authn.login_events(tenant,actor,by_actor,event,outcome,reason) values(c.tenant,target,c.actor,'reset_factor','ok',btrim(why));
 return 'ok';
end$$;
-- What was asked must still be true when somebody agrees to it.
create function sys.apply_people(a sys.approvals) returns text language plpgsql security definer set search_path=pg_catalog as $$
declare p sys.people; problem text;
begin
 select * into p from sys.people where tenant=a.tenant and actor=a.subject for update;
 if coalesce(p.version,0)<>a.version then return 'CONFLICT';end if;
 if a.body->>'op'='save' then
  problem:=sys.person_problem(a.tenant,case when a.version>0 then a.subject end,a.body->>'mail',a.body->>'kind',a.body->'roles');
 elsif a.body->>'op'='return' and exists(select from sys.people x where x.email=p.email and x.status<>'left' and x.actor<>a.subject) then
  problem:='EMAIL_TAKEN';
 end if;
 if problem is null then perform sys.write_person(a.tenant,a.requester,a.subject,a.body);end if;
 return problem;
end$$;

-- One decision on the current step. Locks go record or people first, request second, as every other writer does.
create function sys.settle(k uuid,at_step int,accept boolean,note text) returns text language plpgsql security definer set search_path=pg_catalog as $$
declare m crm.members; a sys.approvals; how record; n int; outcome text; problem text;
begin
 select * into m from crm.identity();
 if not found then return 'FORBIDDEN';end if;
 select * into a from sys.approvals where tenant=m.tenant and id=k;
 if not found then return 'NOT_FOUND';end if;
 if a.kind='people' then perform pg_advisory_xact_lock(hashtextextended('sys.people',11));
 elsif a.kind in ('quote','order') then perform crm.lock_record(a.subject);end if;
 -- The member row before the audit chain, the order in which role changes take them.
 perform 1 from crm.members where tenant=m.tenant and actor=m.actor for key share;
 select * into a from sys.approvals where tenant=m.tenant and id=k for update;
 if a.status<>'open' or a.step is distinct from at_step then return 'CONFLICT';end if;
 select * into how from sys.step_mode(a,m.actor,m.position,m.team);
 if not found then return 'FORBIDDEN';end if;
 if a.kind='people' and not coalesce((authn.current_session()).confirmed_at>clock_timestamp()-interval '10 minutes',false) then return 'REAUTH_REQUIRED';end if;
 if accept is null or length(note)>500 or (not accept and length(btrim(coalesce(note,'')))=0) then return 'REASON';end if;
 n:=a.step;
 -- A director who stands in for a manager answers the director's step in the same breath.
 if m.position='director' and a.chain[n]='manager' and a.chain[n+1]='director' then n:=n+1;end if;
 -- Somebody who is also the only director would leave the next step to nobody by answering this one.
 if accept and a.chain[n+1]='director' and exists(select from crm.role_contexts r where r.tenant=m.tenant and r.actor=m.actor and r.position='director' and r.active)
  and not exists(select from crm.role_contexts r join crm.members x using(tenant,actor) where r.tenant=m.tenant and r.position='director' and r.active and x.enabled
   and r.actor<>m.actor and not r.actor=any(sys.taken(a)) and sys.may_enter(r.tenant,r.actor)) then return 'NO_NEXT';end if;
 outcome:=case when not accept then 'rejected' when n<cardinality(a.chain) then 'open' else 'approved' end;
 if a.kind='people' and outcome='approved' then problem:=sys.apply_people(a);
 elsif a.kind in ('quote','order') and outcome<>'open' and not crm.set_phase(a.subject,a.version,case when accept then 'published' else 'rejected' end) then problem:='CONFLICT';
 end if;
 if problem is not null then
  if problem='CONFLICT' then update sys.approvals set status='void',closed=clock_timestamp() where tenant=a.tenant and id=a.id;end if;
  return problem;
 end if;
 insert into sys.decisions(tenant,approval,step,role,actor,on_behalf_of,mode,accepted,reason)
 values(a.tenant,a.id,n,a.chain[a.step],m.actor,how.behalf,how.mode,accept,nullif(btrim(note),''));
 update sys.approvals set status=outcome,step=case when outcome='open' then n+1 else n end,
 due_at=case when outcome='open' then sys.due(a.tenant,clock_timestamp()) else due_at end,
 closed=case when outcome<>'open' then clock_timestamp() end where tenant=a.tenant and id=a.id;
 if a.kind='people' then
  insert into authn.login_events(tenant,actor,by_actor,event,outcome) values(a.tenant,a.subject,m.actor,'people_decision',outcome);
 end if;
 return outcome;
end$$;
create function sys.settle_record(about uuid,seat text,accept boolean,note text) returns text language plpgsql security definer set search_path=pg_catalog as $$
declare a sys.approvals; answer text;
begin
 select x.* into a from sys.approvals x join crm.identity() m on m.tenant=x.tenant where x.subject=about and x.kind in ('quote','order') and x.status='open';
 if not found or a.chain[a.step]<>seat then raise exception 'not at this step' using errcode='40001';end if;
 answer:=sys.settle(a.id,a.step,accept,note);
 if answer='REASON' then raise exception 'reason required' using errcode='22023';end if;
 if answer='CONFLICT' then raise exception 'stale' using errcode='40001';end if;
 if answer not in ('open','approved','rejected') then raise exception 'invalid reviewer' using errcode='42501';end if;
 return answer;
end$$;
-- Same call as before. The steps now come from sys. Discounts are not stored on the server yet, so a sale's document
-- always needs both seats; the threshold in Q34 arrives together with the money tables.
create or replace function crm.review(k uuid,expected int,level_no int,accept boolean,note text) returns text
 language plpgsql security definer set search_path=pg_catalog as $$
declare r crm.records; m crm.members;
begin
 select * into strict m from crm.identity();
 select * into r from crm.records where tenant=m.tenant and id=k for update;
 if not found or not crm.record_ok(m.tenant,k,'read') then raise exception 'not found' using errcode='P0002';end if;
 if r.resource not in ('quote','order') or level_no is null or level_no not in (0,1,2)
 or not crm.record_ok(m.tenant,k,case when level_no=0 then 'submit' else 'approve' end)
 then raise exception 'denied' using errcode='42501';end if;
 if r.version is distinct from expected then raise exception 'stale' using errcode='40001';end if;
 if level_no=0 then
  if r.phase<>'draft' then raise exception 'not draft' using errcode='40001';end if;
  perform sys.open_approval(m.tenant,r.resource,k,expected,r.title,r.team,m.actor,coalesce(r.assignee,m.actor),null,case when m.position='manager' then array['director'] else array['manager','director'] end);
  update crm.records set phase='pending' where tenant=m.tenant and id=k;
  if not found then raise exception 'denied' using errcode='42501';end if;
  return 'pending';
 end if;
 if r.phase<>'pending' then raise exception 'not pending' using errcode='40001';end if;
 return case sys.settle_record(k,case level_no when 1 then 'manager' else 'director' end,accept,note) when 'open' then 'pending' when 'approved' then 'published' else 'rejected' end;
end$$;

create function sys.inbox() returns table(id uuid,kind text,title text,step int,steps int,role text,requester text,created timestamptz,due timestamptz,mode text,behalf text,body jsonb)
language sql stable security definer set search_path=pg_catalog as $$
 select a.id,a.kind,a.title,a.step,cardinality(a.chain),a.chain[a.step],q.full_name,a.created,a.due_at,x.mode,h.full_name,
 case when a.kind='people' then a.body||jsonb_build_object(
  'roles',(select jsonb_agg(jsonb_build_object('role',w->>'role','team',(select name from sys.teams where tenant=a.tenant and id=(w->>'team')::uuid))) from jsonb_array_elements(a.body->'roles') w),
  'before',(select jsonb_build_object('name',p.full_name,'mail',p.email,'roles',(select jsonb_agg(jsonb_build_object('role',r.position,'team',(select name from sys.teams where tenant=a.tenant and id=r.team)) order by r.position)
   from crm.role_contexts r where r.tenant=a.tenant and r.actor=p.actor and r.active)) from sys.people p where p.tenant=a.tenant and p.actor=a.subject)) end
 from crm.identity() m join sys.approvals a on a.tenant=m.tenant and a.status='open' cross join lateral sys.step_mode(a,m.actor,m.position,m.team) x
 left join sys.people q on q.tenant=a.tenant and q.actor=a.requester left join sys.people h on h.tenant=a.tenant and h.actor=x.behalf
 order by a.due_at,a.id limit 200
$$;
create function sys.sent() returns table(id uuid,kind text,title text,status text,role text,created timestamptz,due timestamptz,reason text)
language sql stable security definer set search_path=pg_catalog as $$
 select a.id,a.kind,a.title,a.status,a.chain[a.step],a.created,a.due_at,(select d.reason from sys.decisions d where d.tenant=a.tenant and d.approval=a.id and not d.accepted)
 from crm.identity() m join sys.approvals a on a.tenant=m.tenant and a.requester=m.actor where a.status='open' or a.closed>clock_timestamp()-interval '30 days'
 order by a.status='open' desc,a.created desc limit 50
$$;
-- Every role this person holds, so the switch can show work waiting on the other side.
create function sys.waiting() returns table(role text,n int) language sql stable security definer set search_path=pg_catalog as $$
 select r.position,(select count(*)::int from sys.approvals a where a.tenant=m.tenant and a.status='open' and exists(select from sys.step_mode(a,m.actor,r.position,r.team)))
 from crm.identity() m join crm.role_contexts r on r.tenant=m.tenant and r.actor=m.actor and r.active where r.position not in ('dealer','admin')
$$;
create function sys.withdraw(k uuid) returns text language plpgsql security definer set search_path=pg_catalog as $$
declare a sys.approvals;
begin
 update sys.approvals x set status='void',closed=clock_timestamp() from crm.identity() m where x.tenant=m.tenant and x.requester=m.actor and x.id=k and x.kind='people' and x.status='open' returning x.* into a;
 if not found then return 'NOT_FOUND';end if;
 insert into authn.login_events(tenant,actor,by_actor,event,outcome) values(a.tenant,a.subject,a.requester,'people_withdraw','ok');
 return 'ok';
end$$;

-- With the address, so the lender sees whose account will hold the authority.
create function sys.delegate_choices() returns table(id uuid,name text,email text) language sql stable security definer set search_path=pg_catalog as $$
 select p.actor,p.full_name,p.email from crm.identity() m join sys.people p on p.tenant=m.tenant and p.actor<>m.actor and p.status='active'
 where exists(select from crm.role_contexts r where r.tenant=p.tenant and r.actor=p.actor and r.active and sys.may_stand_in(m.position,r.position)) order by p.full_name,p.actor
$$;
create function sys.delegate_add(target uuid,what text[],since timestamptz,until timestamptz,why text) returns text language plpgsql security definer set search_path=pg_catalog as $$
declare m crm.members;
begin
 -- Same key as person_state, or a loan could slip past the locking of either side.
 perform pg_advisory_xact_lock(hashtextextended('sys.people',11));
 select * into m from crm.identity();
 if not found or not sys.high(m.position) then return 'FORBIDDEN';end if;
 if coalesce(cardinality(what),0)=0 or not what<@(case m.position when 'accountant' then array['release'] else array['quote','order','release'] end)
 or since is null or until is null or until<=since or until<=clock_timestamp() then return 'INVALID';end if;
 if length(btrim(coalesce(why,''))) not between 1 and 200 then return 'REASON';end if;
 if m.position='director' and not coalesce((authn.current_session()).confirmed_at>clock_timestamp()-interval '10 minutes',false) then return 'REAUTH_REQUIRED';end if;
 if not exists(select from sys.delegate_choices() c where c.id=target) then return 'NOT_FOUND';end if;
 insert into sys.delegations(tenant,from_actor,role,to_actor,kinds,starts,ends,reason) values(m.tenant,m.actor,m.position,target,what,since,until,btrim(why));
 insert into authn.login_events(tenant,actor,by_actor,event,outcome) values(m.tenant,target,m.actor,'delegate','ok');
 return 'ok';
end$$;
create function sys.delegate_stop(k uuid) returns text language plpgsql security definer set search_path=pg_catalog as $$
declare d sys.delegations;
begin
 update sys.delegations x set revoked_at=clock_timestamp() from crm.identity() m where x.tenant=m.tenant and x.from_actor=m.actor and x.id=k and x.revoked_at is null returning x.* into d;
 if not found then return 'NOT_FOUND';end if;
 insert into authn.login_events(tenant,actor,by_actor,event,outcome) values(d.tenant,d.to_actor,d.from_actor,'delegate_end','ok');
 return 'ok';
end$$;
create function sys.delegations_list() returns table(id uuid,mine boolean,person text,role text,kinds text[],starts timestamptz,ends timestamptz,reason text)
language sql stable security definer set search_path=pg_catalog as $$
 select d.id,d.from_actor=m.actor,p.full_name,d.role,d.kinds,d.starts,d.ends,d.reason from crm.identity() m join sys.delegations d on d.tenant=m.tenant and m.actor in (d.from_actor,d.to_actor)
 join sys.people p on p.tenant=d.tenant and p.actor=case when d.from_actor=m.actor then d.to_actor else d.from_actor end
 where d.revoked_at is null and d.ends>clock_timestamp() order by d.starts,d.id
$$;
create function sys.holiday_set(on_day date,off boolean) returns text language plpgsql security definer set search_path=pg_catalog as $$
declare c crm.sessions; state text:=sys.admin_state();
begin
 if state<>'ok' then return state;end if;
 if on_day is null or off is null or on_day not between current_date-366 and current_date+1100 then return 'INVALID';end if;
 c:=authn.current_session();
 if off then insert into sys.holidays values(c.tenant,on_day) on conflict do nothing;
 else delete from sys.holidays where tenant=c.tenant and day=on_day;end if;
 insert into authn.login_events(tenant,by_actor,event,outcome,reason) values(c.tenant,c.actor,'holiday',case when off then 'on' else 'off' end,on_day::text);
 return 'ok';
end$$;
create function sys.holidays_list() returns table(day text) language sql stable security definer set search_path=pg_catalog as $$
 select h.day::text from crm.identity() m join sys.holidays h using(tenant) where m.position='admin' and h.day>=current_date-1 order by h.day
$$;
create function crm.note_export(thing text,n int) returns void language sql security definer set search_path=pg_catalog as $$
 insert into sys.exports(tenant,actor,role,what,rows) select tenant,actor,position,thing,n from crm.identity()
$$;
-- Run by a person on the database host when no director is left to confirm. Nobody is granted this function.
create function sys.owner_approve(k uuid) returns void language plpgsql security definer set search_path=pg_catalog as $$
declare a sys.approvals; problem text;
begin
 perform pg_advisory_xact_lock(hashtextextended('sys.people',11));
 select * into a from sys.approvals where id=k and kind='people' and status='open' for update;
 if not found then raise exception 'no open request';end if;
 if exists(select from crm.role_contexts r join crm.members m using(tenant,actor) where r.tenant=a.tenant and r.position='director' and r.active and m.enabled and sys.may_enter(r.tenant,r.actor)) then
  raise exception 'a director is available';end if;
 problem:=sys.apply_people(a);
 if problem is not null then raise exception 'cannot apply: %',problem;end if;
 update sys.approvals set status='approved',closed=clock_timestamp() where tenant=a.tenant and id=a.id;
 insert into authn.login_events(tenant,actor,event,outcome) values(a.tenant,a.subject,'owner_approve','ok');
end$$;

do $$ declare f regprocedure; owner name:=current_user; begin
 for f in select p.oid::regprocedure from pg_proc p where p.pronamespace='sys'::regnamespace and p.prorettype<>'trigger'::regtype or p.oid in ('sys.void_stale()'::regprocedure,'crm.note_export(text,int)'::regprocedure) loop
  execute format('revoke all on function %s from public',f);
  if (select proowner::regrole::text from pg_proc where oid=f)<>'crm_identity' then execute format('alter function %s owner to crm_identity',f);end if;
 end loop;
 foreach f in array array['sys.settle(uuid,int,boolean,text)','sys.inbox()','sys.sent()','sys.waiting()','sys.withdraw(uuid)','sys.delegate_choices()',
  'sys.delegate_add(uuid,text[],timestamptz,timestamptz,text)','sys.delegate_stop(uuid)','sys.delegations_list()','sys.holiday_set(date,boolean)','sys.holidays_list()']::regprocedure[] loop
  execute format('grant execute on function %s to crm_login',f);
 end loop;
 foreach f in array array['crm.lock_record(uuid)','crm.set_phase(uuid,int,text)']::regprocedure[] loop
  execute format('revoke all on function %s from public',f);
  execute format('alter function %s owner to crm_flow',f);
  execute format('grant execute on function %s to crm_identity',f);
 end loop;
 grant execute on function sys.open_approval(uuid,text,uuid,int,text,uuid,uuid,uuid,jsonb,text[]),sys.settle_record(uuid,text,boolean,text) to crm_flow;
 grant execute on function crm.note_export(text,int) to crm_runtime;
 execute format('grant execute on function sys.owner_approve(uuid) to %I',owner);
 execute format('grant execute on function sys.due(uuid,timestamptz) to %I',owner);
end$$;
revoke create on schema crm,sys from crm_identity;
revoke create on schema crm from crm_flow;

do $$ begin
 if exists(select from pg_class c join pg_roles r on r.oid=c.relowner where c.relnamespace in ('crm'::regnamespace,'vault'::regnamespace,'authn'::regnamespace,'sys'::regnamespace) and r.rolname in ('crm_login','crm_identity','crm_flow'))
 or exists(select from pg_class c cross join unnest(array['crm_login','crm_runtime','crm_flow','crm_delivery','crm_intake']) r where c.relnamespace='sys'::regnamespace and c.relkind in ('r','v','m','p') and has_table_privilege(r,c.oid,'select,insert,update,delete,truncate'))
 or exists(select from pg_proc p where p.pronamespace='sys'::regnamespace and has_function_privilege('crm_runtime',p.oid,'execute'))
 then raise exception 'Approval tables are open to a login role';end if;
end$$;
commit;
