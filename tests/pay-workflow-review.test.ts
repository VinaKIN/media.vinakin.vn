import test from "node:test";
import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { initial } from "../modules/payroll/logic/catalog";
import { apply, project, seedBook } from "../modules/payroll/run/book";
import { session } from "../modules/payroll/run/session";
import type { Role, Action } from "../modules/payroll/run/model";

const now = "2026-12-29T03:00:00.000Z";
function fixture() {
  let book = seedBook(randomUUID);
  const catalog = initial(),
    period = book.periods[0].id;
  const send = (role: Role, command: Action, at = now) =>
    (book = apply(book, role, command, catalog, at, randomUUID));
  const submit = () => {
    send("finance", { op: "calculate", period });
    send("finance", { op: "submit", period });
  };
  function lock() {
    send("hr", { op: "seal", period });
    submit();
    send("director", { op: "approve", period });
    send("finance", { op: "lock", period });
  }
  return {
    send,
    period,
    submit,
    lock,
    catalog,
    get book() {
      return book;
    },
    get cycle() {
      return book.periods[0];
    },
  };
}

for (const path of ["khôi phục", "mở lại công"]) {
  test(
    path + " · dùng hồ sơ hiện tại, giữ nguyên dữ liệu nhập và kỳ khóa",
    () => {
      const f = fixture(),
        { send, period } = f;
      const previous = structuredClone(f.book.periods[1]),
        inputs = structuredClone(f.cycle.inputs);
      const bin = path === "khôi phục";
      if (bin) send("finance", { op: "bin", period });
      else send("hr", { op: "seal", period });
      const old = f.cycle.staff[0].salary;
      send("finance", {
        op: "employee",
        data: { ...f.book.people[0], salary: 41000000 },
      });
      assert.equal(f.cycle.staff[0].salary, old);
      if (bin) send("finance", { op: "bin", period });
      else send("finance", { op: "reopen", period, reason: "Cập nhật hồ sơ" });
      assert.deepEqual(f.cycle.inputs, inputs);
      send("hr", { op: "seal", period });
      send("finance", { op: "calculate", period });
      assert.equal(f.cycle.rows[0].wage, 41000000);
      assert.deepEqual(f.book.periods[1], previous);
    },
  );
}
test("Không khôi phục kỳ chứa nhân viên nghỉ việc và không ghi dở", () => {
  const f = fixture(),
    { send, period } = f;
  send("finance", { op: "bin", period });
  send("finance", {
    op: "employee",
    data: { ...f.book.people[0], active: false },
  });
  const before = structuredClone(f.book);
  assert.throws(() => send("finance", { op: "bin", period }), /NV01/);
  assert.deepEqual(f.book, before);
});
test("Mẫu thu hẹp đối tượng không thể chốt công hoặc tính ngoài phạm vi", () => {
  for (const sealed of [false, true]) {
    const f = fixture(),
      { send, period } = f;
    if (sealed) send("hr", { op: "seal", period });
    send("finance", {
      op: "template",
      data: { ...f.book.templates[0], staff: ["NV01"] },
    });
    assert.throws(
      () =>
        sealed
          ? send("finance", { op: "calculate", period })
          : send("hr", { op: "seal", period }),
      /mẫu/i,
    );
  }
});
test("Kỳ điều chỉnh giữ hồ sơ tại thời điểm khóa và kiểm tra phạm vi mẫu", () => {
  const f = fixture(),
    { send, period } = f;
  f.lock();
  const staff = structuredClone(f.cycle.staff),
    template = f.book.templates[0];
  send("finance", {
    op: "employee",
    data: { ...f.book.people[0], salary: 41000000 },
  });
  const adjust = {
    op: "create",
    month: f.cycle.month,
    seq: 1,
    name: "Điều chỉnh",
    unit: "VinaKIN",
    kind: "Chi tiết",
    template: template.id,
    standard: 26,
    report: true,
    adjusts: period,
  } as const;
  send("finance", { op: "template", data: { ...template, staff: ["NV01"] } });
  assert.throws(() => send("finance", adjust), /mẫu/i);
  send("finance", { op: "template", data: template });
  send("finance", adjust);
  send("finance", { op: "bin", period: f.cycle.id });
  send("finance", { op: "bin", period: f.cycle.id });
  assert.deepEqual(f.cycle.staff, staff);
});

test("Thay đổi ngân sách sau khi trình buộc trả lại và tính lại trước khi duyệt", () => {
  const f = fixture(),
    { send, period } = f;
  send("hr", { op: "seal", period });
  f.submit();
  const limit = f.cycle.limit;
  send("finance", {
    op: "settings",
    data: { ...f.book.settings, budget: limit + 1 },
  });
  assert.throws(() => send("director", { op: "approve", period }), /trả lại/i);
  assert.equal(f.cycle.status, 3);
  send("director", { op: "return", period, reason: "Ngân sách mới" });
  f.submit();
  send("finance", {
    op: "settings",
    data: { ...f.book.settings, logo: !f.book.settings.logo },
  });
  send("director", { op: "approve", period });
  send("finance", { op: "lock", period });
  assert.equal(f.cycle.limit, limit + 1);
});

test("Từ chối giờ hẹn đã qua, chỉ gửi ngay nếu để trống", () => {
  const f = fixture();
  f.lock();
  const a = {
    op: "publish",
    period: f.period,
    people: ["NV01"],
    due: "2026-12-30",
  } as const;
  assert.throws(
    () =>
      f.send("finance", {
        ...a,
        people: [...a.people],
        at: "2026-12-29T02:59:59Z",
      }),
    /giờ hẹn/i,
  );
  assert.equal(f.cycle.slips.length, 0);
  f.send("finance", { ...a, people: [...a.people], at: "" });
  assert.equal(f.cycle.slips[0].state, "Chờ xác nhận");
});
test("Hẹn giao ngày Việt Nam, đúng giây, ẩn phiếu trước giờ gửi", () => {
  const f = fixture(),
    { send, period } = f;
  f.lock();
  const at = "2026-12-29T17:00:00Z";
  assert.throws(
    () =>
      send("finance", {
        op: "publish",
        period,
        people: ["NV01"],
        due: "2026-12-29",
        at,
      }),
    /Hạn xác nhận/,
  );
  send("finance", {
    op: "publish",
    period,
    people: ["NV01"],
    due: "2026-12-30",
    at,
  });
  assert.throws(() =>
    send("finance", { op: "dispatch", period }, "2026-12-29T16:59:59.999Z"),
  );
  assert.ok(!project(f.book, "employee").periods.some((c) => c.id === period));
  send("finance", { op: "dispatch", period }, "2026-12-29T17:00:00.000Z");
  assert.equal(project(f.book, "employee").periods[0].id, period);
  assert.throws(() =>
    send("finance", { op: "dispatch", period }, "2026-12-29T17:00:01Z"),
  );
});

test("Phiếu cá nhân tự khóa lại ở bản trên máy khi hết hạn", async (t) => {
  const book = seedBook(randomUUID);
  book.settings.protect = true;
  const local = {
    getItem: (key: string) =>
      key.includes("period") ? JSON.stringify(book) : null,
  };
  const original = Object.getOwnPropertyDescriptor(globalThis, "localStorage");
  Object.defineProperty(globalThis, "localStorage", {
    value: local,
    configurable: true,
  });
  try {
    let time = Date.parse(now);
    t.mock.method(Date, "now", () => time);
    const api = session("employee", false);
    const opened = await api.unlock(await api.challenge(""));
    assert.ok(opened.book.periods[0].rows.length);
    time += 300001;
    const closed = await api.read();
    assert.ok(!closed.expires);
    assert.equal(closed.book.periods[0].rows.length, 0);
  } finally {
    if (original) Object.defineProperty(globalThis, "localStorage", original);
    else Reflect.deleteProperty(globalThis, "localStorage");
  }
});
test("Tải kỳ thử lại một lần khi 503, không tự gửi lại lệnh ghi hoặc yêu cầu bị từ chối", async (t) => {
  const api = session("finance", true),
    book = seedBook(randomUUID);
  const statuses = [503, 200, 403, 503],
    calls: string[] = [];
  t.mock.method(
    globalThis,
    "fetch",
    async (_url: string, init: RequestInit) => {
      calls.push(init.method ?? "GET");
      const status = statuses.shift();
      return Response.json(
        status === 200 ? { book } : { message: "Tạm dừng" },
        { status },
      );
    },
  );
  assert.deepEqual((await api.read()).book, book);
  await assert.rejects(api.read(), /Tạm dừng/);
  await assert.rejects(
    api.write(book.revision, { op: "calculate", period: book.periods[0].id }),
    /Tạm dừng/,
  );
  assert.deepEqual(calls, ["GET", "GET", "GET", "POST"]);
});
