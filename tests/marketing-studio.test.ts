import { test } from "node:test";
import assert from "node:assert/strict";
import {
  prepare,
  tick,
  queueSchema,
  experiment,
} from "../modules/marketing/studio/queue";
import {
  plan,
  attempt,
  variant,
  type Receipt,
} from "../modules/marketing/studio/mail";
import {
  transition,
  initial,
  can,
  assignTime,
} from "../modules/marketing/studio/domain";
import {
  checkGraph,
  simulate,
  sampleGraph,
  removeNode,
} from "../modules/marketing/studio/flow";
import {
  templates,
  createDoc,
  renderDoc,
} from "../modules/marketing/studio/templates";

test("Khung giờ Việt Nam, chia hạn mức và dời đúng số người", () => {
  const p = plan(4200, 1200, 20, 8, 21);
  assert.equal(p.raw, "23:30");
  assert.equal(p.defer, 3000);
  assert.equal(p.done, "10:30");
  assert.equal(plan(980, 1200, 20, 8, 21).raw, "20:49");
  assert.equal(plan(4200, 3000, 20, 8, 22).raw, "21:24");
  assert.throws(() => plan(10, 1200, 22, 8, 21), /08:00/);
  assert.equal(plan(4200, 3000, 20, 8, 21, 1800).defer, 3000);
  assert.equal(plan(1, 1, 20, 8, 21).defer, 0);
  assert.throws(() => plan(1, 0, 20, 8, 21));
});
test("Khởi động lại, gửi trùng, hủy nhận, giờ đóng và 24 giờ trượt", () => {
  const now = Date.parse("2026-12-30T20:00:00+07:00");
  const task = {
    campaign: "c",
    contact: "a",
    step: "1",
    consent: true,
    blocked: false,
    stop: false,
    start: 8,
    end: 21,
    cap: 2,
  };
  const rows: Receipt[] = [];
  assert.equal(attempt(task, rows, now), "accepted");
  assert.equal(attempt(task, structuredClone(rows), now), "duplicate");
  assert.equal(
    attempt({ ...task, step: "2", consent: false }, rows, now),
    "blocked",
  );
  assert.equal(attempt({ ...task, step: "2" }, rows, now + 3600000), "wait");
  assert.equal(
    attempt({ ...task, step: "2", stop: true }, rows, now),
    "blocked",
  );
  assert.equal(attempt({ ...task, step: "2" }, rows, now + 10000), "accepted");
  assert.equal(
    attempt({ ...task, campaign: "d" }, rows, now + 12 * 3600000),
    "wait",
  );
  assert.equal(
    attempt({ ...task, campaign: "d" }, rows, now + 86400000),
    "accepted",
  );
  assert.equal(variant("c", "a"), variant("c", "a"));
});
test("Không tự duyệt, không bỏ bước, không giả xác nhận từ kênh", () => {
  const s = initial(),
    a = s.posts.find((x) => x.stage === 3)!;
  assert.throws(() => transition(s, a.id, 4, a.author, true));
  assert.throws(() => transition(s, a.id, 4, "Lan", false));
  transition(s, a.id, 4, "Lan", true);
  assert.throws(() => transition(s, a.id, 5, "Lan", true));
  assert.throws(() => transition(s, a.id, 0, "Lan", true));
  assert.equal(can(s, "Khách", "approve"), false);
  assert.throws(() => assignTime(s, a.id, 1, 23));
});
test("Workflow có đủ ba nhánh, nối lại, phát hiện chu trình và khối giờ thiếu", () => {
  const g = sampleGraph();
  assert.deepEqual(checkGraph(g), []);
  assert.ok(simulate(g, "click").some((n) => n.kind === "Giao việc"));
  assert.ok(simulate(g, "open").some((n) => n.kind === "Zalo ZNS"));
  assert.ok(simulate(g, "none").some((n) => n.value.includes("09:00")));
  assert.ok(checkGraph(removeNode(g, g[1].id)).length);
  g[0].next = [g[0].id];
  assert.ok(checkGraph(g).length);
});
test("24 mẫu có thể sửa và xuất an toàn", () => {
  assert.equal(templates.length, 24);
  for (const t of templates) {
    const d = createDoc(t, "GERTIO");
    d.blocks[0].text = "<script> {ten}";
    const out = renderDoc(d);
    assert.ok(out.text.includes("Quý khách"));
    assert.ok(!out.html.includes("<script>"));
    if (t.type === "email") {
      assert.match(out.html, /width="600"/);
      assert.ok(!out.html.includes("<form"));
      assert.ok(Buffer.byteLength(out.html) < 100000);
    }
  }
});
test("Hàng đợi dừng lúc 21h, giữ nhịp, khôi phục không lặp, hủy và phanh tự động", () => {
  const start = Date.parse("2026-12-30T20:00:00+07:00");
  const q = prepare("test", 4200, 1200, 2, 8, 21, start);
  tick(q, start + 3600000, 4200);
  assert.equal(q.receipts.length, 1200);
  const next = queueSchema.parse(JSON.parse(JSON.stringify(q)));
  next.jobs[1200].consent = false;
  tick(next, start + 11 * 3600000, 4200);
  assert.equal(next.receipts.length, 1200);
  tick(next, start + 16 * 3600000, 4200);
  assert.equal(next.receipts.length, 4199);
  assert.equal(new Set(next.receipts.map((x) => x.contact)).size, 4199);
  assert.equal(experiment(next, new Set(), start + 24 * 3600000).winner, "A");
  const bad = prepare("bad", 300, 1200, 2, 8, 21, start);
  bad.jobs[0].response = "spam";
  tick(bad, start + 3600000, 300);
  assert.equal(bad.stopped, true);
  assert.equal(bad.receipts.length, 200);
  const retry = prepare("retry", 1, 100, 2, 8, 21, start);
  retry.jobs[0].response = "temporary";
  for (let i = 0; i < 6; i++) tick(retry, start + i * 600000);
  assert.equal(retry.jobs[0].tries, 4);
  assert.equal(retry.jobs[0].state, "failed");
});
