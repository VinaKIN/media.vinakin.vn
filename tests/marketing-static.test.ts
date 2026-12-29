import { test } from "node:test";
import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { applyPreview, type Room } from "../scripts/marketing-review/browser";
import {
  clockStart,
  initial,
  view,
  type Seat,
} from "../scripts/marketing-review/operations";
import type { Fault } from "../scripts/marketing-review/ui/logic";

test("V10B web · dữ liệu riêng, từ chối bản cũ và không ghi lặp", () => {
  const room: Room = { data: initial(clockStart, true) };
  const s = room.data;
  const version = s.version;
  const op = { version, key: randomUUID(), cmd: { op: "clock" } };
  assert.throws(() => applyPreview(room, "Sale", op, clockStart), /FORBIDDEN/);
  applyPreview(room, "Giám đốc", op, clockStart);
  applyPreview(room, "Giám đốc", op, clockStart);
  assert.equal(s.version, version + 1);
  assert.throws(
    () =>
      applyPreview(room, "Giám đốc", { ...op, key: randomUUID() }, clockStart),
    /STALE/,
  );
  assert.throws(
    () =>
      applyPreview(
        room,
        "Giám đốc",
        { ...op, cmd: { op: "round" } },
        clockStart,
      ),
    /CONFLICT/,
  );
  assert.equal(view(s, "Sale", clockStart).marketing, null);
  assert.equal(view(s, "Giám đốc", clockStart).data.length, 104);
});

test("V10B web · cổng GERTIO tách ROMADIO, gửi lại sau mất phản hồi chỉ ghi một lần", () => {
  const room: Room = { data: initial(clockStart, true) };
  const s = room.data;
  const before = structuredClone(s.flow.cases.ROMADIO);
  const send = (seat: Seat, step: number, fault: Fault = "Thành công") =>
    applyPreview(
      room,
      seat,
      {
        version: s.version,
        key: randomUUID(),
        cmd: { op: "step", brand: "GERTIO", step, fault },
      },
      clockStart,
    );
  send("Marketing", 0);
  send("Marketing", 1);
  send("Sale", 2);
  send("QLKD", 3);
  assert.throws(() => send("QLKD", 4), /FORBIDDEN/);
  send("Giám đốc", 4);
  for (const fault of [
    "Mất kết nối",
    "Sai thương hiệu",
    "Sai phiên bản",
  ] as const)
    send("Quản trị", 5, fault);
  assert.equal(s.flow.cases.GERTIO.writes, 0);
  send("Quản trị", 5, "Mất phản hồi");
  send("Quản trị", 5);
  send("Giám đốc", 6);
  assert.equal(s.flow.cases.GERTIO.writes, 1);
  assert.equal(s.flow.cases.GERTIO.step, 7);
  assert.deepEqual(s.flow.cases.ROMADIO, before);
});
