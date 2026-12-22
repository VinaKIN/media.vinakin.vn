begin;
create schema authn;
revoke all on schema authn from public,crm_runtime,crm_delivery;
create table authn.factor(actor uuid primary key,cipher bytea not null,key_version text not null,last_step bigint not null default -1,attempts int not null default 0,reset_at timestamptz not null default now());
create table authn.recovery(actor uuid,digest bytea,primary key(actor,digest));
create table authn.refreshes(digest bytea primary key,sid uuid not null references crm.sessions,used boolean not null default false);
-- One family per sid. A replay must commit revocation even when access is denied.
create function authn.rotate(old_digest bytea,new_digest bytea,proof text) returns boolean language plpgsql security definer set search_path=pg_catalog as $$
declare family uuid; consumed boolean;
begin
 select sid into family from authn.refreshes where digest=old_digest;
 perform 1 from crm.sessions s join crm.members m using(tenant,actor) where s.sid=family and not s.revoked and s.device=proof and s.expires>clock_timestamp() and m.enabled for update of s;
 if not found then return false; end if;
 select used into consumed from authn.refreshes where digest=old_digest for update;
 if consumed then update crm.sessions set revoked=true where sid=family;return false;end if;
 update authn.refreshes set used=true where digest=old_digest;
 insert into authn.refreshes(digest,sid) values(new_digest,family);
 return true;
end$$;
revoke all on function authn.rotate(bytea,bytea,text) from public;
commit;
