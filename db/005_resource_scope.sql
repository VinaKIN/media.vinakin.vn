begin;
alter table crm.records drop constraint records_resource_check;
alter table crm.records add constraint records_resource_check check(resource in
 ('customer','contact','deal','activity','project','quote','order','product','category','pricing','report')) not valid;
alter table crm.records validate constraint records_resource_check;
alter table crm.records add column phase text not null default 'draft' check(phase in ('draft','pending','rejected','published'));
-- Runtime has no access to free text or raw sharing and assignment columns.
revoke select,insert on crm.records from crm_runtime,crm_delivery;
grant select(tenant,id,resource,phase,version) on crm.records to crm_runtime,crm_delivery;
grant insert(tenant,resource,title,team,assignee) on crm.records to crm_runtime;
alter policy record_select on crm.records using (
 crm.allowed(tenant,resource,'read',team,assignee,shared)
 and (resource not in ('quote','order','product','category','pricing') or phase='published' or not exists(select from crm.identity() where position='dealer')));
alter policy record_update on crm.records using (phase<>'published' and crm.allowed(tenant,resource,'update',team,assignee,shared))
 with check (phase='draft' and crm.allowed(tenant,resource,'update',team,assignee,shared));
alter policy record_insert on crm.records with check (
 phase='draft' and version=1 and shared is null and crm.allowed(tenant,resource,'create',team,assignee,shared));
-- RLS still controls record visibility. Grant only boolean permission queries.
create or replace function crm.record_ok(t uuid,k uuid,op text) returns boolean language sql stable security definer set search_path=pg_catalog as $$
 select exists(select from crm.records r where r.tenant=t and r.id=k and crm.allowed(t,r.resource,'read',r.team,r.assignee,r.shared)
 and crm.allowed(t,r.resource,op,r.team,r.assignee,r.shared)
 and (r.resource not in ('quote','order','product','category','pricing') or r.phase='published' or not exists(select from crm.identity() where position='dealer')))
$$;
create function crm.check_assignment() returns trigger language plpgsql security definer set search_path=pg_catalog as $$
begin
 if new.assignee is not null and not exists(select from crm.role_contexts a join crm.members m using(tenant,actor)
 where m.enabled and a.active and a.actor=new.assignee and a.tenant=new.tenant and a.team is not distinct from new.team) then
 raise exception 'assignment denied' using errcode='42501';end if;
 return new;
end$$;
revoke all on function crm.check_assignment() from public;
create trigger check_assignment before insert or update of team,assignee on crm.records for each row execute function crm.check_assignment();
create function crm.duplicates(t uuid,r text,label text,revision int) returns setof uuid
 language sql stable security invoker set search_path=pg_catalog as $$
 select id from crm.records where tenant=t and resource=r and lower(btrim(title))=lower(btrim(label))
 and r in ('deal','order','quote','project') and (r<>'quote' or version=revision)
$$;
revoke all on function crm.duplicates(uuid,text,text,int) from public;
commit;
