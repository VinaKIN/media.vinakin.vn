import test from "node:test";
import assert from "node:assert/strict";
import {
  dueToday,
  stage,
  stickerOf,
  stickers,
  stickerText,
  suggest,
} from "../lib/group/chat-extra";
import { arrange, hushed, readDevice } from "../lib/group/chat-prefs";
import { applyRoom, seedRooms } from "../lib/group/chat-rooms";
import { findIn, itemsOf } from "../lib/group/chat-view";
import { seedAgenda, scoped } from "../lib/group/chat-work";
import { demoView, initialDemo } from "../lib/group/demo";
import { check, timeline, type Action } from "../lib/group/model";

const now = "2026-12-24T03:00:00.000Z";

test("Nhãn dán đi như tin chữ, chỉ nhận đúng nhãn có sẵn", () => {
  for (const s of stickers) assert.equal(stickerOf(stickerText(s.id)), s);
  assert.equal(stickerText("da-nhan"), "[Đã nhận]");
  for (const text of ["Đã nhận", "[Đã nhận] nhé", "[Khác]", ""])
    assert.equal(stickerOf(text), undefined);
});

test("Gợi ý theo từ trong tin, khác nhau giữa hai ngăn, không gợi ý bừa", () => {
  assert.match(suggest("Em báo giá giúp anh", "out")[0], /kiểm tra giá/);
  assert.notDeepEqual(
    suggest("Báo giá chưa?", "in"),
    suggest("Báo giá chưa?", "out"),
  );
  // Typed with combining marks, as some phones do.
  assert.ok(suggest("Cảm ơn em".normalize("NFD"), "out").length);
  assert.equal(suggest("Mai anh qua nhé", "out").length, 0);
  assert.equal(suggest("Mai em rảnh không?", "out").length, 1);
  assert.equal(suggest("[Cảm ơn]", "out").length, 0);
});

test("Dải tiến độ chỉ đúng người mà quy tắc công trình cho làm tiếp", () => {
  const s = initialDemo();
  for (const p of s.projects) {
    const t = timeline(s, p),
      v = demoView(s, "director"),
      at = stage(v, p, t);
    assert.equal(at.step, t.phase + 1);
    assert.equal(at.state === "done", t.phase === 8);
    if (!at.who || t.obsolete) continue;
    const drawing = t.head!.id,
      action = [
        { op: "request", drawing },
        { op: "sample", drawing, finish: "Champagne", light: "3000K" },
        { op: "review", accept: true, reason: "" },
        { op: "review", accept: true, reason: "" },
        { op: "quote", amount: 1 },
        { op: "order" },
        { op: "advance" },
        { op: "advance" },
      ][t.phase] as Action;
    assert.equal(
      check(demoView(s, at.who), {
        op: "append",
        project: p.id,
        revision: t.revision,
        action,
      }),
      "",
      p.name,
    );
  }
  const base = { phase: 2, label: "Chờ QLKD" as const, obsolete: false },
    until = "2026-12-30T00:00:00.000Z";
  assert.equal(stage({ now }, { until }, base).who, "manager");
  assert.equal(
    stage({ now }, { until }, { ...base, obsolete: true }).who,
    "sale",
  );
  assert.equal(stage({ now: until }, { until }, base).state, "over");
  assert.equal(stage({ now }, { until }, { ...base, phase: 8 }).step, 9);
});

test("Việc hôm nay: của mình, đến hạn, phòng đã vào", () => {
  let s = seedRooms();
  const room = "nhom-giao-hang",
    add = (id: string, at: string) =>
      (s = applyRoom(
        s,
        "ql-1",
        { op: "remind", room, id, text: id, at },
        "2026-12-24T01:00:00.000Z",
      ));
  add("som", "2026-12-24T02:00:00.000Z");
  add("chieu", "2026-12-24T09:00:00.000Z");
  add("mai", "2026-12-25T02:00:00.000Z");
  const v = demoView(initialDemo(), "sale"),
    list = s.rooms.map((r) => ({
      room: r,
      title: r.name,
      review: r.kind === "project",
    })),
    due = dueToday(list, scoped(v, seedAgenda()), "sale-1", v, now),
    keys = due.map((d) => d.key);
  assert.ok(keys.includes("som") && keys.includes("chieu"));
  assert.ok(!keys.includes("mai"));
  assert.ok(due.find((d) => d.key === "som")!.late);
  assert.ok(!due.find((d) => d.key === "chieu")!.late);
  // Mine and still open; the one already done belongs to somebody else.
  assert.ok(keys.includes("mau-viec-2") && !keys.includes("mau-viec-1"));
  assert.ok(due.filter((d) => d.kind === "task").every((d) => d.text));
  assert.equal(due[0].kind, "review");
  // People outside have no work list of the company.
  assert.equal(dueToday(list, [], "dl-1", v, now).length, 0);
  assert.equal(
    dueToday(list, [], "sale-4", v, now).some((d) => d.room === room),
    false,
  );
});

test("Lưới chức năng: nút ghim trước, rồi nút hay dùng, đủ một hàng", () => {
  const all = ["a", "b", "c", "d", "e", "f"].map((id) => ({ id })),
    ids = (used: Record<string, number>, pinned: string[]) =>
      arrange(all, { used, pinned })
        .map((x) => x.id)
        .join("");
  assert.equal(ids({}, []), "abcdef");
  assert.equal(ids({ f: 3, c: 5 }, []), "cfabde");
  assert.equal(ids({ f: 3, c: 5 }, ["e", "mất"]), "ecfabd");
  assert.equal(ids({ a: 1, b: 2, c: 3, d: 4, e: 5, f: 6 }, ["a"]), "afedbc");
});

test("Giờ yên lặng qua nửa đêm, tính theo giờ Việt Nam", () => {
  const night = { on: true, from: "21:00", to: "07:00" },
    at = (utc: string) => "2026-12-24T" + utc + ":00.000Z";
  assert.ok(hushed(night, at("14:00")) && hushed(night, at("23:59")));
  assert.ok(!hushed(night, at("00:00")) && !hushed(night, at("13:59")));
  assert.ok(hushed({ ...night, from: "12:00", to: "13:00" }, at("05:30")));
  assert.ok(!hushed({ ...night, on: false }, at("15:00")));
  assert.deepEqual(readDevice(JSON.stringify({ hush: night })).hush, night);
});

test("Tìm theo loại tin và theo ngăn", () => {
  let s = seedRooms();
  const id = "nhom-chu-nha",
    say = (n: string, text: string, internal: boolean) =>
      (s = applyRoom(
        s,
        "sale-1",
        { op: "say", room: id, id: n, text, internal },
        now,
      ));
  say("n1", "Xem https://example.test/mau", false);
  say("n2", "[Đang đo]", true);
  const v = demoView(initialDemo(), "sale"),
    items = itemsOf(
      s.rooms.find((r) => r.id === id)!,
      "sale-1",
      v,
    ),
    ids = (f: Parameters<typeof findIn>[1]) =>
      findIn(items, f).map((i) => i.id);
  assert.deepEqual(ids({ kind: "link" }), ["n1"]);
  assert.deepEqual(ids({ kind: "sticker" }), ["n2"]);
  assert.ok(ids({ side: "out" }).includes("n1"));
  assert.ok(!ids({ side: "out" }).includes("n2"));
  const project = s.rooms.find((r) => r.kind === "project")!,
    steps = findIn(itemsOf(project, "sale-1", v), { kind: "step" });
  assert.ok(steps.length && steps.every((i) => i.step));
});
