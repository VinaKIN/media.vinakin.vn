import { applyTask, advance } from "../scripts/marketing-v10/suite";
import { emptyDesk } from "../scripts/marketing-v10/desk";
import { groups } from "../scripts/marketing-v10/ui/routes-b";
import { areas } from "../scripts/marketing-v10/ui/kit";
test("20 mục · giữ nguyên 4 trang hệ thống và đủ đích cũ", () => {
  assert.equal(groups.length, 20);
  const old = areas.flatMap(([, pages]) => pages);
  const pages = groups.flatMap(([, tabs]) => tabs.map(([, p]) => p));
  assert.deepEqual(
    old.filter((p) => !pages.includes(p)),
    ["Bắt đầu sử dụng"],
  );
  assert.deepEqual(
    groups.slice(-4).map(([k]) => k),
    old.slice(-4),
  );
});
function draft() {
  const db = initial(),
    m = db.marketing;
  m.desk = emptyDesk();
  m.desk.library.push({
    kind: "article",
    id: "A",
    brand: m.campaigns[0].brand,
    question: "Mẫu thử",
    answer: "Thông tin đã kiểm duyệt",
    source: "TL-1",
    public: true,
    expires: clockStart + 86400000,
    by: "Marketing",
    status: "Đã duyệt",
    version: 1,
  });
  const c = {
    kind: "bundle",
    title: "Giới thiệu",
    campaign: m.campaigns[0].id,
    day: 28,
    article: "A",
  } as const;
  return { db, m, c, src: m.desk.library[0] };
}
test("Một đề bài · 7 bản · 4 kênh có lịch · Zalo phải ghi tay", () => {
  const { db, m, c, src } = draft();
  const n = m.posts.length;
  assert.throws(() => applyTask(db, "Giám đốc", c, clockStart));
  src.public = false;
  assert.throws(() => applyTask(db, "Marketing", c, clockStart));
  src.public = true;
  assert.throws(() =>
    applyTask(
      db,
      "Marketing",
      { ...c, campaign: m.campaigns[1].id },
      clockStart,
    ),
  );
  applyTask(db, "Marketing", c, clockStart);
  assert.throws(() => applyTask(db, "Marketing", c, clockStart));
  assert.equal(m.posts.length - n, 7);
  const ids = m.bundles![0].ids;
  const posts = m.posts.filter((p) => ids.includes(p.id));
  assert.equal(new Set(posts.map((p) => p.channel)).size, 7);
  const approve = {
    kind: "approveSet" as const,
    campaign: c.campaign,
    ids,
    minutes: 10,
  };
  assert.throws(() => applyTask(db, "Marketing", approve, clockStart));
  assert.throws(() =>
    applyTask(db, "Giám đốc", { ...approve, ids: ids.slice(1) }, clockStart),
  );
  assert.ok(posts.every((p) => p.status === "Chờ duyệt"));
  applyTask(db, "Giám đốc", approve, clockStart);
  assert.throws(() => applyTask(db, "Giám đốc", approve, clockStart));
  advance(db, clockStart + 599999);
  assert.equal(posts.filter((p) => p.status === "Đã lên lịch").length, 4);
  advance(db, clockStart + 600000);
  assert.equal(posts.filter((p) => p.status === "Đã đăng thử").length, 4);
  assert.equal(posts.filter((p) => p.status === "Đã duyệt").length, 3);
  const manual = {
    kind: "manualPost",
    channel: "Nhóm Zalo",
    campaign: c.campaign,
    id: posts.find((p) => p.channel === "Nhóm Zalo")!.id,
  } as const;
  assert.throws(() => applyTask(db, "Sale", manual, clockStart));
  assert.throws(() =>
    applyTask(
      db,
      "Marketing",
      {
        kind: "publish",
        id: manual.id,
        action: "Đăng thử",
        reason: "",
        minutes: 0,
      },
      clockStart,
    ),
  );
  applyTask(db, "Marketing", manual, clockStart);
  assert.throws(() => applyTask(db, "Marketing", manual, clockStart));
  assert.equal(m.postedByHand?.length, 1);
});
test("Thu hồi tài liệu trước giờ phát · không tự đăng", () => {
  const { db, m, c, src } = draft();
  applyTask(db, "Marketing", c, clockStart);
  const ids = m.bundles![0].ids;
  applyTask(
    db,
    "Giám đốc",
    { kind: "approveSet", campaign: c.campaign, ids, minutes: 10 },
    clockStart,
  );
  src.status = "Thu hồi";
  advance(db, clockStart + 700000);
  assert.equal(
    m.posts.filter((p) => ids.includes(p.id) && p.status === "Đã đăng thử")
      .length,
    0,
  );
});

import { test } from "node:test";
import assert from "node:assert/strict";
import { clockStart, initial, view } from "../scripts/marketing-v10/operations";
import {
  totals,
  attention,
  journey,
  extractFacts,
  priority,
  outreach,
} from "../scripts/marketing-v10/funnel";
test("Mốc V10 · không đồng nhất đang xử lý và quá hạn", () => {
  const s = initial(),
    a = view(s, "Marketing", clockStart);
  const r = totals(a.data, s.marketing);
  assert.deepEqual(r.steps, [13, 5, 14, 17, 27, 12, 16]);
  assert.deepEqual(
    [r.late, r.open, r.handed, r.received, r.revenue, r.cost, r.orders],
    [18, 88, 55, 28, 124000000, 26000000, 8],
  );
  assert.equal(attention(a.data).filter((t) => t.late).length, 18);
  assert.equal(journey.length, 6);
  assert.deepEqual(totals([], null).steps, [0, 0, 0, 0, 0, 0, 0]);
  assert.equal(attention(view(s, "Quản trị", clockStart).data).length, 0);
  for (const r of attention(view(s, "Sale", clockStart).data))
    assert.equal(r.owner, "Minh Khang");
});
test("Q92 · điểm để xếp ưu tiên, không bỏ khách hỏi giá", () => {
  assert.deepEqual(
    [39, 40, 69, 70].map((p) => priority(p, "")),
    ["Thấp", "Vừa", "Vừa", "Cao"],
  );
  assert.equal(priority(15, "xin báo giá"), "Cao");
  const f = extractFacts("7m, da nang, thang 2 lap");
  assert.equal(f.region, "Đà Nẵng");
  assert.equal(f.size, "7m");
  assert.equal(f.month, 2);
  assert.ok(extractFacts("giá cửa thế nào?").human);
});
test("Chăm sóc thử · luôn dừng khi rút quyền, đã nhận hoặc đã trả lời", () => {
  const base = {
    consent: true,
    stopped: false,
    replied: false,
    accepted: false,
    last: 0,
    now: 86400000,
    hour: 8,
  };
  assert.equal(outreach(base), "Có thể chạy thử");
  for (const diff of [
    { hour: 7 },
    { hour: 20 },
    { consent: false },
    { accepted: true },
    { last: 1 },
    { stopped: true },
    { replied: true },
  ])
    assert.notEqual(outreach({ ...base, ...diff }), "Có thể chạy thử");
});
