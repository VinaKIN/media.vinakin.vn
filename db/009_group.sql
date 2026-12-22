begin;
-- Independent reviewed grants. Do not change existing CRM project or dealer permissions.
create function crm.hub_right(k text) returns boolean language sql stable security definer
 set search_path=pg_catalog as $$
 select exists(select from crm.identity() m join crm.grants g using(tenant,actor,position)
 where g.reviewed and g.resource='hub.'||k and g.op=case k
 when 'read' then 'read' when 'internal' then 'read' when 'media' then 'read'
 when 'review' then 'approve' when 'quote' then 'approve' when 'advance' then 'update'
 when 'share' then 'export' else 'create' end
 and case k when 'register' then m.position='dealer' when 'request' then m.position='dealer'
 when 'order' then m.position='dealer' when 'sample' then m.position='sale'
 when 'advance' then m.position='sale' when 'publish' then m.position='director'
 when 'quote' then m.position='director' when 'review' then m.position in ('manager','director')
 when 'share' then m.position in ('manager','director') when 'internal' then m.position<>'dealer'
 else k in ('message','read','media') end)
$$;
revoke all on function crm.hub_right(text) from public;
grant execute on function crm.hub_right(text) to crm_runtime;

-- Provisioned explicitly by operations. No automatic assignment from user input.
create table crm.hub_routes(
 tenant uuid, dealer uuid, team uuid not null, assignee uuid not null,
 primary key(tenant,dealer),foreign key(tenant,assignee) references crm.members
);
revoke all on crm.hub_routes from public,crm_runtime,crm_delivery;
create table crm.hub_projects(
 tenant uuid,id uuid default gen_random_uuid(),dealer uuid not null,team uuid not null,assignee uuid not null,
 name text not null check(length(btrim(name)) between 1 and 140),
 address text not null check(length(btrim(address)) between 1 and 140),
 brand text not null check(brand in ('Romadio','Cmech','Ponzio','VinaKIN DOOR')),
 partner text not null check(partner in ('Đại lý','Thầu nhôm kính','Kiến trúc sư','Chủ đầu tư','Chủ nhà')),
 at timestamptz not null,until_at timestamptz not null check(until_at>at),
 primary key(tenant,id),foreign key(tenant,dealer) references crm.hub_routes,
 foreign key(tenant,assignee) references crm.members
);
create unique index hub_location on crm.hub_projects(tenant,lower(regexp_replace(btrim(normalize(address,NFC)), '[[:space:]]+', ' ', 'g')));
create function crm.route_hub_project() returns trigger language plpgsql security definer set search_path=pg_catalog as $$
declare m crm.members; seconds integer;
begin
 select * into strict m from crm.identity();
 if new.tenant is distinct from m.tenant or not crm.hub_right('register') then raise exception 'denied' using errcode='42501';end if;
 select r.team,r.assignee,p.hold_seconds into new.team,new.assignee,seconds
 from crm.hub_routes r join crm.lock_policy p using(tenant)
 join crm.role_contexts c on c.tenant=r.tenant and c.team=r.team and c.actor=r.assignee and c.position='sale' and c.active
 join crm.members u on u.tenant=c.tenant and u.actor=c.actor and u.enabled
 where r.tenant=m.tenant and r.dealer=m.dealer;
 if not found then raise exception 'missing route or policy' using errcode='P0503';end if;
 new.dealer:=m.dealer; new.at:=clock_timestamp();new.until_at:=new.at+make_interval(secs=>seconds);
 return new;
end$$;
revoke all on function crm.route_hub_project() from public;
create trigger hub_route before insert on crm.hub_projects for each row execute function crm.route_hub_project();
alter table crm.hub_projects enable row level security;
alter table crm.hub_projects force row level security;
create policy scoped on crm.hub_projects for select to crm_runtime using(
 crm.hub_right('read') and exists(select from crm.identity() m where m.tenant=hub_projects.tenant and
 case m.position when 'director' then true when 'manager' then m.team=hub_projects.team
 when 'sale' then m.actor=hub_projects.assignee when 'dealer' then m.dealer=hub_projects.dealer else false end));
create policy register on crm.hub_projects for insert to crm_runtime with check(
 crm.hub_right('read') and crm.hub_right('register') and exists(select from crm.identity() m
 where m.tenant=hub_projects.tenant and m.dealer=hub_projects.dealer));
grant select,insert(tenant,name,address,brand,partner) on crm.hub_projects to crm_runtime;

-- Approved reference metadata only. No freeform tags, arbitrary JSON, URLs, files or monetary fields.
create table crm.hub_media(
 tenant uuid,id uuid,brand text not null check(brand in ('Romadio','Cmech','Ponzio','VinaKIN DOOR')),
 kind text not null check(kind in ('Catalogue','Mặt cắt','Ảnh công trình','Video','Bản vẽ')),
 version int not null check(version>0),at timestamptz not null default clock_timestamp(),
 primary key(tenant,id),unique(tenant,brand,kind,version)
);
alter table crm.hub_media enable row level security;
alter table crm.hub_media force row level security;
create policy scoped on crm.hub_media for select to crm_runtime using(tenant=(select tenant from crm.identity()) and crm.hub_right('media'));
create policy publish on crm.hub_media for insert to crm_runtime with check(
 tenant=(select tenant from crm.identity()) and crm.hub_right('media') and crm.hub_right('publish'));
create function crm.hub_next_version() returns trigger language plpgsql set search_path=pg_catalog as $$
begin
 if new.version<>(select coalesce(max(v.version),0)+1 from crm.hub_media v where v.tenant=new.tenant and v.brand=new.brand and v.kind=new.kind)
 then raise exception 'invalid revision' using errcode='40001';end if;
 return new;
end$$;
revoke all on function crm.hub_next_version() from public;
create trigger hub_version before insert on crm.hub_media for each row execute function crm.hub_next_version();
grant select,insert(tenant,id,brand,kind,version) on crm.hub_media to crm_runtime;

create table crm.hub_events(
 tenant uuid,id uuid default gen_random_uuid(),project uuid not null,actor uuid not null,position text not null,
 ordinal bigint generated always as identity,at timestamptz not null default clock_timestamp(),
 action jsonb not null check(jsonb_typeof(action)='object' and action->>'op' in ('request','sample','review','message','quote','order','advance')),
 file_id uuid generated always as (coalesce(action->>'drawing',action->>'asset')::uuid) stored,
 primary key(tenant,id),foreign key(tenant,project) references crm.hub_projects,
 foreign key(tenant,file_id) references crm.hub_media,foreign key(tenant,actor,position) references crm.role_contexts
);
create index hub_timeline on crm.hub_events(tenant,project,ordinal);
alter table crm.hub_events enable row level security;
alter table crm.hub_events force row level security;
create policy scoped on crm.hub_events for select to crm_runtime using(
 exists(select from crm.hub_projects p where p.tenant=hub_events.tenant and p.id=hub_events.project)
 and (action->>'op'<>'message' or action->'internal'='false'::jsonb or crm.hub_right('internal'))
 and (file_id is null or crm.hub_right('media')));
create policy append on crm.hub_events for insert to crm_runtime with check(
 crm.hub_right('read') and crm.hub_right('media') and crm.hub_right(action->>'op')
 and exists(select from crm.identity() m where (m.tenant,m.actor,m.position)=(hub_events.tenant,hub_events.actor,hub_events.position))
 and exists(select from crm.hub_projects p where p.tenant=hub_events.tenant and p.id=hub_events.project
 and (p.until_at>clock_timestamp() or action->>'op' in ('message','advance')))
 and (not (action ? 'asset') or crm.hub_right('share'))
 and (action->>'op'<>'message' or action->'internal'='false'::jsonb or crm.hub_right('internal')));
grant select,insert(tenant,project,actor,position,action) on crm.hub_events to crm_runtime;
-- Multi-role actors cannot review their own submission or sign twice.
create function crm.hub_reviewer() returns trigger language plpgsql set search_path=pg_catalog as $$
begin
 if new.action->>'op'='review' and exists(
 select from crm.hub_events e where e.tenant=new.tenant and e.project=new.project and e.actor=new.actor
 and e.action->>'op' in ('review','sample') and e.ordinal>=(
 select max(s.ordinal) from crm.hub_events s where s.tenant=e.tenant and s.project=e.project and s.action->>'op'='sample'))
 then raise exception 'distinct reviewers required' using errcode='42501';end if;
 return new;
end$$;
revoke all on function crm.hub_reviewer() from public;
create trigger hub_reviewer before insert on crm.hub_events for each row execute function crm.hub_reviewer();
revoke all on crm.hub_projects,crm.hub_events,crm.hub_media from public,crm_delivery,cost_reader;
create trigger log_hub_project after insert on crm.hub_projects for each row execute function crm.audit_change();
create trigger log_hub_event after insert on crm.hub_events for each row execute function crm.audit_change();
create trigger log_hub_media after insert on crm.hub_media for each row execute function crm.audit_change();
commit;
