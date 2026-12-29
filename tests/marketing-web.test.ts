import { test } from "node:test";
import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import {
  clockStart,
  initial,
  view,
  type Seat,
} from "../scripts/marketing-v10/operations";
import { transition, type Room } from "../scripts/marketing-v10/browser";

function sample() {
  const room: Room = { state: initial(clockStart) };
  const send = (
    seat: Seat,
    cmd: unknown,
    key = randomUUID(),
    version = room.state.version,
  ) => transition(room, seat, clockStart, { key, version, cmd });
  return { room, send };
}

test("Marketing web · giữ số đầu kỳ, từ chối gửi lại khác lệnh và thẻ cũ", () => {
  const { room, send } = sample();
  assert.equal(room.state.leads.length, 104);
  assert.equal(room.state.leads.filter((t) => t.stage >= 4).length, 55);
  const key = randomUUID();
  const v = room.state.version;
  assert.throws(() => send("Sale", { op: "clock" }), /FORBIDDEN/);
  assert.equal(send("Giám đốc", { op: "clock" }, key), true);
  assert.equal(send("Giám đốc", { op: "clock" }, key, v), false);
  assert.equal(room.state.minutes, 31);
  assert.throws(() => send("Giám đốc", { op: "round" }, key), /CONFLICT/);
  assert.throws(
    () => send("Giám đốc", { op: "clock" }, randomUUID(), v),
    /STALE/,
  );
  assert.equal(view(room.state, "Sale", clockStart).marketing, null);
});
test("Marketing web · tách lượt hai cổng và ngăn Sale đặt lại", () => {
  const { room, send } = sample();
  assert.throws(() => send("Sale", { op: "round" }), /FORBIDDEN/);
  const initialRound = room.state.flow.round;
  send("Giám đốc", { op: "round" });
  assert.equal(room.state.flow.round, initialRound + 1);
  assert.equal(room.state.leads.length, 104);
});
