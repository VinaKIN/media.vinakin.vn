begin;
-- The profile and UUID already used by web intake and visits remain the system of record.
alter table crm.customer_profiles
 add column tax_id text check(tax_id ~ '^[0-9]{10}([0-9]{3})?$'),
 add column segment text check(length(segment)<=100),
 add column address text check(length(address)<=400),
 add column contact_name text check(length(contact_name)<=160),
 add column interest text check(length(interest)<=200),
 add column note text check(length(note)<=500);
create index customer_tax_id on crm.customer_profiles(tenant,tax_id) where tax_id is not null;

create function crm.erase_customer_extra() returns trigger language plpgsql set search_path=pg_catalog as $$
begin
 if new.erased_at is not null then
  new.tax_id=null; new.segment=null; new.address=null; new.contact_name=null; new.interest=null; new.note=null;
 end if;
 return new;
end$$;
revoke all on function crm.erase_customer_extra() from public;
create trigger erase_customer_extra before update on crm.customer_profiles
 for each row execute function crm.erase_customer_extra();

grant usage,create on schema crm to crm_data;
grant insert(tax_id,segment,address,contact_name,interest,note) on crm.customer_profiles to crm_data;
grant execute on function crm.web_holders() to crm_data;
-- Compare within the tenant, including profiles outside the sales rep's read scope.
-- Only return the submitted line number and the matched field, never the stored value.
create function crm.customer_excel_hits(batch jsonb) returns table(line int,field text)
language sql stable security definer set search_path=pg_catalog as $$
 with profiles as materialized (
  select p.legacy_code,p.phone,p.email,p.tax_id,p.name,p.erased_at from crm.customer_profiles p
  join crm.identity() m on p.tenant=m.tenant
  where m.position in ('manager','sale') and crm.has_op('customer','create')
 ), keys as (
  select distinct k.f,k.v from profiles p cross join lateral (values
   ('id',lower(regexp_replace(p.legacy_code,'[[:space:]]','','g'))),
   ('phone',p.phone),('email',lower(btrim(p.email))),('taxId',p.tax_id),
   ('name',case when p.erased_at is null then regexp_replace(lower(translate(
      normalize(p.name,NFD),'Đđ','dd')),'[^a-z0-9]','','g') end)
  ) k(f,v) where k.v<>''
 )
 select distinct x.line,e.key from jsonb_to_recordset(batch) x(line int,keys jsonb)
 cross join lateral jsonb_each_text(x.keys) e join keys k on k.f=e.key and k.v=e.value
 order by 1,2
$$;
-- Only the application supplies checked rows. Validate the active role and each assignee again
-- at write time. The original workbook, rejected rows and consent are never stored.
create function crm.create_customer_batch(batch jsonb,digest bytea,total int,matched_count int,request_id uuid)
returns uuid language plpgsql security definer set search_path=pg_catalog as $$
declare m crm.members; x record; k uuid; receipt uuid; n int=jsonb_array_length(batch);
begin
 select * into strict m from crm.identity();
 if m.position not in ('manager','sale') or not crm.has_op('customer','create')
    or m.team is null or n not between 1 and 5000 or total>5000 then
  raise exception 'denied' using errcode='42501';
 end if;
 perform pg_advisory_xact_lock(hashtextextended(m.tenant::text,11));
 if exists(select from crm.customer_excel_hits(batch)) then raise exception 'changed' using errcode='40001'; end if;
 insert into crm.customer_imports(tenant,id,file_hash,confirm,read,created,matched,rejected,actor)
 values(m.tenant,request_id,digest,left(encode(digest,'hex'),12),total,n,matched_count,total-n-matched_count,m.actor)
 returning id into receipt;
 for x in select * from jsonb_to_recordset(batch) as r(
  id text,name text,phone text,tel text,email text,city text,source text,"taxId" text,
  "group" text,address text,contact text,interest text,note text,owner uuid)
 loop
  if x.owner is null or (x.owner<>m.actor and (m.position<>'manager' or not exists(
   select from crm.web_holders() h where h.actor=x.owner and h.team=m.team))) then
    raise exception 'invalid holder' using errcode='42501';
  end if;
  insert into crm.records(tenant,resource,title,team,assignee)
  values(m.tenant,'customer',x.name,m.team,x.owner) returning id into k;
  insert into crm.customer_profiles(tenant,id,name,legacy_code,phone_raw,phone,email,province,origin,
       tax_id,segment,address,contact_name,interest,note)
  values(m.tenant,k,x.name,x.id,nullif(x.phone,''),nullif(x.tel,''),nullif(x.email,''),
   nullif(x.city,''),nullif(x.source,''),nullif(x."taxId",''),nullif(x."group",''),
   nullif(x.address,''),nullif(x.contact,''),nullif(x.interest,''),nullif(x.note,''));
 end loop;
 return receipt;
end$$;
alter function crm.customer_excel_hits(jsonb) owner to crm_data;
alter function crm.create_customer_batch(jsonb,bytea,int,int,uuid) owner to crm_data;
revoke all on function crm.customer_excel_hits(jsonb),crm.create_customer_batch(jsonb,bytea,int,int,uuid) from public;
grant execute on function crm.customer_excel_hits(jsonb),crm.create_customer_batch(jsonb,bytea,int,int,uuid) to crm_runtime;
-- Match only the caller's own request and digest. A retry returns the same receipt.
create function crm.customer_excel_receipt(k uuid,digest bytea) returns int
language sql stable security definer set search_path=pg_catalog as $$
 select case when i.actor=m.actor and i.file_hash=digest then i.created else -1 end
 from crm.identity() m join crm.customer_imports i using(tenant)
 where m.position in ('sale','manager') and i.id=k
 and crm.has_op('customer','create') and crm.has_op('customer','read')
$$;
alter function crm.customer_excel_receipt(uuid,bytea) owner to crm_data;
revoke all on function crm.customer_excel_receipt(uuid,bytea) from public;
grant execute on function crm.customer_excel_receipt(uuid,bytea) to crm_runtime;
-- Check the session and read grant once per directory request. Match the customer
-- branch of crm.allowed (016) and scoped (010), with tenant policies still forced.
grant select(team,assignee) on crm.records to crm_data;
create function crm.customer_directory() returns table(
 id uuid,name text,code text,phone text,city text,segment text,contact text,interest text)
language sql stable security definer set search_path=pg_catalog as $$
 with viewer as materialized (
  select m.tenant,m.actor,m.team,m.position from crm.identity() m
  where m.position in ('director','accountant','manager','sale') and crm.has_op('customer','read')
 )
 select p.id,p.name,p.legacy_code,p.phone_raw,p.province,p.segment,p.contact_name,p.interest
 from viewer m join crm.records r on r.tenant=m.tenant and r.resource='customer'
 join crm.customer_profiles p on p.tenant=r.tenant and p.id=r.id
 where p.erased_at is null and (m.position in ('director','accountant')
  or (m.position='manager' and m.team=r.team) or (m.position='sale' and m.actor=r.assignee))
 order by p.name,p.id
$$;
alter function crm.customer_directory() owner to crm_data;
revoke all on function crm.customer_directory() from public;
grant execute on function crm.customer_directory() to crm_runtime;
revoke create on schema crm from crm_data;
commit;
