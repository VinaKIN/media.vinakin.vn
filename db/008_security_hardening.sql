begin;
revoke all on all tables in schema vault from crm_runtime,crm_delivery,public;
revoke all on all functions in schema vault from crm_runtime,crm_delivery,public;
revoke all on all tables in schema authn from crm_runtime,crm_delivery,public;
revoke all on crm.audit_log,crm.audit_heads from crm_runtime,crm_delivery,crm_flow,cost_reader,public;
revoke all on crm.members,crm.role_contexts,crm.sessions,crm.grants from crm_runtime,crm_delivery,public;
alter policy dlq on crm.webhook_dlq using(exists(select from crm.webhook_idempotency j where j.tenant=webhook_dlq.tenant and j.id=webhook_dlq.id and crm.record_ok(j.tenant,j.record_id,'replay')));
-- Accounting and other outbound destinations require separate reviewed export permission.
alter policy enqueue on crm.webhook_idempotency with check(actor=(select actor from crm.identity()) and state='ready' and crm.record_ok(tenant,record_id,'export') and attempt=0);
create table crm.alert_receipts(
 tenant uuid,id uuid default gen_random_uuid(),record_id uuid not null,cycle_start timestamptz not null,
 milestone text check(milestone in ('quote','overdue','silent7','silent15')),
 primary key(tenant,id),unique(tenant,record_id,cycle_start,milestone),foreign key(tenant,record_id) references crm.records
);
alter table crm.alert_receipts enable row level security;
alter table crm.alert_receipts force row level security;
revoke all on crm.alert_receipts from public;
create trigger audit_receipt after insert on crm.alert_receipts for each row execute function crm.audit_change();
-- No send grants until automation is approved.
do $$ begin
 if exists(select from pg_roles where rolname in ('crm_runtime','crm_delivery','crm_flow','cost_reader')
 and (rolsuper or rolbypassrls or rolcreaterole)) or
 exists(select from pg_class c join pg_roles r on r.oid=c.relowner where c.relnamespace in ('crm'::regnamespace,'vault'::regnamespace,'authn'::regnamespace)
 and r.rolname in ('crm_runtime','crm_delivery','crm_flow','cost_reader'))
 then raise exception 'Runtime cannot own or bypass protected tables';end if;
end$$;
commit;
