import { test } from "node:test";
import assert from "node:assert/strict";
import { schema, seed } from "../modules/teamspace/logic/model";
import {
  applyChange,
  type Change,
  presentation,
  scoped,
  at,
  emptyDirectory,
  dueNotices,
  shiftDay,
} from "../modules/teamspace/logic/directory";
import type { Decision } from "../modules/teamspace/logic/people-data";
const day = "2026-12-29",
  now = day + "T02:00:00Z",
  book = presentation(day),
  id = "NS015";
const write = (c: Change, b = book, who = id) =>
  applyChange(b, "hr", who, c, now, b.rev);
const order: Decision = {
  kind: "Điều chuyển",
  number: "QD01",
  on: day,
  signed: day,
  signer: "Đại diện mẫu",
  to: {
    ...book.directory!.profiles[id].base,
    title: "Quản lý",
    manager: "NS016",
  },
};
test("Hồ sơ cũ không tự thêm hợp đồng, không thay dữ liệu khi xem", () => {
  const old = seed(day),
    snap = JSON.stringify(old);
  assert.equal(scoped(old, "hr", day).length, 12);
  assert.equal(JSON.stringify(old), snap);
  assert.equal(at(old.staff[0], emptyDirectory(), day).contract, undefined);
  assert.equal(schema.parse(old).directory, undefined);
});
test("Bộ trình bày 248, 234, 8, 5 tách phạm vi nhân viên", () => {
  const all = scoped(book, "hr", day);
  assert.deepEqual(
    [
      all.length,
      all.filter((p) => p.active).length,
      all.filter((p) => p.due !== undefined && p.due >= 0 && p.due <= 30)
        .length,
      all.filter((p) => p.missing.length).length,
    ],
    [248, 234, 8, 5],
  );
  assert.equal(scoped(book, id, day).length, 1);
  assert.equal(scoped(book, "sale", day).length, 0);
  assert.equal(scoped(book, "NS248", day).length, 0);
  assert.throws(
    () =>
      applyChange(book, id, id, { kind: "export", count: 1 }, now, book.rev),
    /quyền/,
  );
});
test("Áp dụng đúng ngày, chặn lặp, vòng quản lý và phiên bản cũ", () => {
  const future = write({
    kind: "order",
    value: { ...order, on: shiftDay(day, 1) },
  });
  assert.notEqual(scoped(future, id, day)[0].title, order.to.title);
  assert.equal(scoped(future, id, shiftDay(day, 1))[0].title, order.to.title);
  assert.throws(() => write({ kind: "order", value: order }, future));
  assert.throws(
    () =>
      write(
        {
          kind: "order",
          value: { ...order, to: { ...order.to, manager: id } },
        },
        future,
        "NS016",
      ),
    /vòng/,
  );
  assert.throws(
    () =>
      applyChange(
        future,
        "hr",
        id,
        { kind: "export", count: 1 },
        now,
        book.rev,
      ),
    /thay đổi/,
  );
});
test("Nhập lô hợp lệ, chống trùng và chặn chuyển bước thiếu giấy tờ", () => {
  const row = {
    id: "X1",
    name: "Người mẫu",
    org: "VP",
    title: "Kỹ thuật",
    joined: day,
    shift: "HC",
  };
  const b = write({ kind: "import", rows: [row] }, book, "");
  assert.throws(() => write({ kind: "import", rows: [row] }, b, ""));
  const b2 = write(
    { kind: "stage", exit: false, confirmed: true, from: 0 },
    b,
    "X1",
  );
  assert.throws(
    () =>
      write({ kind: "stage", exit: false, confirmed: true, from: 1 }, b2, "X1"),
    /giấy tờ/,
  );
  assert.equal(b.staff[0].phase, 0);
});
test("Bàn giao nghỉ việc sau thu hồi, không cấp quyền theo hồ sơ đã nghỉ", () => {
  let b = write({
    kind: "gear",
    value: {
      kind: "Tài sản",
      item: "Máy tính",
      qty: 1,
      date: day,
      received: day,
      returned: "",
    },
  });
  b = write({ kind: "order", value: { ...order, kind: "Nghỉ việc" } }, b);
  assert.equal(scoped(b, id, day).length, 0);
  for (const from of [0, 1])
    b = write({ kind: "stage", exit: true, confirmed: true, from }, b);
  assert.throws(
    () => write({ kind: "stage", exit: true, confirmed: true, from: 2 }, b),
    /thu hồi/,
  );
  b = write({ kind: "return", index: 0 }, b);
  assert.throws(() => write({ kind: "return", index: 0 }, b));
  assert.equal(
    write({ kind: "stage", exit: true, confirmed: true, from: 2 }, b).directory!
      .profiles[id].exit,
    3,
  );
});
test("Hợp đồng gốc, phụ lục, gia hạn và kiểm tra hiệu lực khi tiếp nhận", () => {
  const person = "NS235";
  const value = {
    kind: "Xác định thời hạn" as const,
    number: "HD-235",
    on: shiftDay(day, -15),
    end: shiftDay(day, -1),
    signer: "Đại diện mẫu",
    terms: "Theo vị trí công tác",
  };
  assert.throws(
    () =>
      write(
        { kind: "contract", value: { ...value, kind: "Phụ lục" } },
        book,
        person,
      ),
    /gốc/,
  );
  const expired = write({ kind: "contract", value }, book, person);
  const move = {
    kind: "stage" as const,
    from: 2,
    exit: false,
    confirmed: true,
  };
  assert.throws(() => write(move, expired, person), /hiệu lực/);
  const renewal = write(
    {
      kind: "contract",
      value: {
        ...value,
        kind: "Gia hạn",
        number: "GH-235",
        on: day,
        end: shiftDay(day, 10),
      },
    },
    expired,
    person,
  );
  const appendix = write(
    {
      kind: "contract",
      value: { ...value, kind: "Phụ lục", number: "PL-235", on: day, end: "" },
    },
    renewal,
    person,
  );
  const row = scoped(appendix, "hr", day).find((x) => x.id === person)!;
  assert.equal(row.contract?.number, "GH-235");
  assert.equal(row.due, 10);
  assert.throws(
    () => write({ kind: "contract", value }, appendix, person),
    /đã tồn tại/,
  );
  const moved = write(move, appendix, person);
  assert.equal(moved.directory!.profiles[person].stage, 3);
  assert.throws(() => write(move, moved, person), /đúng bước/);
});
test("Cảnh báo theo mốc cấu hình và trạng thái xử lý", () => {
  const d = book.directory!;
  const b = write(
    {
      kind: "settings",
      docs: d.docs,
      targets: {},
      reminders: { "Thử việc": 10 },
      handover: true,
    },
    book,
    "",
  );
  const notices = dueNotices(scoped(b, "hr", day), b.directory!, day).filter(
    (x) => x.kind === "Thử việc",
  );
  assert.equal(notices.length, 8);
  const first = notices[0];
  const r = write({ kind: "notice", key: first.key }, b, first.id);
  assert.throws(() => write({ kind: "notice", key: first.key }, r, first.id));
});
