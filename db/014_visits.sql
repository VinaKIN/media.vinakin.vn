begin;
-- No grants to employees or policy defaults. Provision approved purposes separately.
create schema work;
create schema work_private;
revoke all on schema work,work_private from public;
grant usage on schema work,work_private to crm_runtime;
create table work.visit_permissions(
 tenant uuid, actor uuid, policy text not null, expires timestamptz not null,
 primary key(tenant,actor), foreign key(tenant,actor) references crm.members
);
create table work.routes(
 tenant uuid, id uuid, owner uuid not null, team uuid, version integer not null check(version>0),
 opened boolean not null, body bytea not null, primary key(tenant,id),
 foreign key(tenant,owner) references crm.members
);
create unique index one_active_visit on work.routes(tenant,owner) where opened;
create table work.route_stops(
 tenant uuid, route uuid, id uuid, customer uuid not null, primary key(tenant,route,id),
 foreign key(tenant,route) references work.routes, foreign key(tenant,customer) references crm.customer_profiles
);
-- Append-only command journal. Evidence reads are separate from ordinary route reads.
create table work.visit_commands(
 tenant uuid, id uuid, route uuid not null, actor uuid not null, action text not null,
 version integer not null, digest bytea not null, recorded timestamptz not null default clock_timestamp(),
 primary key(tenant,id), unique(tenant,route,version), foreign key(tenant,actor) references crm.members,
 foreign key(tenant,route) references work.routes
);
create table work.visits(
 tenant uuid, route uuid, stop uuid, kind text check(kind in ('in','out')), id uuid not null,
 device_at timestamptz not null, received timestamptz not null, primary key(tenant,route,stop,kind),
 foreign key(tenant,route,stop) references work.route_stops, foreign key(tenant,id) references work.visit_commands
);
create table work.visit_links(
 tenant uuid, route uuid not null, stop uuid not null, record uuid, primary key(tenant,record),
 foreign key(tenant,route,stop) references work.route_stops, foreign key(tenant,record) references crm.records
);
create table work.expense_requests(
 tenant uuid, route uuid, id uuid not null, amount_vnd bigint not null check(amount_vnd>0),
 primary key(tenant,route), foreign key(tenant,route) references work.routes,
 foreign key(tenant,id) references work.visit_commands
);
-- Populated by an authorized CRM adapter, never from a value supplied by a salesperson.
create table work.record_customers(
 tenant uuid, id uuid, customer uuid not null, revenue_vnd bigint check(revenue_vnd>=0),
 primary key(tenant,id),foreign key(tenant,id) references crm.records,foreign key(tenant,customer) references crm.customer_profiles
);
create table work_private.evidence(
 tenant uuid, id uuid, route uuid not null, body bytea not null, fingerprint bytea, expires timestamptz not null,
 primary key(tenant,id), foreign key(tenant,id) references work.visit_commands,
 foreign key(tenant,route) references work.routes
);
create index evidence_match on work_private.evidence(tenant,fingerprint) where fingerprint is not null;
create index evidence_expiry on work_private.evidence(expires);
create table work_private.sites(
 tenant uuid, customer uuid, site bytea, body bytea not null, verified_by uuid not null, expires timestamptz not null,
 primary key(tenant,customer,site),foreign key(tenant,customer) references crm.customer_profiles,
 foreign key(tenant,verified_by) references crm.members
);
create table work.evidence_reads(
 tenant uuid, route uuid not null, id uuid not null, actor uuid not null, reason bytea not null, recorded timestamptz not null default clock_timestamp(),
 foreign key(tenant,route) references work.routes, foreign key(tenant,id) references work.visit_commands,
 foreign key(tenant,actor) references crm.members
);
do $$ declare t regclass; begin
 foreach t in array array['work.visit_permissions'::regclass,'work.routes','work.route_stops','work.visit_commands',
 'work.visits','work.visit_links','work.expense_requests','work.record_customers','work.evidence_reads','work_private.evidence','work_private.sites'] loop
 execute format('alter table %s enable row level security',t);
 execute format('alter table %s force row level security',t);
 execute format('revoke all on table %s from public',t);
 end loop;
end $$;
create policy own_permit on work.visit_permissions for select to crm_runtime using(
 exists(select from crm.identity() m where m.tenant=visit_permissions.tenant and m.actor=visit_permissions.actor and m.position<>'dealer') and expires>now());
create policy scoped_routes on work.routes for select to crm_runtime using(
 crm.has_op('visit','read') and exists(select from crm.identity() m where m.tenant=routes.tenant and m.position<>'dealer'
 and (m.actor=routes.owner or m.position='director' or (m.position='manager' and m.team=routes.team))));
create policy new_route on work.routes for insert to crm_runtime with check(
 version=1 and not opened and crm.has_op('visit','create') and exists(select from crm.identity() m where m.tenant=routes.tenant
 and m.actor=routes.owner and m.team is not distinct from routes.team and m.position<>'dealer'));
create policy edit_route on work.routes for update to crm_runtime using(
 exists(select from crm.identity() m where m.tenant=routes.tenant and m.position<>'dealer' and
 ((m.actor=routes.owner and crm.has_op('visit','update')) or
 (m.actor<>routes.owner and crm.has_op('visit','approve') and (m.position='director' or (m.position='manager' and m.team=routes.team))))));
create function work.sees(t uuid,k uuid) returns boolean language sql stable security invoker set search_path=pg_catalog as $$
 select exists(select from work.routes r where r.tenant=t and r.id=k)
$$;
revoke all on function work.sees(uuid,uuid) from public;
grant execute on function work.sees(uuid,uuid) to crm_runtime;
create policy commands_read on work.visit_commands for select to crm_runtime using(work.sees(tenant,route));
create policy commands_write on work.visit_commands for insert to crm_runtime with check(
 work.sees(tenant,route) and exists(select from crm.identity() m join work.routes r on r.tenant=m.tenant where m.actor=visit_commands.actor
 and r.tenant=visit_commands.tenant and r.id=visit_commands.route and r.version=visit_commands.version
 and case when action in ('review','decide') then r.owner<>m.actor and crm.has_op('visit','approve') else r.owner=m.actor end));
create policy stops_write on work.route_stops for insert to crm_runtime with check(work.sees(tenant,route) and crm.record_ok(tenant,customer,'read'));
create policy stops_read on work.route_stops for select to crm_runtime using(work.sees(tenant,route));
create policy stops_replace on work.route_stops for delete to crm_runtime using(
 exists(select from work.routes r join crm.identity() m on m.actor=r.owner and m.tenant=r.tenant where r.tenant=route_stops.tenant and r.id=route_stops.route));
create policy events_write on work.visits for insert to crm_runtime with check(work.sees(tenant,route));
create policy relation_write on work.visit_links for insert to crm_runtime with check(work.sees(tenant,route) and crm.record_ok(tenant,record,'read'));
grant insert on work.visit_links to crm_runtime;
create policy costs_write on work.expense_requests for insert to crm_runtime with check(work.sees(tenant,route));
create policy linked_records on work.record_customers for select to crm_runtime using(
 crm.has_op('visit','read') and crm.record_ok(tenant,customer,'read') and crm.record_ok(tenant,id,'read'));
create policy evidence_write on work_private.evidence for insert to crm_runtime with check(work.sees(tenant,route));
create policy evidence_read on work_private.evidence for select to crm_runtime using(work.sees(tenant,route) and expires>now());
create policy log_access on work.evidence_reads for insert to crm_runtime with check(
 work.sees(tenant,route) and exists(select from crm.identity() m where m.actor=evidence_reads.actor and m.tenant=evidence_reads.tenant));
create policy site_read on work_private.sites for select to crm_runtime using(
 crm.has_op('visit','read') and crm.record_ok(tenant,customer,'read') and expires>now());
create policy site_verify on work_private.sites for insert to crm_runtime with check(
 crm.has_op('visit','approve') and crm.record_ok(tenant,customer,'read') and exists(
 select from crm.identity() m where m.tenant=sites.tenant and m.actor=sites.verified_by and m.position in ('manager','director')));
grant select on work.visit_permissions,work.record_customers,work_private.sites,work_private.evidence,work.route_stops,work.visit_commands,work.routes to crm_runtime;
grant insert on work.routes,work.visit_commands,work.route_stops,work.visits,work.expense_requests,work.evidence_reads,work_private.sites,work_private.evidence to crm_runtime;
grant update(version,opened,body) on work.routes to crm_runtime;
grant delete on work.route_stops to crm_runtime;
-- Maintenance role only. Invoke on schedule even when traffic stops. No access from the browser role.
create function work_private.purge_expired() returns void language sql security invoker set search_path=pg_catalog as $$
 delete from work_private.evidence where expires<=now();
 delete from work_private.sites where expires<=now();
$$;
revoke all on function work_private.purge_expired() from public;
commit;
