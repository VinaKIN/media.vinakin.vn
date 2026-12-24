begin;
create table crm.project_locks(
 tenant uuid,id uuid default gen_random_uuid(),project uuid not null,owner_id uuid not null,
 starts timestamptz not null default clock_timestamp(),ends timestamptz not null,cooling interval not null default '0',
 protected_until timestamptz not null, primary key(tenant,id),foreign key(tenant,project) references crm.records,
 foreign key(tenant,owner_id) references crm.members,check(ends>starts and cooling>=interval '0' and protected_until=ends+cooling)
);
-- Prevent overlapping protected windows for the same project.
create extension if not exists btree_gist;
alter table crm.project_locks add constraint no_overlap exclude using gist(tenant with =,project with =,tstzrange(starts,protected_until,'[)') with &&);
create table crm.transfer_requests(
 tenant uuid,id uuid default gen_random_uuid(),lock_id uuid not null,requester uuid not null,reviewer uuid,deadline timestamptz not null,
 decision text check(decision in ('approved','rejected')),reason text,primary key(tenant,id),
 foreign key(tenant,lock_id) references crm.project_locks,foreign key(tenant,requester) references crm.members,foreign key(tenant,reviewer) references crm.members,
 check(reviewer<>requester),check((decision is null)=(reviewer is null)),check(decision<>'rejected' or coalesce(length(trim(reason)),0)>0)
);
create table crm.webhook_idempotency(
 tenant uuid,id uuid default gen_random_uuid(),record_id uuid not null, destination text not null check(destination in ('accounting','zalo-oa','zns','sms','email')),
 idempotency_key uuid not null,actor uuid not null,payload_hash bytea not null,
 state text not null default 'ready' check(state in ('ready','leased','sent','dead','reconcile')),
 attempt int not null default 0, available timestamptz not null default clock_timestamp(),lease uuid,until_at timestamptz,
 primary key(tenant,id),unique(tenant,destination,idempotency_key), foreign key(tenant,record_id) references crm.records,foreign key(tenant,actor) references crm.members
);
create table crm.webhook_dlq(tenant uuid,id uuid,reason text not null,created timestamptz default clock_timestamp(),primary key(tenant,id),foreign key(tenant,id) references crm.webhook_idempotency);
alter table crm.project_locks enable row level security;
alter table crm.project_locks force row level security;
create trigger log_project_locks after insert or update or delete on crm.project_locks for each row execute function crm.audit_change();
alter table crm.transfer_requests enable row level security;
alter table crm.transfer_requests force row level security;
create trigger log_transfer_requests after insert or update or delete on crm.transfer_requests for each row execute function crm.audit_change();
alter table crm.webhook_idempotency enable row level security;
alter table crm.webhook_idempotency force row level security;
create trigger log_webhook_idempotency after insert or update or delete on crm.webhook_idempotency for each row execute function crm.audit_change();
alter table crm.webhook_dlq enable row level security;
alter table crm.webhook_dlq force row level security;
create trigger log_webhook_dlq after insert or update or delete on crm.webhook_dlq for each row execute function crm.audit_change();
create function crm.record_ok(t uuid,k uuid,op text) returns boolean language sql stable security invoker set search_path=pg_catalog as $$
 select exists(select from crm.records where tenant=t and id=k and crm.allowed(t,resource,op,team,assignee,shared))
$$;
create policy lock_read on crm.project_locks for select to crm_runtime using(crm.record_ok(tenant,project,'read'));
create policy lock_new on crm.project_locks for insert to crm_runtime with check(owner_id=(select actor from crm.identity()) and crm.record_ok(tenant,project,'update') and exists(select from crm.records where tenant=project_locks.tenant and id=project and resource='project'));
grant select,insert on crm.project_locks to crm_runtime;
create policy request_read on crm.transfer_requests for select to crm_runtime using(exists(select from crm.project_locks where tenant=transfer_requests.tenant and id=lock_id));
create policy request_new on crm.transfer_requests for insert to crm_runtime with check(requester=(select actor from crm.identity()) and decision is null and deadline>clock_timestamp() and exists(select from crm.project_locks where tenant=transfer_requests.tenant and id=lock_id and ends>=deadline and crm.record_ok(tenant,project,'update')));
create policy review on crm.transfer_requests for update to crm_runtime using(decision is null and deadline>clock_timestamp() and exists(select from crm.project_locks where tenant=transfer_requests.tenant and id=lock_id and crm.record_ok(tenant,project,'approve'))) with check(reviewer=(select actor from crm.identity()) and decision is not null);
grant select,insert,update(reviewer,decision,reason) on crm.transfer_requests to crm_runtime;
grant select on crm.records to crm_delivery;
create policy delivery_read on crm.records for select to crm_delivery using(crm.allowed(tenant,resource,'export',team,assignee,shared) and crm.allowed(tenant,resource,'read',team,assignee,shared));
grant execute on function crm.allowed(uuid,text,text,uuid,uuid,uuid) to crm_delivery;
create policy enqueue on crm.webhook_idempotency for insert to crm_runtime with check(actor=(select actor from crm.identity()) and state='ready' and crm.record_ok(tenant,record_id,'export'));
create policy outbox_read on crm.webhook_idempotency for select to crm_runtime using(crm.record_ok(tenant,record_id,'export'));
create function crm.protect_project() returns trigger language plpgsql security invoker set search_path=pg_catalog as $$
begin
 if old.resource='project' and exists(select from crm.project_locks l where l.tenant=old.tenant and l.project=old.id and l.starts<=statement_timestamp() and l.protected_until>statement_timestamp() and (l.ends<=statement_timestamp() or l.owner_id<>(select actor from crm.identity()))) then
 raise exception 'project protected';
 end if;
 if tg_op='DELETE' then return old; end if;
 return new;
end$$;
revoke all on function crm.protect_project() from public;
create trigger protect before update or delete on crm.records for each row execute function crm.protect_project();
create function crm.check_delivery() returns trigger language plpgsql security invoker set search_path=pg_catalog as $$
begin
 if old.state='dead' and new.state='ready' and crm.record_ok(old.tenant,old.record_id,'replay') then return new;end if;
 if old.state='ready' and new.state='leased' and old.available<=clock_timestamp() then return new;end if;
 if old.state='leased' and (new.state<>'leased' or old.until_at<=clock_timestamp()) then return new;end if;
 raise exception 'invalid transition';
end$$;
revoke all on function crm.check_delivery() from public;
create trigger guard_delivery before update on crm.webhook_idempotency for each row execute function crm.check_delivery();
create policy deliver on crm.webhook_idempotency for all to crm_delivery using(crm.record_ok(tenant,record_id,'export')) with check(crm.record_ok(tenant,record_id,'export'));
create policy dlq on crm.webhook_dlq for all to crm_delivery using(exists(select from crm.webhook_idempotency j where j.tenant=webhook_dlq.tenant and j.id=webhook_dlq.id)) with check(exists(select from crm.webhook_idempotency j where j.tenant=webhook_dlq.tenant and j.id=webhook_dlq.id));
grant select,insert(tenant,record_id,destination,idempotency_key,actor,payload_hash) on crm.webhook_idempotency to crm_runtime;
grant select,update(state,attempt,available,lease,until_at) on crm.webhook_idempotency to crm_delivery;
grant select,insert,delete on crm.webhook_dlq to crm_delivery;
revoke all on function crm.record_ok(uuid,uuid,text) from public;
grant execute on function crm.record_ok(uuid,uuid,text) to crm_runtime,crm_delivery;
commit;
