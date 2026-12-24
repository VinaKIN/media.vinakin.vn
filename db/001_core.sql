begin;
do $$ begin
if not exists(select from pg_roles where rolname='crm_runtime') then create role crm_runtime nologin nosuperuser nobypassrls; end if;
if not exists(select from pg_roles where rolname='crm_delivery') then create role crm_delivery nologin nosuperuser nobypassrls; end if;
if not exists(select from pg_roles where rolname='cost_reader') then create role cost_reader nologin nosuperuser nobypassrls; end if;
if exists(select from pg_roles where rolname in ('crm_runtime','crm_delivery','cost_reader') and (rolsuper or rolbypassrls or rolcreaterole)) then raise exception 'unsafe role'; end if;
end $$;
create schema crm;
create schema vault;
revoke all on schema crm,vault from public;
revoke all on schema vault from crm_runtime,crm_delivery;
grant usage on schema crm to crm_runtime,crm_delivery;
grant usage on schema vault to cost_reader;
create table crm.members(
 tenant uuid, actor uuid, position text not null check(position in ('director','manager','sale','dealer')),
 team uuid, dealer uuid, enabled boolean not null default false, primary key(tenant,actor)
);
create table crm.grants(
 tenant uuid,actor uuid,resource text,op text check(op in ('read','create','update','delete','approve','export','ai','replay')),
 primary key(tenant,actor,resource,op),foreign key(tenant,actor) references crm.members
);
create table crm.sessions(
 sid uuid primary key,tenant uuid not null,actor uuid not null,device text not null,expires timestamptz not null,revoked boolean not null default false,
 foreign key(tenant,actor) references crm.members
);
-- sid is an opaque, high-entropy session handle issued by the trusted identity service.
create function crm.identity() returns setof crm.members language sql stable security definer set search_path=pg_catalog as $$
 select m.* from crm.members m join crm.sessions s using(tenant,actor)
 where m.enabled and not s.revoked and s.expires>statement_timestamp()
 and s.sid=nullif(current_setting('crm.sid',true),'')::uuid
$$;
create function crm.bind_session(handle uuid, subject_id uuid, thumbprint text) returns boolean
language plpgsql security definer set search_path=pg_catalog as $$
begin
 perform set_config('crm.sid','',true);
 if not exists(select from crm.sessions where sid=handle and actor=subject_id and device=thumbprint and not revoked and expires>clock_timestamp()) then return false; end if;
 perform set_config('crm.sid',handle::text,true);
 return exists(select from crm.identity());
end $$;
create function crm.allowed(t uuid,r text,operation text,grp uuid,assignee uuid,shared uuid) returns boolean
language sql stable security definer set search_path=pg_catalog as $$
 select exists(select from crm.identity() m join crm.grants g using(tenant,actor)
 where m.tenant=t and g.resource=r and g.op=operation and
 case m.position when 'director' then true when 'manager' then m.team=grp
 when 'sale' then m.actor=assignee when 'dealer' then m.dealer=shared else false end)
$$;
create table crm.records(
 tenant uuid,id uuid default gen_random_uuid(), resource text not null check(resource in ('project','deal','quote','order')),
 team uuid,assignee uuid,shared uuid,title text not null check(length(title) between 1 and 160),version int not null default 1 check(version>0),
 primary key(tenant,id),foreign key(tenant,assignee) references crm.members
);
create index candidate_duplicates on crm.records(tenant,resource,lower(btrim(title)),(case when resource='quote' then version else 1 end));
alter table crm.records enable row level security;
alter table crm.records force row level security;
create policy record_select on crm.records for select to crm_runtime using (crm.allowed(tenant,resource,'read',team,assignee,shared)) ;
create policy record_insert on crm.records for insert to crm_runtime  with check (crm.allowed(tenant,resource,'create',team,assignee,shared));
create policy record_update on crm.records for update to crm_runtime using (crm.allowed(tenant,resource,'update',team,assignee,shared)) with check (crm.allowed(tenant,resource,'update',team,assignee,shared));
create policy record_delete on crm.records for delete to crm_runtime using (crm.allowed(tenant,resource,'delete',team,assignee,shared)) ;
grant select,insert,update(title,version),delete on crm.records to crm_runtime;
create table vault.cost_ledger(
 tenant uuid,record_id uuid,ciphertext bytea not null check(octet_length(ciphertext)>16),key_version text not null,
 primary key(tenant,record_id), foreign key(tenant,record_id) references crm.records
);
alter table vault.cost_ledger enable row level security;
alter table vault.cost_ledger force row level security;
create table vault.approvals(tenant uuid,actor uuid,expires timestamptz not null,primary key(tenant,actor),foreign key(tenant,actor) references crm.members);
create function vault.readable(t uuid,k uuid) returns boolean language sql stable security definer set search_path=pg_catalog as $$
 select exists(select from crm.identity() m join vault.approvals a using(tenant,actor)
 join crm.records r using(tenant) where m.tenant=t and r.id=k and a.expires>statement_timestamp()
 and (m.position='director' or (m.position='manager' and m.team=r.team)))
$$;
create policy cost_scope on vault.cost_ledger for select to cost_reader using(vault.readable(tenant,record_id));
grant select on vault.cost_ledger to cost_reader;
grant usage on schema crm to cost_reader;
create table crm.audit_heads(tenant uuid primary key,seq bigint not null,hash bytea not null);
create table crm.audit_log(tenant uuid,seq bigint,actor uuid not null,record_id uuid not null,event text not null,at_us bigint not null,prev_hash bytea not null,row_hash bytea not null,primary key(tenant,seq));
create function crm.immutable() returns trigger language plpgsql set search_path=pg_catalog as $$begin raise exception 'append only';end$$;
create trigger immutable before update or delete or truncate on crm.audit_log for each statement execute function crm.immutable();
create function crm.audit_change() returns trigger language plpgsql security definer set search_path=pg_catalog as $$
declare t uuid; k uuid; a uuid; n bigint; prev bytea; h bytea; stamp bigint; e text;
begin
 t:=coalesce(new.tenant,old.tenant); k:=coalesce(new.id,old.id);
 select actor into strict a from crm.identity() where tenant=t;
 insert into crm.audit_heads values(t,0,decode(repeat('00',32),'hex')) on conflict do nothing;
 select seq+1,hash into strict n,prev from crm.audit_heads where tenant=t for update;
 stamp:=(extract(epoch from clock_timestamp())*1000000)::bigint;
 e:=tg_table_name||'.'||tg_op;
 h:=sha256(prev||convert_to(concat_ws('|','v1',t,n,a,k,e,stamp),'UTF8'));
 insert into crm.audit_log values(t,n,a,k,e,stamp,prev,h);
 update crm.audit_heads set seq=n,hash=h where tenant=t;
 return null;
end$$;
create trigger log_records after insert or update or delete on crm.records for each row execute function crm.audit_change();
revoke all on all functions in schema crm,vault from public;
revoke all on crm.audit_log,crm.audit_heads from public,crm_runtime,crm_delivery;
grant execute on function crm.allowed(uuid,text,text,uuid,uuid,uuid) to crm_runtime;
grant execute on function crm.bind_session(uuid,uuid,text) to crm_runtime,cost_reader,crm_delivery;
grant execute on function crm.identity() to crm_runtime,crm_delivery;
grant execute on function vault.readable(uuid,uuid) to cost_reader;
commit;
