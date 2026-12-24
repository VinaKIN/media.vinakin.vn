begin;
do $$ begin
 if not exists(select from pg_roles where rolname='crm_flow') then create role crm_flow nologin nosuperuser nobypassrls;end if;
 if exists(select from pg_roles where rolname='crm_flow' and (rolsuper or rolbypassrls or rolcanlogin or rolcreaterole))
 or pg_has_role('crm_runtime','crm_flow','member') or pg_has_role('crm_delivery','crm_flow','member') then raise exception 'unsafe workflow role';end if;
end$$;
grant usage,create on schema crm to crm_flow;
grant execute on function crm.identity(),crm.allowed(uuid,text,text,uuid,uuid,uuid),crm.has_op(text,text),crm.record_ok(uuid,uuid,text) to crm_flow;
grant select on crm.records to crm_flow;
grant update(phase) on crm.records to crm_flow;
create policy workflow_lookup on crm.records for select to crm_flow using(tenant=(select tenant from crm.identity()));
create policy workflow_write on crm.records for update to crm_flow
 using(resource in ('quote','order') and tenant=(select tenant from crm.identity()))
 with check(resource in ('quote','order') and tenant=(select tenant from crm.identity()));
alter function crm.record_ok(uuid,uuid,text) owner to crm_flow;
create or replace function crm.duplicates(t uuid,r text,label text,revision int) returns setof uuid
 language sql stable security definer set search_path=pg_catalog as $$
 select id from crm.records where tenant=t and resource=r and lower(btrim(title))=lower(btrim(label))
 and r in ('deal','order','quote','project') and (r<>'quote' or version=revision)
 and crm.record_ok(t,id,'read') and not exists(select from crm.identity() where position='dealer')
$$;
alter function crm.duplicates(uuid,text,text,int) owner to crm_flow;
grant execute on function crm.duplicates(uuid,text,text,int) to crm_runtime;
create table crm.submissions(
 tenant uuid,id uuid default gen_random_uuid(),record_id uuid not null,revision int not null,requester uuid not null,
 primary key(tenant,id),unique(tenant,record_id,revision),
 foreign key(tenant,record_id) references crm.records,foreign key(tenant,requester) references crm.members
);
create table crm.decisions(
 tenant uuid,id uuid default gen_random_uuid(),submission uuid not null,step int not null check(step in (1,2)),
 reviewer uuid not null,accepted boolean not null,reason text,primary key(tenant,id),
 unique(tenant,submission,step),unique(tenant,submission,reviewer),foreign key(tenant,submission) references crm.submissions,
 foreign key(tenant,reviewer) references crm.members,check(accepted or coalesce(length(btrim(reason)),0)>0)
);
alter table crm.submissions enable row level security;
alter table crm.submissions force row level security;
create policy flow_only on crm.submissions for all to crm_flow using(tenant=(select tenant from crm.identity())) with check(tenant=(select tenant from crm.identity()));
grant select,insert on crm.submissions to crm_flow;
create trigger log_submissions after insert on crm.submissions for each row execute function crm.audit_change();
alter table crm.decisions enable row level security;
alter table crm.decisions force row level security;
create policy flow_only on crm.decisions for all to crm_flow using(tenant=(select tenant from crm.identity())) with check(tenant=(select tenant from crm.identity()));
grant select,insert on crm.decisions to crm_flow;
create trigger log_decisions after insert on crm.decisions for each row execute function crm.audit_change();
create function crm.invalidate_revision() returns trigger language plpgsql set search_path=pg_catalog as $$
begin
 if old.phase='published' or new.version<>old.version+1 then raise exception 'invalid revision' using errcode='40001';end if;
 new.phase:='draft';return new;
end$$;
revoke all on function crm.invalidate_revision() from public;
create trigger revise before update of title,version on crm.records for each row execute function crm.invalidate_revision();
-- The record row serializes competing decisions and content revisions.
create function crm.review(k uuid,expected int,level_no int,accept boolean,note text) returns text
 language plpgsql security definer set search_path=pg_catalog as $$
declare r crm.records; m crm.members; req crm.submissions; result text;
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
  insert into crm.submissions(tenant,record_id,revision,requester) values(m.tenant,k,expected,m.actor);
  result:='pending';
 else
  if r.phase<>'pending' then raise exception 'not pending' using errcode='40001';end if;
  select * into strict req from crm.submissions where tenant=m.tenant and record_id=k and revision=expected;
  if m.actor=req.requester or (level_no=1 and (m.position<>'manager' or m.team is null or m.team<>r.team))
   or (level_no=2 and m.position<>'director') or exists(select from crm.decisions where tenant=m.tenant and submission=req.id and reviewer=m.actor)
   then raise exception 'invalid reviewer' using errcode='42501';end if;
  if level_no=2 and not exists(select from crm.decisions where tenant=m.tenant and submission=req.id and step=1 and accepted)
   then raise exception 'waiting for level one' using errcode='40001';end if;
  if accept is null or (not accept and coalesce(length(btrim(note)),0)=0) then raise exception 'reason required' using errcode='22023';end if;
  insert into crm.decisions(tenant,submission,step,reviewer,accepted,reason) values(m.tenant,req.id,level_no,m.actor,accept,case when not accept then btrim(note) end);
  result:=case when not accept then 'rejected' when level_no=1 then 'pending' else 'published' end;
 end if;
 update crm.records set phase=result where tenant=m.tenant and id=k;
 if not found then raise exception 'denied' using errcode='42501';end if;
 return result;
end$$;
alter function crm.review(uuid,int,int,boolean,text) owner to crm_flow;
revoke all on function crm.review(uuid,int,int,boolean,text) from public;
grant execute on function crm.review(uuid,int,int,boolean,text) to crm_runtime;
revoke create on schema crm from crm_flow;
commit;
