import { test } from "node:test";
import assert from "node:assert/strict";
import {
  boardKeys,
  cleanLayout,
  moveTile,
  saveBoard,
} from "../shared/ui/board-layout";

const allowed = [
  { id: "first", width: 3 },
  { id: "second", width: 6 },
];
const keys = boardKeys("people", "hr");

function memory() {
  const data = new Map<string, string>();
  return {
    getItem: (key: string) => data.get(key) ?? null,
    setItem: (key: string, val: string) => {
      data.set(key, val);
    },
    removeItem: (key: string) => {
      data.delete(key);
    },
  };
}

test("Dashboard • tách ứng dụng, tài khoản mẫu và hồ sơ được phân quyền", () => {
  const first = boardKeys("people", "hr", { mount: true, profile: "a" });
  const second = boardKeys("people", "hr", { mount: true, profile: "b" });
  assert.notEqual(first.mine, second.mine);
  assert.equal(first.common, second.common);
  assert.notEqual(first.common, keys.common);
  assert.notEqual(first.mine, keys.mine);
  assert.notEqual(keys.mine, boardKeys("people", "employee").mine);
  assert.notEqual(keys.common, boardKeys("attendance", "hr").common);
});

test("Dashboard • loại thẻ ngoài quyền và trùng, bổ sung thẻ mới, loại cấu hình hỏng", () => {
  const raw = JSON.stringify([
    { id: "secret", width: 3 },
    { id: "second", width: 90 },
    { id: "second", width: 4 },
  ]);
  assert.deepEqual(cleanLayout(allowed, raw), [
    { ...allowed[1], hidden: false },
    allowed[0],
  ]);
  for (const bad of [
    "{",
    "[]",
    "null",
    "x".repeat(32001),
    JSON.stringify(allowed.map((t) => ({ ...t, hidden: true }))),
  ])
    assert.deepEqual(cleanLayout(allowed, bad), allowed);
  const moved = moveTile(allowed, "second", 0);
  assert.equal(moved[0].id, "second");
  assert.equal(allowed[0].id, "first");
  assert.equal(moveTile(allowed, "other", 1), allowed);
  assert.equal(moveTile(allowed, "second", -1), allowed);
});

test("Dashboard • mặc định chỉ dành cho quản lý, cá nhân giữ thứ tự riêng và có thể đặt lại", () => {
  const db = memory();
  assert.throws(
    () => saveBoard(db, keys, true, false, null, allowed),
    /cá nhân/,
  );
  assert.throws(
    () =>
      saveBoard(
        db,
        keys,
        false,
        false,
        null,
        allowed.map((t) => ({ ...t, hidden: true })),
      ),
    /ít nhất/,
  );
  saveBoard(
    db,
    keys,
    false,
    false,
    null,
    allowed.map((t) => ({ ...t, content: "sample" })),
  );
  const initial = db.getItem(keys.mine);
  assert.ok(initial && !initial.includes("sample"));
  saveBoard(db, keys, true, true, null, moveTile(allowed, "second", 0));
  const preset = cleanLayout(allowed, db.getItem(keys.common));
  assert.equal(preset[0].id, "second");
  assert.equal(cleanLayout(preset, initial)[0].id, "first");
  assert.throws(
    () => saveBoard(db, keys, false, false, null, null),
    /thẻ khác/,
  );
  saveBoard(db, keys, false, false, initial, null, true);
  assert.equal(db.getItem(keys.mine), "[]");
  assert.equal(cleanLayout(preset, db.getItem(keys.mine))[0].id, "second");
  saveBoard(db, keys, false, false, "[]", null);
  assert.equal(db.getItem(keys.mine), null);
  saveBoard(db, keys, true, true, db.getItem(keys.common), null);
  assert.equal(db.getItem(keys.common), null);
});
