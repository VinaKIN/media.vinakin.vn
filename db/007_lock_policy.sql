begin;
-- No fallback durations. All three numbers are seconds, configured independently per tenant.
create table crm.lock_policy(
 tenant uuid primary key,hold_seconds integer not null check(hold_seconds between 1 and 31536000),
 cooling_seconds integer not null check(cooling_seconds between 0 and 31536000),
 approval_seconds integer not null check(approval_seconds between 1 and hold_seconds)
);
revoke all on crm.lock_policy from public,crm_runtime,crm_delivery;
revoke insert on crm.project_locks,crm.transfer_requests from crm_runtime;
grant insert(tenant,project,owner_id) on crm.project_locks to crm_runtime;
grant insert(tenant,lock_id,requester) on crm.transfer_requests to crm_runtime;
alter policy lock_new on crm.project_locks with check(owner_id=(select actor from crm.identity()) and crm.record_ok(tenant,project,'protect')
 and exists(select from crm.records r where r.tenant=project_locks.tenant and r.id=project and r.resource='project'));
alter policy request_new on crm.transfer_requests with check(requester=(select actor from crm.identity()) and decision is null and deadline>clock_timestamp()
 and exists(select from crm.project_locks l where l.tenant=transfer_requests.tenant and l.id=lock_id and l.ends>=deadline and crm.record_ok(tenant,l.project,'transfer')));
create function crm.lock_window() returns trigger language plpgsql security definer set search_path=pg_catalog as $$
declare p crm.lock_policy; cutoff timestamptz;
begin
 if new.tenant is distinct from (select tenant from crm.identity()) then raise exception 'denied' using errcode='42501';end if;
 select * into p from crm.lock_policy where tenant=new.tenant;
 if not found then raise exception 'CRM_LOCK_UNCONFIGURED' using errcode='P0503';end if;
 if tg_table_name='project_locks' then
  if not crm.record_ok(new.tenant,new.project,'protect') then raise exception 'denied' using errcode='42501';end if;
  perform 1 from crm.records where tenant=new.tenant and id=new.project and resource='project' for update;
  new.starts:=clock_timestamp();
  new.ends:=new.starts+make_interval(secs=>p.hold_seconds);
  new.cooling:=make_interval(secs=>p.cooling_seconds);
  new.protected_until:=new.ends+new.cooling;
 else
  select ends into cutoff from crm.project_locks where tenant=new.tenant and id=new.lock_id and starts<=clock_timestamp() and ends>clock_timestamp() for update;
  if not found then raise exception 'lock expired' using errcode='40001';end if;
  new.deadline:=least(cutoff,clock_timestamp()+make_interval(secs=>p.approval_seconds));
 end if;
 return new;
end$$;
revoke all on function crm.lock_window() from public;
create trigger lock_window before insert on crm.project_locks for each row execute function crm.lock_window();
create trigger transfer_window before insert on crm.transfer_requests for each row execute function crm.lock_window();
-- Dedicated flow role can lock an existing project or request, without granting direct row writes to callers.
grant usage,create on schema crm to crm_flow;
grant select on crm.lock_policy,crm.project_locks to crm_flow;
grant update(ends) on crm.project_locks to crm_flow;
create policy flow_lock on crm.project_locks for all to crm_flow using(tenant=(select tenant from crm.identity())) with check(tenant=(select tenant from crm.identity()));
alter policy workflow_write on crm.records using(resource in ('project','quote','order') and tenant=(select tenant from crm.identity()));
alter function crm.lock_window() owner to crm_flow;
revoke create on schema crm from crm_flow;
commit;
