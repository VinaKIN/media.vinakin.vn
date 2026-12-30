import { test } from "node:test";
import assert from "node:assert/strict";
import {
  applyChange,
  type Change,
  scoped,
  presentation,
  dueNotices,
  shiftDay,
} from "../modules/teamspace/logic/directory";
import { checkPeople } from "../modules/teamspace/logic/intake";
const day = "2026-12-30",
  now = day + "T02:00:00Z",
  book = presentation(day),
  id = "NS015";
function write(c: Change, b = book, target = id) {
  return applyChange(b, "hr", target, c, now, b.rev);
}
const contract = {
  number: "HD-2",
  kind: "Xác định thời hạn" as const,
  on: day,
  end: "2027-12-30",
  signer: "Nhân sự",
  terms: "Theo mẫu",
};
const promote: Change = {
  kind: "stage",
  exit: false,
  confirmed: true,
  from: 5,
};
function trial(which: string) {
  const b = structuredClone(book);
  b.directory!.profiles[which].stage = 5;
  return b;
}
test("Q80 · không coi hợp đồng thử việc hoặc gia hạn thử việc là hợp đồng chính", () => {
  assert.throws(() => write(promote, trial("NS001"), "NS001"), /thử việc/);
  assert.equal(book.directory!.profiles.NS001.stage, 5);
});
test("Q80 · tích đủ giấy tờ không thay thế việc đối chiếu", () => {
  assert.throws(() => write(promote, trial(id)), /xác minh/);
});
test("Q80 · không lưu hai hợp đồng chính chồng kỳ bằng lệnh hoặc Excel", () => {
  assert.throws(
    () => write({ kind: "contract", value: contract }),
    /trùng thời hạn/,
  );
  assert.throws(
    () =>
      write(
        { kind: "stageBatch", topic: "contracts", rows: [{ id, ...contract }] },
        book,
        "",
      ),
    /trùng thời hạn/,
  );
});
test("Q80 · từ chối tự làm liên hệ khẩn cấp và báo trùng số giữa hồ sơ", () => {
  const result = checkPeople(
    book,
    [
      {
        id,
        phone: "0900000101",
        emergencyPhone: "+84 900000101",
        emergencyName: "Mẫu",
      },
    ],
    day,
    true,
  );
  assert.equal(result.ok, false);
});
test("Q80 · chưa nhận việc thì Nhân sự nhận hộ, không gửi nhắc qua Chat đến tài khoản chưa hoạt động", () => {
  const b = write({ kind: "request", item: "CCCD", due: day }, book, "NS235");
  assert.equal(scoped(b, "NS235", day).length, 0);
  assert.deepEqual(
    b.directory!.packets?.map((x) => x.target),
    ["Workflow"],
  );
});
test("Q80 · thu hồi email có chủ đích, không xóa bằng ô trống thông thường", () => {
  const b = write(
    {
      kind: "import",
      mode: "update",
      rows: [{ id, workEmail: "nv@example.test" }],
    },
    book,
    "",
  );
  const c = write(
    {
      kind: "import",
      mode: "update",
      rows: [{ id, workEmail: "", emailStatus: "Đã thu hồi" }],
    },
    b,
    "",
  );
  assert.equal(c.directory!.profiles[id].details?.workEmail, undefined);
  assert.equal(c.directory!.packets?.[0].target, "VinaKIN ID");
});
test("Q80 · cảnh báo kiểm chứng kể cả khi đã khai đủ", () => {
  const notes = dueNotices(scoped(book, "hr", day), book.directory!, day);
  assert.ok(notes.some((x) => x.id === id && x.kind === "Xác minh"));
});

import { readiness } from "../modules/teamspace/logic/readiness";
import { draftFields } from "../modules/teamspace/logic/assistant";
test("Q80 · từ thử việc đến chính thức với hồ sơ đã đối chiếu và biên nhận", () => {
  let b = trial(id);
  const updated = {
    kind: "standard" as const,
    values: {
      company: "Công ty mẫu",
      managerException: "Đứng đầu",
      started: b.staff.find((x) => x.id === id)!.joined,
      reviewer: "Đại diện mẫu",
      evaluation: "Đạt" as const,
      evidence: "BB-01",
      evaluated: day,
    },
  };
  assert.throws(() => applyChange(b, id, id, updated, now, b.rev), /quyền/);
  b = write(updated, b);
  assert.equal(scoped(b, id, day)[0].info.standard, undefined);
  b = write(
    {
      kind: "import",
      mode: "update",
      rows: [
        {
          id,
          birthday: "1990-11-01",
          phone: "0900000101",
          emergencyPhone: "0900000102",
          emergencyName: "Thử",
          emailStatus: "Không áp dụng",
          address: "Đà Nẵng",
        },
      ],
    },
    b,
    "",
  );
  for (const item of b.directory!.docs)
    b = write({ kind: "original", item, note: "BN-01" }, b);
  const quality = readiness(
    scoped(b, "hr", day).find((x) => x.id === id)!,
    b.directory!,
    day,
  );
  assert.deepEqual(
    [quality.complete, quality.proof, quality.ready],
    [100, 100, true],
  );
  const official = write(promote, b);
  assert.equal(official.directory!.profiles[id].officialOn, day);
  assert.equal(
    official.directory!.packets?.filter((x) => x.reason === "Chính thức")
      .length,
    4,
  );
  assert.throws(() => write(promote, official));
  assert.throws(
    () => applyChange(official, "hr", id, updated, now, b.rev),
    /thay đổi/,
  );
});
test("Q80 · cảnh báo trùng chuẩn hóa, khôi phục nguyên lô cập nhật đúng phiên", () => {
  const rows = [
    { id, phone: "+84 900000105" },
    { id: "NS017", phone: "0900000105" },
  ];
  const result = checkPeople(book, rows, day, true);
  assert.equal(result.warnings.filter(Boolean).length, 2);
  assert.ok(result.ok);
  const b = write({ kind: "import", mode: "update", rows }, book, "");
  const undo = { kind: "undoUpdate" as const, revision: b.rev };
  const after = write(undo, b, "");
  assert.equal(after.directory!.profiles[id].details?.phone, undefined);
  assert.throws(() => write(undo, after, ""));
  assert.throws(() => write(undo, write({ kind: "print", count: 1 }, b), ""));
});
test("Q80 · thông tin chuẩn không được trùng mã liên kết hoặc chứa dữ liệu hạn chế", () => {
  const b = write({
    kind: "standard",
    values: { account: "ACC-15", attendance: "NS015" },
  });
  assert.throws(
    () =>
      write({ kind: "standard", values: { account: "acc-15" } }, b, "NS016"),
    /đã dùng/,
  );
  assert.throws(() =>
    write({ kind: "standard", values: { evaluated: shiftDay(day, 1) } }),
  );
  assert.throws(() =>
    write({
      kind: "standard",
      values: { account: "AA", bank: "XX" } as { account: string },
    }),
  );
  assert.throws(() => write({ kind: "original", note: "", item: "CCCD" }));
});
test("Q80 · gợi ý CV bỏ qua dữ liệu nhạy cảm, không nhận công thức", () => {
  assert.deepEqual(
    draftFields(
      "Họ tên: Minh An\nĐiện thoại: 0900000101\nNgày sinh: 10/10/1995\nCCCD: 123\nHọc vấn: =5+2",
    ),
    [
      ["name", "Minh An"],
      ["phone", "0900000101"],
      ["birthday", "1995-10-10"],
    ],
  );
});
test("Q80 · thiết bị có số riêng và biên bản trả, không cấp trùng cho hai người", () => {
  const x = {
    kind: "gear" as const,
    value: {
      kind: "Tài sản" as const,
      date: day,
      serial: "SN-1",
      qty: 1,
      item: "Máy thử",
      received: day,
      returned: "",
    },
  };
  const b = write(x),
    i = b.directory!.profiles[id].gear.length - 1;
  assert.throws(() => write(x, b, "NS017"), /sê-ri/);
  const c = write({ kind: "return", index: i, condition: "Tốt" }, b);
  assert.equal(c.directory!.profiles[id].gear[i].condition, "Tốt");
  assert.doesNotThrow(() => write(x, c, "NS017"));
});

test("Q23 · chốt nghỉ việc cần biên nhận và xác nhận khóa, không cho nhập ngày tương lai", () => {
  const base = book.directory!.profiles[id].base;
  let b = write({
    kind: "order",
    value: {
      kind: "Nghỉ việc",
      number: "QD-22",
      signed: day,
      on: day,
      signer: "Đại diện",
      to: base,
      reason: "Theo đơn",
    },
  });
  for (const from of [0, 1, 2])
    b = write({ kind: "stage", from, confirmed: true, exit: true }, b);
  const end = { kind: "stage" as const, from: 3, confirmed: true, exit: true };
  assert.throws(() => write(end, b), /biên nhận/);
  const values = {
    receipt: "BN-17",
    returnedTo: "Quản lý",
    lockedAt: "2026-12-30T08:00",
  };
  assert.throws(() =>
    write(
      { kind: "standard", values: { ...values, lockedAt: "2027-01-01T09:00" } },
      b,
    ),
  );
  const after = write(end, write({ kind: "standard", values }, b));
  assert.equal(after.directory!.profiles[id].exit, 4);
  assert.deepEqual(scoped(after, id, day), []);
});
test("Q80 · nhập riêng dữ liệu chuẩn, không ghi đè phần đã có và không chấp nhận dữ liệu chỉ duyệt tay", () => {
  const cmd = {
    kind: "stageBatch" as const,
    topic: "standard" as const,
    rows: [{ id, site: "Quảng Nam" }],
  };
  const before = write({ kind: "standard", values: { company: "Mẫu" } });
  const draft = write(cmd, before, "");
  const result = write({ kind: "applyBatch", batch: draft.rev }, draft, "");
  assert.deepEqual(result.directory!.profiles[id].standard, {
    site: "Quảng Nam",
    company: "Mẫu",
  });
  assert.throws(() =>
    write({ ...cmd, rows: [{ id, reviewer: "Đầu mối" }] }, book, ""),
  );
  assert.throws(() =>
    write({ ...cmd, rows: [...cmd.rows, ...cmd.rows] }, book, ""),
  );
});
test("Q80 · tách mã chấm công và mã lương, chỉ báo đối chiếu khi có sổ", () => {
  const b = write({
    kind: "standard",
    values: { payroll: "PAY-01", attendance: "CH-02" },
  });
  const people = scoped(b, "hr", day).filter((r) => r.id === id);
  const check = (active: boolean) =>
    dueNotices(
      people,
      b.directory!,
      day,
      new Set(["CH-02"]),
      true,
      new Map([["PAY-01", active]]),
    ).filter((x) => x.kind === "Đấu nối" || x.kind === "Đối chiếu mã");
  assert.equal(check(true).length, 0);
  assert.equal(check(false).length, 1);
});

test("Q96 · phân loại nhãn gần đúng tại máy, bỏ qua tài khoản và liên hệ của người khác", () => {
  assert.deepEqual(
    draftFields(
      "Kinh nghiệm làm viêc: Thi công\nKỹ năng chuyên môn: Lắp đặt\nĐịa chỉ liên hê: Đà Nẵng\nĐiện thoại khẩn cấp: 0900000111\nSố tài khoản: 0000199",
    ),
    [
      ["experience", "Thi công"],
      ["skills", "Lắp đặt"],
      ["address", "Đà Nẵng"],
    ],
  );
});

test("Q80 · không dùng mã mặc định chấm công và lương của người khác", () => {
  for (const key of ["attendance", "payroll"])
    assert.throws(
      () => write({ kind: "standard", values: { [key]: "NS016" } }),
      /đã dùng/,
    );
});
test("Q23 · bảo toàn thông tin khóa tài khoản sau khi chốt bàn giao", () => {
  const b = structuredClone(book);
  const p = b.directory!.profiles[id];
  p.orders.push({
    kind: "Nghỉ việc",
    number: "QD-01",
    signed: day,
    on: day,
    signer: "Mẫu",
    to: p.base,
    reason: "Theo đơn",
  });
  const values = {
    receipt: "BN-01",
    returnedTo: "Mẫu",
    lockedAt: day + "T08:00",
  };
  assert.throws(() =>
    write(
      {
        kind: "standard",
        values: { ...values, lockedAt: "2027-12-30T10:00:00Z" },
      },
      b,
    ),
  );
  p.standard = values;
  p.exit = 4;
  assert.throws(() => write({ kind: "standard", values: {} }, b), /đã chốt/i);
});
