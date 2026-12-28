import test from "node:test";
import assert from "node:assert/strict";
import { type Row } from "../lib/crm/sales-model";
import {
  initialRegistry,
  blank,
  submit,
  resolveRequest,
} from "../modules/settings/logic/registry";
import {
  assign,
  decidePermit,
  decideVisit,
  findArea,
  managers,
  proposeVisit,
  personalStats,
  regionalStats,
  requestPermit,
  territoryBook,
  territoryStart,
  workFor,
  sellers,
  validPermit,
  type Metric,
} from "../modules/settings/logic/territories";
import { initialBook, ledger } from "../modules/settings/logic/control";
const now = "2026-12-28T08:00:00+07:00",
  start = territoryStart();
const manager = {
  ...blank("user", "TK-QL", "Quản lý mẫu", {
    email: "ql@example.test",
    state: "Hoạt động",
    unit: "VP",
  }),
  roles: ["VT-MANAGER"],
};
const proposed = submit(initialRegistry(), "admin", manager, false, now);
const reg = resolveRequest(proposed, "director", 1, true, now);
const m = managers(reg)[0];
const request = {
  user: m.user,
  role: m.role,
  team: "B1",
  stamp: m.stamp,
  zone: "Trung" as const,
  metrics: ["clients", "sales"] as Metric[],
};
const waiting = requestPermit(start, "admin", reg, request);
const approved = decidePermit(waiting, "director", reg, 1, true);
const customer = {
  id: "KH-00",
  kind: "customer",
  rep: sellers[0].name,
  active: true,
} as Row;
const rows = [
  customer,
  { ...customer, id: "KH-01", rep: sellers[1].name },
  { ...customer, id: "KH-02", rep: sellers[1].name, mergedInto: "KH-01" },
  {
    kind: "order",
    rep: sellers[1].name,
    recorded: "2026-12-01",
    amount: 5000000,
    status: "Đã giao",
    returns: [{ booked: true, amount: 1200000, date: "2026-12-19" }],
  },
  {
    kind: "order",
    rep: sellers[1].name,
    amount: 3000000,
    status: "Đã xác nhận",
  },
  {
    kind: "order",
    rep: sellers[2].name,
    amount: 50000000,
    status: "Đã giao",
    recorded: "2026-12-01",
  },
] as Row[];
test("Phân vùng · 34 tỉnh thành, sổ cũ không tự phát sinh quyền", () => {
  assert.equal(new Set(start.areas.map((v) => v.city)).size, 34);
  assert.equal(ledger.parse(initialBook()).territories, undefined);
  assert.deepEqual(territoryBook.parse(approved), approved);
  assert.equal(managers(proposed).length, 0);
});
test("Chỉ một đầu mối, ưu tiên phường hơn tỉnh, giữ nguyên đầu mối phường khi đổi tỉnh", () => {
  const city = findArea(start.areas, "Hà Nội")!;
  const x = assign(
    start,
    "director",
    { ...city, ward: "Phường Mẫu 1", owner: sellers[3].name },
    0,
  );
  assert.equal(
    findArea(x.areas, city.city, " P. MẪU   1 ")?.owner,
    sellers[3].name,
  );
  assert.equal(findArea(x.areas, city.city, "Mẫu 2")?.owner, city.owner);
  const y = assign(
    x,
    "director",
    { ...city, ward: "Mẫu 1", owner: sellers[0].name },
    1,
  );
  assert.equal(y.areas.length, 35);
  const z = assign(
    y,
    "director",
    { ...city, zone: "Nam", owner: sellers[2].name },
    2,
  );
  assert.equal(findArea(z.areas, city.city, "Mẫu 1")?.owner, sellers[0].name);
  assert.throws(() => assign(x, "manager", city, 1), /Giám đốc/);
  assert.throws(
    () => assign(x, "director", { ...city, owner: sellers[2].name }, 1),
    /thuộc miền/,
  );
  assert.throws(() => assign(x, "director", city, 0), /đã đổi/);
  assert.throws(
    () => assign(x, "director", { ...city, ward: "Phường" }, 1),
    /Nhập tên/,
  );
});
test("Giới hạn từng quản lý, miền, chỉ số, không trả chi tiết hoặc cộng doanh số hai lần", () => {
  assert.throws(
    () => requestPermit(start, "manager", reg, request),
    /Quản trị/,
  );
  assert.throws(() => decidePermit(waiting, "admin", reg, 1, true), /Giám đốc/);
  assert.throws(
    () => requestPermit(waiting, "admin", reg, request),
    /đang chờ/,
  );
  assert.throws(
    () => decidePermit(approved, "director", reg, 1, true),
    /Không còn/,
  );
  assert.deepEqual(
    regionalStats(rows, waiting, reg, "manager", "Trung", m.key),
    {},
  );
  assert.deepEqual(
    regionalStats(rows, approved, reg, "manager", "Trung", m.key),
    { clients: 1, sales: 3800000 },
  );
  assert.deepEqual(
    regionalStats(rows, approved, reg, "manager", "Nam", m.key),
    {},
  );
  assert.deepEqual(
    regionalStats(rows, approved, reg, "manager", "Trung", "SAI"),
    {},
  );
  for (const actor of ["sale", "admin", "warehouse", "finance"] as const)
    assert.deepEqual(
      regionalStats(rows, approved, reg, actor, "Trung", m.key),
      {},
    );
  const changed = assign(
    approved,
    "director",
    { city: "Đà Nẵng", ward: "", zone: "Nam", owner: sellers[2].name },
    approved.version,
  );
  assert.deepEqual(
    regionalStats(rows, changed, reg, "manager", "Trung", m.key),
    { clients: 1, sales: 3800000 },
  );
});
test("Thu hồi, thay vai trò và xung đột quyền chi tiết", () => {
  const revoked = decidePermit(
    requestPermit(approved, "admin", reg, { ...request, metrics: [] }),
    "director",
    reg,
    3,
    true,
  );
  assert.equal(revoked.applied.length, 0);
  const stopped = resolveRequest(
    submit(
      reg,
      "admin",
      { ...manager, data: { ...manager.data, state: "Tạm ngưng" } },
      true,
      now,
    ),
    "director",
    2,
    true,
  );
  assert.equal(validPermit(stopped, approved.applied[0]), false);
  assert.deepEqual(
    regionalStats(rows, approved, stopped, "manager", "Trung", m.key),
    {},
  );
  assert.throws(
    () => decidePermit(waiting, "director", stopped, 1, true),
    /thay đổi/,
  );
  assert.throws(
    () =>
      requestPermit(approved, "admin", reg, {
        ...request,
        zone: "Nam",
        team: "N1",
      }),
    /một đội/,
  );
});
test("Công trình liên miền chỉ chia sẻ phiếu việc sau duyệt và không chuyển khách", () => {
  const job = {
    city: "Đà Nẵng",
    ward: "Mẫu",
    day: "2026-12-29",
    job: "Khảo sát" as const,
  };
  const x = proposeVisit(start, "sale", customer, job);
  assert.deepEqual(workFor(x, sellers[1].name), []);
  assert.throws(() => proposeVisit(x, "sale", customer, job), /Đã có/);
  assert.throws(() => decideVisit(x, "sale", 1, true, customer), /Giám đốc/);
  const y = decideVisit(x, "director", 1, true, customer);
  assert.deepEqual(workFor(y, sellers[1].name), [{ ...job, id: 1 }]);
  assert.deepEqual(workFor(y, sellers[2].name), []);
  assert.equal(customer.rep, sellers[0].name);
  assert.throws(
    () => decideVisit(y, "director", 1, true, customer),
    /không còn/,
  );
  const changed = assign(
    x,
    "director",
    { city: "Đà Nẵng", ward: "", zone: "Nam", owner: sellers[2].name },
    1,
  );
  assert.throws(
    () => decideVisit(changed, "director", 1, true, customer),
    /đổi địa bàn/,
  );
  assert.deepEqual(
    workFor(decideVisit(changed, "director", 1, false), sellers[1].name),
    [],
  );
});

test("Sale chỉ có số cá nhân, quản lý chưa xác định tài khoản không được chọn thay người khác", () => {
  assert.deepEqual(personalStats(rows), {
    clients: 1,
    deals: 0,
    orders: 0,
    sales: 0,
    debt: 0,
  });
  const second = {
    ...blank("user", "TK-QL2", "Quản lý khác", {
      email: "ql2@example.test",
      state: "Hoạt động",
      unit: "VP",
    }),
    roles: ["VT-MANAGER"],
  };
  const two = resolveRequest(
    submit(reg, "admin", second, false, now),
    "director",
    2,
    true,
    now,
  );
  assert.equal(managers(two).length, 2);
  assert.deepEqual(
    regionalStats(rows, approved, two, "manager", "Trung", m.key),
    {},
  );
  assert.deepEqual(
    regionalStats(rows, approved, two, "director", "Trung", m.key),
    { clients: 1, sales: 3800000 },
  );
  assert.deepEqual(
    regionalStats(
      rows,
      approved,
      two,
      "director",
      "Trung",
      managers(two).find((u) => u.user === second.id)!.key,
    ),
    {},
  );
});
