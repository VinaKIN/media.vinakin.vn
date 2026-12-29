import { test } from "node:test";
import assert from "node:assert/strict";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import {
  initial,
  clockStart as at,
  dispatch,
  command,
  view,
  type Seat,
} from "../scripts/marketing-v10/operations";
import { answer, emptyDesk, type Action } from "../scripts/marketing-v10/desk";
import { advance } from "../scripts/marketing-v10/suite";
import {
  packet,
  reconcile,
  total,
} from "../modules/marketing/logic/reconciliation";
import { entity } from "../lib/crm/sales-model";
import { outcomes } from "../lib/crm/marketing-outcomes";
import { areas } from "../scripts/marketing-v10/ui/kit";
import { guides, Workbench } from "../scripts/marketing-v10/ui/Workbench";
import { Diagnostics } from "../scripts/marketing-v10/ui/Diagnostics";
import {
  CampaignCare,
  Knowledge,
  Reconciliation,
} from "../scripts/marketing-v10/ui/WorkspaceTools";

function setup() {
  const db = initial(),
    m = db.marketing;
  const t = db.leads.find((t) => t.stage === 5)!;
  const cid = m.attribution[t.id];
  const exec = (action: Action, role: Seat = "Marketing", now = at) =>
    dispatch(db, role, command.parse({ op: "desk", action }), now);
  return { db, t, m, exec, cid };
}
test("28 mục có thao tác và liên kết hợp lệ, giao nhận, trả và đóng việc theo vai", () => {
  const { db, m, exec, t, cid } = setup();
  const pages = areas.flatMap(([, p]) => p);
  const ctx = {
    seat: "Marketing" as const,
    m,
    now: at,
    cid,
    canExport: false,
    clock: () => {},
    pick: () => {},
    setCid: () => {},
    go: () => {},
    act: async () => false,
    tickets: db.leads,
  };
  assert.equal(Object.keys(guides).length, 28);
  for (const page of pages) {
    const props = { page, ctx, d: emptyDesk(), exec: async () => false };
    for (const p of guides[page].slice(1))
      assert.ok(pages.some((x) => x === p));
    const html = renderToStaticMarkup(createElement(Workbench, props));
    assert.match(html, /Việc cần làm/);
    const body =
      page === "Workflow"
        ? CampaignCare
        : page === "Báo cáo" || page === "CRM Kinh doanh"
          ? Reconciliation
          : page === "Tri thức AI" || page === "Trung tâm Chatbot"
            ? Knowledge
            : Diagnostics;
    assert.ok(
      renderToStaticMarkup(createElement(body, props)).length > 40,
      page,
    );
  }
  const c: Action = {
    kind: "work",
    owner: "Giám đốc",
    page: "Email",
    title: "Soát nội dung",
    lead: t.id,
    due: at + 60000,
    campaign: cid,
  };
  assert.throws(() => exec(c, "Sale"));
  exec(c);
  assert.throws(() => exec(c));
  const w = m.desk!.work[0],
    id = w.id;
  assert.throws(() => exec({ kind: "move", id, action: "Nhận việc" }));
  exec({ kind: "move", id, action: "Nhận việc" }, "Giám đốc");
  exec(
    { kind: "move", id, action: "Trả lại", note: "Thiếu liên kết" },
    "Giám đốc",
  );
  exec({ kind: "move", id, action: "Nhận việc" });
  exec({ kind: "move", id, action: "Hoàn tất", note: "Đã sửa" });
  assert.equal(w.state, "Hoàn tất");
  assert.equal(view(db, "Sale", at).marketing, null);
});
test("Đa kênh kiểm tra lại ngay lúc chạy, không chạy trùng và dừng khi phản hồi", () => {
  const { db, m, cid, t, exec } = setup();
  t.intake!.phone = "0900000001";
  m.grants[t.contactId] = { Email: true, "Zalo ZNS": true };
  const plan: Action = {
    kind: "plan",
    campaign: cid,
    name: "Tư vấn",
    trigger: "Chọn hồ sơ",
    steps: [
      { channel: "Email", wait: 0, body: "A" },
      { channel: "Zalo ZNS", wait: 10, body: "B" },
    ],
  };
  exec(plan);
  const d = m.desk!,
    id = d.plans[0].id;
  const start: Action = { kind: "start", id, lead: t.id };
  exec(start);
  assert.equal(d.runs[0].index, 1);
  assert.throws(() => exec(start));
  exec({ kind: "toggle", id, mode: "Tạm dừng" });
  advance(db, at + 610000);
  assert.equal(d.runs[0].index, 1);
  m.grants[t.contactId]["Zalo ZNS"] = false;
  exec({ kind: "toggle", id, mode: "Tiếp tục" }, "Marketing", at + 620000);
  assert.match(d.runs[0].state, /Chặn/);
  exec({ kind: "toggle", id, mode: "Dừng" });
  exec(plan);
  assert.equal(d.plans[0].version, 2);
  exec({ ...start, id: d.plans[0].id });
  exec({ kind: "reply", lead: t.id, note: "Đã tư vấn" });
  advance(db, at + 660000);
  assert.equal(d.runs[0].state, "Đã phản hồi");
  assert.equal(d.runs[0].index, 1);
});
test("Kho trả lời đúng thương hiệu, duyệt riêng, hạn nửa mở, chặn nội bộ", () => {
  const { m, exec } = setup();
  const c: Action = {
    kind: "article",
    brand: "GERTIO",
    question: "Hệ cửa?",
    answer: "Mẫu A",
    public: true,
    source: "Bản 1",
    expires: at + 10,
  };
  exec(c);
  const d = m.desk!;
  const approve: Action = {
    kind: "review",
    id: d.library[0].id,
    action: "Duyệt",
  };
  assert.throws(() => exec(approve));
  assert.equal(answer(d, "GERTIO", c.question, at), undefined);
  exec(approve, "Giám đốc");
  assert.equal(answer(d, "GERTIO", c.question, at)?.answer, "Mẫu A");
  assert.equal(answer(d, "ROMADIO", c.question, at), undefined);
  assert.equal(answer(d, "GERTIO", c.question, at + 10), undefined);
  exec({ ...c, public: false });
  exec({ ...approve, id: d.library[0].id }, "Giám đốc");
  assert.equal(answer(d, "GERTIO", c.question, at), undefined);
});
test("KD → Marketing chỉ nhận số đã ghi, nguồn đầu, không đếm đôi, hủy và xung đột", () => {
  const { t, m, exec } = setup();
  const lead = entity.parse({
    kind: "lead",
    id: "TN-1",
    name: "Không được mang sang",
    date: "2026-12-10",
    source: "Website",
    deal: "CH-1",
  });
  const later = { ...lead, id: "TN-2", date: "2026-12-11", source: "Facebook" };
  const order = entity.parse({
    kind: "order",
    id: "DH-1",
    name: "Không được mang sang",
    date: "2026-12-12",
    deal: "CH-1",
    amount: 28512000,
    recorded: "2026-12-12",
    status: "Đã xác nhận",
  });
  const db = { [later.id]: later, [lead.id]: lead, [order.id]: order };
  const read = (role: string) =>
    outcomes(db, role, () => true, "2026-12-01", "2026-12-28", at);
  assert.throws(() => read("sale"));
  assert.equal(
    outcomes(db, "director", () => false, "", "9999", at).rows.length,
    0,
  );
  const batch = packet.parse(read("director"));
  assert.equal(batch.rows.length, 1);
  assert.equal(batch.rows[0].lead, "TN-1");
  assert.ok(!JSON.stringify(batch).includes("Không được mang sang"));
  assert.throws(() => exec({ kind: "import", packet: batch }));
  exec({ kind: "import", packet: batch }, "Giám đốc");
  exec({ kind: "match", lead: t.id, order: order.id }, "Giám đốc");
  let rows = reconcile(m.desk!.ledger, batch);
  assert.equal(rows.length, 1);
  assert.equal(rows[0].ticket, t.id);
  assert.equal(total(rows[0]), 28512000);
  const item = batch.rows[0];
  const adjust = {
    schema: batch.schema,
    exported: at + 1,
    rows: [
      {
        ...item,
        entries: [...item.entries, { date: "2027-01-02", amount: -512000 }],
      },
    ],
  };
  rows = reconcile(rows, adjust);
  assert.equal(total(rows[0], "", "2026-12-31"), 28512000);
  assert.equal(total(rows[0]), 28000000);
  assert.throws(() => reconcile(rows, batch));
  assert.throws(() =>
    reconcile(rows, { ...adjust, rows: [{ ...item, source: "Facebook" }] }),
  );
  assert.throws(() =>
    reconcile(rows, { ...adjust, rows: [{ ...item, cost: 999 }] }),
  );
  rows = reconcile(rows, {
    ...adjust,
    exported: at + 2,
    rows: [{ ...item, entries: [], state: "Đã hủy" }],
  });
  assert.equal(total(rows[0]), 0);
  assert.equal(rows[0].changes.length, 2);
});

test("Trực hội thoại cần xác nhận, người bàn giao chưa mất quyền trước khi nhận ca", () => {
  const { db, m } = setup();
  const t = m.threads[0];
  const run = (role: Seat, task: object) =>
    dispatch(
      db,
      role,
      command.parse({ op: "marketing", task: { id: t.id, ...task } }),
      at,
    );
  run("Marketing", { kind: "shift", action: "Nhận trực", note: "" });
  run("Marketing", {
    kind: "shift",
    action: "Chuyển ca",
    note: "Khách hẹn xem mẫu",
  });
  const reply = { kind: "message", body: "Đã ghi nhận", internal: false };
  assert.throws(() => run("Giám đốc", reply));
  run("Marketing", reply);
  run("Giám đốc", { kind: "shift", action: "Nhận ca", note: "" });
  assert.throws(() => run("Marketing", reply));
  run("Giám đốc", reply);
  assert.equal(t.owner, "Giám đốc");
});

test("Form đồng ý riêng, theo dõi đại lý và hai hành trình không gửi lặp", () => {
  const { db, cid, m, exec } = setup();
  exec({
    kind: "plan",
    trigger: "Nhận Form",
    campaign: cid,
    name: "Tư vấn",
    steps: [
      { channel: "Email", body: "Hẹn", wait: 0 },
      { channel: "Zalo ZNS", body: "Nhắc", wait: 20 },
    ],
  });
  const action = {
    kind: "capture",
    campaign: cid,
    medium: "Website",
    name: "Mẫu",
    email: "mautest@example.test",
    phone: "",
    region: "Hà Nội",
    ward: "Tây Hồ",
    brand: "GERTIO",
    interest: "Cửa nhôm kính",
    project: "Biệt thự",
    share: true,
    opt: true,
  };
  dispatch(
    db,
    "Marketing",
    command.parse({ op: "marketing", task: action }),
    at,
  );
  const t = db.leads[0];
  assert.ok(t.shareProof);
  assert.equal(m.desk!.runs[0].lead, t.id);
  assert.equal(m.desk!.runs[0].index, 1);
  assert.equal(m.jobs.filter((j) => j.lead === t.id).length, 0);
  assert.throws(() =>
    dispatch(
      db,
      "Marketing",
      command.parse({ op: "marketing", task: action }),
      at,
    ),
  );
  assert.equal(m.desk!.runs.length, 1);
});

test("Sửa bài đã lên lịch thu hồi lịch cũ và phải duyệt lại", () => {
  const { m, db, exec, cid } = setup();
  const run = (role: Seat, task: object) =>
    dispatch(db, role, command.parse({ op: "marketing", task }), at);
  run("Marketing", {
    kind: "post",
    campaign: cid,
    format: "Bài viết",
    channel: "Facebook",
    title: "Mẫu",
    body: "Bản một",
  });
  const post = m.posts[0];
  const publish = (role: Seat, action: string) =>
    run(role, {
      kind: "publish",
      id: post.id,
      action,
      minutes: 60,
      reason: "",
    });
  publish("Marketing", "Trình duyệt");
  publish("Giám đốc", "Duyệt");
  publish("Marketing", "Lên lịch");
  exec({ kind: "amend", id: post.id });
  advance(db, at + 7200000);
  assert.equal(post.status, "Bản nháp");
  assert.throws(() => publish("Marketing", "Đăng thử"));
  assert.equal(m.desk!.revisions[0].body, "Bản một");
});
