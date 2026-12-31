import { test } from "node:test";
import assert from "node:assert/strict";
import { clockStart as now, dispatch, empty, initial, view, type Review } from "../scripts/marketing-v10/operations";
import { advance, allowed, type Task } from "../scripts/marketing-v10/suite";
import { careGate, lifeSummary, type Capture } from "../scripts/marketing-v10/life";
import { readStudioOptOut, transition } from "../scripts/marketing-v10/browser";
import { receiptLabel } from "../scripts/marketing-v10/period";
import { totals } from "../scripts/marketing-v10/funnel";

const minute = 60_000;
const day = 1440 * minute;
const contact = {
  name: "Khách thử", phone: "", email: "kiemtra@example.test", brand: "GERTIO", interest: "Cửa nhôm kính",
};
type Form = Extract<Task, { kind: "capture" }>;
function form(s: Review, fields: Partial<Form> = {}, at = now, lookup?: Parameters<typeof dispatch>[4]) {
  const task: Form = {
    ...contact, kind: "capture", campaign: "C1", medium: "Website", region: "Đà Nẵng",
    ward: "", project: "Nhà A", opt: false, ...fields,
  };
  dispatch(s, "Marketing", { op: "marketing", task }, at, lookup);
  return s.leads[0];
}
function sale(s: Review, project: string, fields: Partial<Capture> = {}) {
  const cmd: Capture = {
    ...contact, op: "capture", segment: "Chủ nhà", source: "Showroom", note: "", expected: "",
    device: "mobile", channels: [], request: true, ads: false, proof: "",
    place: { ...empty, region: "Đà Nẵng", project }, ...fields,
  };
  dispatch(s, "Sale", cmd, now);
  return s.leads[0];
}
test("Q42 · Form giữ đúng người từ Kinh doanh, xung đột và người ngoài tuyến phải chờ", () => {
  for (const owner of [null, "Đức Huy", "Hoàng Anh", undefined]) {
    const s = initial();
    const t = form(s, {}, now, () => owner);
    if (owner === null || owner === "Đức Huy") {
      assert.equal(t.stage, 3);
      assert.match(t.basis, /đối chiếu/);
      assert.ok(!view(s, "Sale", now).data.some(x => x.id === t.id));
    } else assert.equal(t.owner, owner || "Minh Khang");
  }
});

test("Cùng công trình chỉ bổ sung trường thiếu sau khi xác minh, không giao lần hai", () => {
  const s = initial(), t = form(s), total = s.leads.length;
  form(s, {phone:"0900000702"});
  const hold = s.holds?.[0];
  assert.ok(hold);
  dispatch(s, "Marketing", { op:"reconcile", id:hold.id, match:t.id, note:"Đã kiểm tra" }, now + minute);
  assert.ok(hold.result);
  assert.equal(t.intake?.phone, "0900000702");
  assert.equal(t.assignedAt, now);
  assert.equal(s.leads.length, total);
});

test("Lần sau không sao chép căn cứ đăng ký Email của Form khác", () => {
  const s=initial(), a=form(s,{opt:true}), b=form(s,{project:"B"});
  assert.equal(b.intake?.proof, "");
  assert.ok(!allowed(s.marketing,b,"Email"));
  assert.ok(allowed(s.marketing,a,"Email"));
});

test("Bản lưu cũ có quyền từ Sale chỉ được dùng trên nhu cầu gốc", () => {
  const s = initial(), t = sale(s, "A", { channels:["Email"], proof:"Tại quầy" });
  assert.ok(t.life);
  delete t.life.channels;
  s.marketing.grants[t.contactId] = {Email:true};
  const room = {state:s};
  transition(room, "Marketing", now);
  transition(room, "Marketing", now);
  assert.equal(careGate(s,t,"Email",now),"");
  assert.ok(!allowed(s.marketing, form(s), "Email"));
});
test("Q42 · Chủ khách đã thay đổi giữa hai lần nộp Form phải đối chiếu trước giao", () => {
  const s = initial();
  form(s);
  assert.equal(form(s, { project: "Nhà B" }, now, () => "Hoàng Anh").stage, 3);
});
test("Q95 · Khách phản hồi thì dừng lượt chờ, không ảnh hưởng người khác", () => {
  const s = initial();
  const t = form(s, { opt: true });
  const other = form(s, { email: "khac@example.test", opt: true });
  dispatch(s, "Marketing", { op: "life", id: t.id, event: "Khách phản hồi" }, now);
  advance(s, now + 2 * minute);
  const job = s.marketing.jobs.find(j => j.lead === t.id);
  assert.equal(job?.status, "Đã chặn");
  assert.equal(job?.sent, undefined);
  assert.equal(s.marketing.jobs.find(j => j.lead === other.id)?.sent, now + 2 * minute);
  assert.ok(allowed(s.marketing, t, "Email"));
});
test("Q95 · Lần hai đồng ý qua Form giữ căn cứ mới và đúng nguồn, không ghi đè lần đầu", () => {
  const s = initial(), t = form(s);
  const b = form(s, { project: "Nhà B", medium: "Facebook", opt: true });
  assert.equal(b.contactId, t.contactId);
  assert.ok(b.intake?.proof);
  assert.ok(allowed(s.marketing, b, "Email"));
  assert.equal(b.intake?.source, "Facebook");
  assert.equal(b.firstSource, "Website");
  assert.equal(t.intake?.source, "Website");
  assert.equal(t.intake?.consent, false);
  dispatch(s, "Marketing", { op: "marketing", task: { kind: "consent", id: b.id, grant:false, channel:"Email", proof:"Hủy" } }, now);
  assert.ok(!allowed(s.marketing, form(s, { project:"Nhà C", opt:true }), "Email"));
});
test("Q95 · Sale ghi bằng chứng cho nhu cầu mới và chỉ chăm sóc khi được yêu cầu", () => {
  const s = initial();
  const t = sale(s, "A");
  const b = sale(s, "B", { channels: ["Email"], proof: "Xác nhận khi tư vấn" });
  assert.equal(t.contactId, b.contactId);
  assert.equal(careGate(s, b, "Email", now), "");
  assert.match(careGate(s, t, "Email", now), /Thiếu đồng ý/);
});
test("Form bổ sung điện thoại tạo một phiếu, không tự sửa hồ sơ hoặc giao trùng", () => {
  const s = initial(), t = form(s);
  const n = s.leads.length;
  for (let i=0;i<2;i++) form(s, { phone:"0900000702", project:"Nhà B" });
  assert.equal(s.leads.length, n);
  assert.equal(t.intake?.phone, "");
  assert.equal(s.holds?.length, 1);
  assert.equal(view(s, "Sale", now).holds.length, 0);
  const id = s.holds![0].id;
  const cmd = { op:"reconcile", id, match:t.id, note:"Đã kiểm tra" } as const;
  assert.throws(() => dispatch(s, "Sale", cmd, now), /FORBIDDEN/);
  dispatch(s, "Marketing", cmd, now);
  assert.equal(s.leads[0].contactId, t.contactId);
  assert.equal(s.leads[0].place.project, "Nhà B");
  assert.equal(s.leads[0].intake?.phone, "0900000702");
  assert.throws(() => dispatch(s, "Marketing", cmd, now), /STALE/);
});
test("Báo cáo kết thúc 28/12 loại nhu cầu từ ngày 29 và ngày 1 tháng sau", () => {
  const s = initial();
  for (const days of [1,4]) form(s,{project:"Nhà " + days},now+days*day);
  assert.equal(totals(s.leads, s.marketing).data.length,104);
  assert.equal(receiptLabel(s.leads[0]), "01/01/2027");
});
test("Kỳ 01–28/12 chỉ cộng bài được đăng trong kỳ, theo giờ Việt Nam", () => {
  const s = initial(), p = s.marketing.posts[0];
  const posts = ["2026-12-28T23:59:59","2026-12-29T00:00:00","2027-01-01T00:00:00"].map(d => ({
    ...p, due:Date.parse(d+"+07:00"), reach:101, clicks:3,
  }));
  const x=totals(s.leads, {...s.marketing, posts});
  assert.equal(x.reach,101);
  assert.equal(x.clicks,3);
});

test("Ngoài vùng · tính hạn phản hồi của Sale từ lúc QLKD thực sự giao", () => {
  const s = initial();
  const t = sale(s, "A", {place: { ...empty, region: "Hà Nội", project: "Dự án 1" }});
  assert.equal(t.stage, 3);
  dispatch(s, "QLKD 2", { op: "resolveArea", id: t.id }, now + 45 * minute);
  assert.equal(t.life?.at, now);
  assert.equal(t.assignedAt, now + 45 * minute);
  assert.equal(t.due, now + 75 * minute);
});
test("Hai công trình không tự chứng minh Sale đã liên hệ", () => {
  const s = initial(), a = form(s), b = form(s, {project: "Nhà B"});
  const l = lifeSummary(s.leads, s.marketing.sales);
  assert.equal(l.get(a.id)?.history, "Mới hoàn toàn");
  assert.equal(l.get(b.id)?.history, "Mới hoàn toàn");
  assert.equal(l.get(b.id)?.another, true);
});
test("Q95 · Căn cứ riêng của Sale không cho phép gửi từ Form khác", () => {
  const s = initial();
  sale(s, "Sale", {channels: ["Email"], proof: "Trao đổi tại showroom", request: false});
  assert.ok(!allowed(s.marketing, form(s), "Email"));
});

test("Bản B · đọc lệnh hủy cũ một lần trước khi Workflow tới hạn", () => {
  const s = initial(), t = form(s, {opt:true}), room = {state:s};
  const raw = JSON.stringify({unsub:[t.contactId, "LH-999999"]});
  assert.equal(readStudioOptOut(room, raw), true);
  assert.equal(readStudioOptOut(room, raw), false);
  advance(s, now + 2 * minute);
  assert.equal(s.marketing.jobs[0].status, "Đã chặn");
  assert.equal(s.marketing.grants["LH-999999"], undefined);
  assert.ok(!allowed(s.marketing, t, "Email"));
});
