begin;
-- Keep members as the actor directory. Membership contexts and grants have independent lifetimes.
create table crm.role_contexts (
 tenant uuid, actor uuid, position text check(position in ('director','manager','sale','dealer')),
 team uuid, dealer uuid, active boolean not null default false,
 primary key(tenant,actor,position),foreign key(tenant,actor) references crm.members
);
insert into crm.role_contexts select tenant,actor,position,team,dealer,enabled from crm.members;
alter table crm.sessions add column selected_role text;
alter table crm.sessions add column binding uuid not null default gen_random_uuid() unique;
update crm.sessions s set selected_role=m.position from crm.members m where (m.tenant,m.actor)=(s.tenant,s.actor);
alter table crm.sessions add foreign key(tenant,actor,selected_role) references crm.role_contexts;
alter table crm.grants add column position text;
alter table crm.grants add column reviewed boolean not null default false;
update crm.grants g set position=m.position from crm.members m where (m.tenant,m.actor)=(g.tenant,g.actor);
alter table crm.grants drop constraint grants_pkey, drop constraint grants_op_check;
alter table crm.grants add primary key(tenant,actor,position,resource,op),
 add foreign key(tenant,actor,position) references crm.role_contexts,
 add check(op in ('read','create','update','delete','approve','export','ai','replay','transfer','protect','submit','import'));
revoke all on crm.role_contexts from public,crm_runtime,crm_delivery,cost_reader;
create or replace function crm.identity() returns setof crm.members language sql stable security definer set search_path=pg_catalog as $$
 select m.tenant,m.actor,r.position,r.team,r.dealer,m.enabled
 from crm.sessions s join crm.members m using(tenant,actor) join crm.role_contexts r using(tenant,actor)
 where s.selected_role=r.position and r.active and m.enabled and not s.revoked and s.expires>statement_timestamp()
 and s.binding=nullif(current_setting('crm.binding',true),'')::uuid
$$;
create or replace function crm.bind_session(handle uuid, subject_id uuid, thumbprint text) returns boolean
language plpgsql security definer set search_path=pg_catalog as $$
declare context_id uuid;
begin
 perform set_config('crm.binding','',true);
 select binding into context_id from crm.sessions
 where sid=handle and actor=subject_id and device=thumbprint and not revoked and expires>clock_timestamp();
 if context_id is null then return false;end if;
 perform set_config('crm.binding',context_id::text,true);
 return exists(select from crm.identity());
end$$;
create function crm.has_op(r text,operation text) returns boolean language sql stable security definer set search_path=pg_catalog as $$
 select exists(select from crm.identity() m join crm.grants g using(tenant,actor,position)
 where g.reviewed and g.resource=r and g.op=operation and r not in ('cost','cost_ledger','grants')
 and (m.position<>'dealer' or (operation='read' and r not in ('report','project'))))
$$;
revoke all on function crm.has_op(text,text) from public;
grant execute on function crm.has_op(text,text) to crm_runtime,crm_delivery;
create or replace function crm.allowed(t uuid,r text,operation text,grp uuid,assignee uuid,shared uuid) returns boolean
language sql stable security definer set search_path=pg_catalog as $$
 select exists(select from crm.identity() m where m.tenant=t and crm.has_op(r,operation)
 and case m.position when 'director' then true when 'manager' then m.team=grp
 when 'sale' then m.actor=assignee and (operation<>'create' or m.team is not distinct from grp)
 when 'dealer' then m.dealer=shared else false end)
$$;
create or replace function vault.readable(t uuid,k uuid) returns boolean language sql stable security definer set search_path=pg_catalog as $$
 select exists(select from crm.identity() m join vault.approvals a using(tenant,actor) join crm.records r using(tenant)
 where m.tenant=t and r.id=k and a.expires>statement_timestamp()
 and (m.position='director' or (m.position='manager' and m.team=r.team))
 and not exists(select from crm.role_contexts x where x.tenant=t and x.actor=m.actor and x.position in ('dealer','sale') and x.active))
$$;
commit;
