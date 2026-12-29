-- Áp dụng sau các migration tài khoản. Mặc định tắt cho tới khi vận hành bật riêng.
begin;
create table authn.first_policy(enabled boolean primary key check(enabled));
create table authn.first_access(
 tenant uuid not null, actor uuid not null, primary key(tenant,actor),
 foreign key(tenant,actor) references sys.people(tenant,actor),
 state text not null default 'queued' check(state in ('queued','sending','sent','failed')),
 lease uuid, changed timestamptz not null default clock_timestamp(),
 browser bytea unique check(octet_length(browser)=32), subject text, landing text, until_at timestamptz,
 proof bytea check(octet_length(proof)=32), issued timestamptz, delivered boolean default false,
 attempts int not null default 0, blocked_until timestamptz
);
revoke all on authn.first_access,authn.first_policy from public,crm_login,crm_runtime;
grant select on authn.first_policy to crm_identity;
grant select,insert,update,delete on authn.first_access to crm_identity;
alter table authn.first_access enable row level security;
alter table authn.first_access force row level security;
create policy access_owner on authn.first_access to crm_identity using(true) with check(true);
grant create on schema authn to crm_identity;

-- Không tạo thư từ phiếu chờ. Hồ sơ thật chỉ xuất hiện sau bước duyệt cuối.
create function authn.first_change() returns trigger language plpgsql security definer set search_path=pg_catalog as $$
declare pending boolean;
begin
 if tg_op='UPDATE' then
  if new.google_sub is not null and old.google_sub is null and
     exists(select from authn.first_access f where f.tenant=new.tenant and f.actor=new.actor)
    then raise exception 'First access required'; end if;
  if (old.email,old.status,old.google_sub,old.leaves_at) is not distinct from
     (new.email,new.status,new.google_sub,new.leaves_at) then return new;end if;
 end if;
 delete from authn.first_access f where f.tenant=new.tenant and f.actor=new.actor;
 pending:=found;
 if new.google_sub is null and new.status<>'left' and
   (pending or exists(select from authn.first_policy where enabled)) then
   insert into authn.first_access(tenant,actor) values(new.tenant,new.actor);
 end if;
 return new;
end$$;
create trigger first_change after insert or update of email,status,leaves_at,google_sub on sys.people
 for each row execute function authn.first_change();

create function authn.first_status() returns table(id uuid,invitation text)
language sql stable security definer set search_path=pg_catalog as $$
 select f.actor,f.state from authn.first_access f join authn.current_session() c on c.tenant=f.tenant
 where c.selected_role='admin' and c.sid is not null
$$;

create function authn.first_requeue(target uuid,expected int) returns text
language plpgsql security definer set search_path=pg_catalog as $$
declare c crm.sessions; st text:=sys.admin_state();
begin
 if st is distinct from 'ok' then return coalesce(st,'FORBIDDEN');end if;
 c:=authn.current_session();
 if target=c.actor then return 'SELF';end if;
 perform 1 from sys.people p where p.actor=target and p.tenant=c.tenant and p.version=expected and p.status='active'
  and p.google_sub is null and (p.leaves_at is null or p.leaves_at>clock_timestamp()) for update;
 if not found then return 'CONFLICT';end if;
 update authn.first_access set state='queued',changed=clock_timestamp(),lease=null
 where tenant=c.tenant and actor=target and state in ('sent','failed') and changed<=clock_timestamp()-interval '30 seconds';
 if not found then return 'RATE_LIMITED';end if;
 insert into authn.login_events(tenant,actor,by_actor,event,outcome) values(c.tenant,target,c.actor,'first_invite','queued');
 return 'ok';
end$$;

-- Chỉ lấy email đang có hiệu lực khi chuẩn bị gửi thư. Không lưu mã rõ.
create function authn.first_claim() returns table(ticket uuid,mail text) language plpgsql security definer set search_path=pg_catalog as $$
declare x record; k uuid:=gen_random_uuid();
begin
 select p.tenant,p.actor,p.email into x from authn.first_access f join sys.people p using(tenant,actor)
 where (f.state='queued' or (f.state='sending' and f.changed<clock_timestamp()-interval '2 minutes'))
 and p.google_sub is null and p.status='active' and (p.leaves_at is null or p.leaves_at>clock_timestamp())
 and exists(select from crm.members m where m.tenant=p.tenant and m.actor=p.actor and m.enabled)
 order by f.changed limit 1 for update of p,f skip locked;
 if not found then return;end if;
 update authn.first_access set state='sending',lease=k,changed=clock_timestamp() where tenant=x.tenant and actor=x.actor;
 return query select k,x.email;
end$$;
create function authn.first_receipt(ticket uuid,ok boolean) returns void language sql security definer set search_path=pg_catalog as $$
 with changed as (
  update authn.first_access set state=case when ok then 'sent' else 'failed' end,changed=clock_timestamp(),lease=null
  where lease=ticket and state='sending' returning tenant,actor,state
 ) insert into authn.login_events(tenant,actor,event,outcome) select tenant,actor,'first_invite',state from changed
$$;

-- Sau Google, giữ yêu cầu riêng trong 10 phút, chưa tạo phiên CRM.
create function authn.first_begin(g text,mail text,b bytea,back_to text) returns text
language plpgsql security definer set search_path=pg_catalog as $$
declare p sys.people;
begin
 if exists(select from sys.people where google_sub=g) then return 'regular';end if;
 select * into p from sys.people where email=lower(btrim(mail)) and status<>'left' for update;
 if not found or p.google_sub is not null or not exists(select from authn.first_access where tenant=p.tenant and actor=p.actor)
 then return 'regular';end if;
 if p.status<>'active' or p.leaves_at<=clock_timestamp()
 or not exists(select from crm.members where tenant=p.tenant and actor=p.actor and enabled)
 then return 'denied';end if;
 update authn.first_access set browser=b,subject=g,landing=back_to,until_at=clock_timestamp()+interval '10 minutes',
  proof=null,delivered=false where tenant=p.tenant and actor=p.actor;
 return 'pending';
end$$;

create function authn.first_code(b bytea,h bytea) returns table(mail text,wait_seconds int)
language plpgsql security definer set search_path=pg_catalog as $$
declare x record; delay int;
begin
 select f.*,p.email into x from authn.first_access f join sys.people p using(tenant,actor)
 where f.browser=b and f.until_at>clock_timestamp() and p.status='active' and p.google_sub is null
 and (p.leaves_at is null or p.leaves_at>clock_timestamp()) for update of p,f;
 if not found then return;end if;
 delay:=greatest(0,ceil(extract(epoch from(greatest(x.issued+interval '30 seconds',x.blocked_until)-clock_timestamp())))::int);
 if delay>0 then return query select null::text,delay;return;end if;
 if x.proof=h then return query select null::text,-1;return;end if;
 update authn.first_access set issued=clock_timestamp(),proof=h,delivered=false where browser=b;
 return query select x.email,0;
end$$;
create function authn.first_delivered(b bytea,h bytea,ok boolean) returns boolean language plpgsql security definer set search_path=pg_catalog as $$
begin
 update authn.first_access set delivered=ok,proof=case when ok then proof else null end where browser=b and proof=h;
 if not found then return false;end if;
 insert into authn.login_events(tenant,actor,event,outcome)
 select tenant,actor,'first_code',case when ok then 'sent' else 'failed' end from authn.first_access where browser=b;
 return true;
end$$;

create function authn.first_verify(b bytea,h bytea,k bytea,device_name text) returns text
language plpgsql security definer set search_path=pg_catalog as $$
declare x record;
begin
 select f.*,p.email into x from authn.first_access f join sys.people p using(tenant,actor)
 where f.browser=b and f.until_at>clock_timestamp() and p.status='active' and p.google_sub is null
 and (p.leaves_at is null or p.leaves_at>clock_timestamp()) for update of p,f;
 if not found then return 'expired';end if;
 if x.blocked_until>clock_timestamp() then return 'blocked';end if;
 if not x.delivered or x.proof is null or x.issued+interval '5 minutes'<=clock_timestamp() then return 'expired';end if;
 if h is distinct from x.proof then
  update authn.first_access set attempts=(attempts+1)%5,
   blocked_until=case when attempts>=4 then clock_timestamp()+interval '5 minutes' else blocked_until end,
   proof=case when attempts>=4 then null else proof end where browser=b;
  insert into authn.login_events(tenant,actor,event,outcome) values(x.tenant,x.actor,'first_code','wrong');
  return case when x.attempts>=4 then 'blocked' else 'wrong' end;
 end if;
 if exists(select from sys.people where google_sub=x.subject) then return 'expired';end if;
 -- Xóa và tạo phiên trong cùng một giao dịch. Mọi lỗi đều khôi phục yêu cầu ban đầu.
 delete from authn.first_access where browser=b;
 if not authn.login_finish(x.subject,x.email,k,device_name) then raise exception 'First sign-in rejected';end if;
 insert into authn.login_events(tenant,actor,event,outcome) values(x.tenant,x.actor,'first_code','verified');
 return x.landing;
end$$;
do $$
declare f regprocedure;
begin
 foreach f in array array['authn.first_change()','authn.first_status()','authn.first_requeue(uuid,integer)',
  'authn.first_claim()','authn.first_receipt(uuid,boolean)','authn.first_begin(text,text,bytea,text)',
  'authn.first_code(bytea,bytea)','authn.first_delivered(bytea,bytea,boolean)','authn.first_verify(bytea,bytea,bytea,text)']::regprocedure[] loop
  execute format('alter function %s owner to crm_identity',f);
  execute format('revoke all on function %s from public',f);
  if f<>'authn.first_change()'::regprocedure then execute format('grant execute on function %s to crm_login',f);end if;
 end loop;
end$$;
revoke create on schema authn from crm_identity;
commit;
