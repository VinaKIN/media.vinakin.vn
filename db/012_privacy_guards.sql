begin;
-- Keeps details from outliving an erasure: a form with an open request could still become a customer, a new form
-- could join an erased customer, and a dealer's form could be erased while the customer made from it stayed.
-- Every write through /api/web and web_accept first takes advisory lock 10 of the tenant, so these checks see settled data.
grant usage,create on schema crm to crm_data;

-- The customer a form or a dealer request has become, whichever of the two was handled.
create function crm.person_customer(what text,k uuid) returns uuid language sql stable security definer set search_path=pg_catalog as $$
 select coalesce(
  (select l.customer from crm.web_leads l where l.tenant=m.tenant and l.customer is not null
   and l.id=case when what='lead' then k else (select q.lead from crm.dealer_requests q where q.tenant=m.tenant and q.id=k) end),
  (select d.customer from crm.dealer_requests q join crm.dealers d on d.tenant=q.tenant and d.id=q.dealer
   where q.tenant=m.tenant and q.status='accepted' and k=case when what='lead' then q.lead else q.id end limit 1))
 from crm.identity() m where what in ('lead','request') and crm.privacy_sees(what,k)
$$;
-- Why nothing new may be attached to this person: erased already, or an erasure is waiting for a decision.
create function crm.person_state(t uuid,what text,k uuid) returns text language plpgsql set search_path=pg_catalog as $$
begin
 if what='customer' then
  if exists(select from crm.customer_profiles where tenant=t and id=k and erased_at is not null) then return 'erased';end if;
 elsif exists(select from crm.erasures e where e.tenant=t and e.status='open' and (
  (e.kind=what and e.subject=k)
  or (what='lead' and e.kind='request' and e.subject in (select id from crm.dealer_requests where tenant=t and lead=k))
  or (what='request' and e.kind='lead' and e.subject=(select lead from crm.dealer_requests where tenant=t and id=k)))) then return 'erasing';
 end if;
 return null;
end$$;
create function crm.person_hold(what text,k uuid) returns text language plpgsql security definer set search_path=pg_catalog as $$
declare t uuid;
begin
 select tenant into t from crm.identity();
 if t is null or not crm.privacy_sees(what,k) then return null;end if;
 return crm.person_state(t,what,k);
end$$;
create function crm.person_guard() returns trigger language plpgsql security definer set search_path=pg_catalog as $$
declare held text;
begin
 if tg_table_name='dealers' then held:=crm.person_state(new.tenant,'customer',new.customer);
 elsif tg_table_name='web_leads' then
  held:=coalesce(crm.person_state(new.tenant,'lead',new.id),crm.person_state(new.tenant,'customer',new.customer));
 else held:=crm.person_state(new.tenant,'request',new.id);
 end if;
 if held is not null then raise exception '%',held using errcode='40001';end if;
 return new;
end$$;
create trigger person_guard before update on crm.web_leads for each row when(new.status='converted' and old.status<>'converted') execute function crm.person_guard();
create trigger person_guard before update on crm.dealer_requests for each row when(new.status='accepted' and old.status<>'accepted') execute function crm.person_guard();
create trigger person_guard before insert on crm.dealers for each row execute function crm.person_guard();

-- Same as in 011, plus: a form or dealer request that became a customer is handled through that customer.
create or replace function crm.privacy_request(what text,k uuid,why text) returns uuid language plpgsql security definer set search_path=pg_catalog as $$
declare m crm.members; days int; made uuid;
begin
 select * into m from crm.identity();
 if m.tenant is null or not crm.web_right('privacy','update') then raise exception 'denied' using errcode='42501';end if;
 if what not in ('lead','request','customer') then raise exception 'unknown kind' using errcode='22023';end if;
 if coalesce(length(btrim(why)),0)=0 then raise exception 'reason' using errcode='22023';end if;
 if not crm.privacy_sees(what,k) then raise exception 'not found' using errcode='P0002';end if;
 -- Once there is a customer, the request is about the customer and everything linked to it.
 if exists(select from crm.web_leads where tenant=m.tenant and id=k and what='lead' and (status='converted' or erased_at is not null))
 or crm.person_customer(what,k) is not null
 or exists(select from crm.dealer_requests where tenant=m.tenant and id=k and what='request' and (status='accepted' or erased_at is not null))
 or exists(select from crm.customer_profiles where tenant=m.tenant and id=k and what='customer' and erased_at is not null)
 or (what='customer' and not exists(select from crm.customer_profiles where tenant=m.tenant and id=k and erased_at is null)) then raise exception 'closed' using errcode='40001';end if;
 select erase_days into days from crm.web_retention where tenant=m.tenant;
 insert into crm.erasures(tenant,kind,subject,origin,reason,requested_by,due_at)
 values(m.tenant,what,k,'person',why,m.actor,clock_timestamp()+make_interval(days=>coalesce(days,20))) returning id into made;
 return made;
end$$;
create or replace function crm.privacy_decide(k uuid,seen int,approved boolean,checked boolean,said text) returns void language plpgsql security definer set search_path=pg_catalog as $$
declare m crm.members; e crm.erasures;
begin
 select * into m from crm.identity();
 if m.tenant is null or not crm.web_right('privacy','approve') then raise exception 'denied' using errcode='42501';end if;
 select * into e from crm.erasures where tenant=m.tenant and id=k for update;
 if e.id is null or not crm.privacy_sees(e.kind,e.subject) then raise exception 'not found' using errcode='P0002';end if;
 if e.status<>'open' or e.version<>seen then raise exception 'stale' using errcode='40001';end if;
 if approved then
  -- Orders and debts are not linked to customers here, so a person has to state they were looked at.
  if e.kind='customer' and checked is not true then raise exception 'documents' using errcode='22023';end if;
  if crm.person_customer(e.kind,e.subject) is not null then raise exception 'converted' using errcode='40001';end if;
  perform crm.erase_subject(m.tenant,e.kind,e.subject);
 end if;
 update crm.erasures set status=case when approved then 'done' else 'refused' end,reason=case when not approved then reason end,answer=case when not approved then said end,
  decided_by=m.actor,decided_at=clock_timestamp(),version=version+1 where tenant=m.tenant and id=k;
end$$;

do $$ declare f regprocedure; begin
 foreach f in array array['crm.person_customer(text,uuid)','crm.person_state(uuid,text,uuid)','crm.person_hold(text,uuid)','crm.person_guard()']::regprocedure[] loop
  execute format('revoke all on function %s from public',f);
  execute format('alter function %s owner to crm_data',f);
 end loop;
end$$;
grant execute on function crm.person_customer(text,uuid),crm.person_hold(text,uuid) to crm_runtime;
revoke create on schema crm from crm_data;

do $$ begin
 if exists(select from pg_proc p where p.pronamespace='crm'::regnamespace and (p.proname like 'person\_%' or p.proname like 'privacy\_%' or p.proname='erase_subject')
  and pg_get_userbyid(p.proowner)<>'crm_data')
 or exists(select from pg_proc p where p.pronamespace='crm'::regnamespace and p.proname<>'web_accept' and has_function_privilege('crm_intake',p.oid,'execute'))
 or has_function_privilege('crm_runtime','crm.erase_subject(uuid,text,uuid)','execute')
 or has_function_privilege('crm_runtime','crm.person_state(uuid,text,uuid)','execute')
 then raise exception 'Unsafe person functions';end if;
end$$;
commit;
