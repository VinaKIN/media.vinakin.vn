import test from "node:test";
import assert from "node:assert/strict";
import {
  routeLead,
  work,
  initial,
  view,
  command,
  dispatch,
  alarms,
} from "../scripts/marketing-review/operations";
import { owners } from "../scripts/marketing-review/ui/logic";
const now = Date.parse("2026-12-28T09:00:00+07:00");
const location = {
  region: "Đà Nẵng",
  ward: "Hải Châu",
  kind: "Công trình" as const,
  project: "Nhà mẫu",
};
const lead = {
  name: "Mẫu",
  email: "sample@example.test",
  phone: "",
  brand: "GERTIO",
  source: "Website",
  interest: "Cửa nhôm kính",
};
test("Q42 · ưu tiên người cũ, phường, tỉnh rồi mới chờ phân công", () => {
  assert.equal(routeLead(location).owner, owners[1]);
  assert.equal(routeLead({ ...location, ward: "" }).owner, owners[0]);
  assert.equal(routeLead({ ...location, region: "" }).owner, "");
  assert.equal(routeLead(location, owners[3]).owner, owners[3]);
});
test("Q92, Q134 · nhiều nhu cầu đúng Sale, báo động đến khi ghi phản hồi, không rò sang đội khác", () => {
  const db = initial();
  const add = command.parse({
    op: "add",
    entries: [lead],
    place: location,
    queue: true,
  });
  dispatch(db, "Marketing", add, now);
  const row = db.leads[0];
  assert.equal(row.owner, owners[1]);
  assert.equal(row.stage, 4);
  assert.ok(alarms(row, now).includes("Chờ Sale nhận"));
  assert.equal(
    view(db, "Sale", now).data.some((r) => r.id === row.id),
    false,
  );
  assert.equal(view(db, "Quản trị", now).data.length, 0);
  assert.throws(() => dispatch(db, "Sale", { op: "take", id: row.id }, now));
  assert.throws(() => dispatch(db, "Marketing", add, now));
  dispatch(db, "Bảo Trâm", { op: "take", id: row.id }, now);
  assert.throws(() =>
    dispatch(db, "Bảo Trâm", { op: "take", id: row.id }, now),
  );
  assert.ok(work(row, now + 31 * 60000).late);
  dispatch(
    db,
    "Bảo Trâm",
    { op: "reply", id: row.id, note: "Đã hẹn khảo sát" },
    now + 32 * 60000,
  );
  assert.equal(alarms(row, now + 33 * 60000).length, 0);
  dispatch(
    db,
    "Marketing",
    command.parse({
      op: "need",
      id: row.id,
      place: { ...location, project: "Nhà khác", region: "Hà Nội", ward: "" },
      interest: "Báo giá",
      brand: "ROMADIO",
    }),
    now,
  );
  assert.equal(db.leads[0].owner, owners[1]);
  assert.equal(db.leads[0].contactId, row.contactId);
  assert.notEqual(db.leads[0].id, row.id);
  assert.ok(
    !view(db, "Hoàng Anh", now).data.some((r) => r.id === db.leads[0].id),
  );
});
test("Bản nháp, chờ địa bàn, bổ sung nơi kinh doanh và chuyển đội 2", () => {
  const db = initial();
  const address = {
    kind: "Điểm kinh doanh" as const,
    region: "",
    ward: "",
    project: "Điểm mẫu",
  };
  const add = command.parse({
    op: "add",
    entries: [lead],
    place: address,
    queue: false,
  });
  dispatch(db, "Marketing", add, now);
  const t = db.leads[0];
  assert.equal(t.stage, 0);
  assert.ok(alarms(t, now).includes("Thiếu địa bàn"));
  assert.throws(() =>
    dispatch(
      db,
      "Marketing",
      {
        op: "add",
        entries: [lead, { ...lead, email: "unique@example.test" }],
        place: address,
        queue: true,
      },
      now,
    ),
  );
  assert.equal(db.leads.length, 105);
  assert.throws(() =>
    dispatch(db, "Sale", { op: "assign", id: t.id, place: location }, now),
  );
  dispatch(
    db,
    "Marketing",
    { op: "assign", id: t.id, place: { ...address, region: "Hà Nội" } },
    now,
  );
  assert.equal(t.owner, "Hoàng Anh");
  assert.equal(
    view(db, "QLKD", now).data.some((r) => r.id === t.id),
    false,
  );
  assert.equal(
    view(db, "QLKD 2", now).data.some((r) => r.id === t.id),
    true,
  );
  assert.equal(work(t, t.due).late, false);
  assert.equal(work(t, t.due + 1).late, true);
  assert.throws(() =>
    dispatch(db, "Giám đốc", { op: "assign", id: t.id, place: location }, now),
  );
  assert.throws(() => dispatch(db, "Marketing", { op: "clock" }, now));
});
test("Dữ liệu thừa, số liên hệ không hợp lệ và vai trò giả bị chặn", () => {
  for (const delta of [
    { actor: "Giám đốc" },
    { entries: [{ ...lead, email: "bad" }] },
    { entries: [{ ...lead, owner: "Giám đốc" }] },
  ])
    assert.throws(() =>
      command.parse({
        op: "add",
        entries: [lead],
        queue: true,
        place: location,
        ...delta,
      }),
    );
});
