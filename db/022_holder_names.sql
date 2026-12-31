begin;
-- Nhân viên thêm ở mục Người dùng chưa có nhãn nhập khách. Lấy họ tên trong hồ sơ để giao khách đúng người.
-- Phạm vi xem giữ nguyên như 010: Giám đốc thấy tất cả, QLKD thấy đội mình, Sale chỉ thấy chính mình.
create or replace function crm.web_holders() returns table(actor uuid,team uuid,label text) language sql stable security definer set search_path=pg_catalog as $$
 select c.actor,c.team,coalesce(s.label,btrim(p.full_name)) as label from crm.identity() m join crm.role_contexts c on c.tenant=m.tenant and c.position='sale' and c.active and c.team is not null
 join crm.members u on u.tenant=c.tenant and u.actor=c.actor and u.enabled left join crm.web_staff s on s.tenant=c.tenant and s.actor=c.actor
 left join sys.people p on p.tenant=c.tenant and p.actor=c.actor
 where case m.position when 'director' then true when 'manager' then c.team=m.team when 'sale' then c.actor=m.actor else false end
 order by 3,c.actor
$$;
commit;
