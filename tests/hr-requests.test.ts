import test from "node:test";
import assert from "node:assert/strict";
import type { Book, Command, Form, Kind } from "../modules/hr/types";
import { sample } from "../modules/hr/logic/sample";
import { transition, sampleLimit } from "../modules/hr/logic/commands";
import {
  names,
  canSign,
  lateApproval,
  waitingFor,
  workday,
  leaveBalance,
} from "../modules/hr/logic/calendar";
import {
  defaultRequests,
  ruleFor,
  type RequestRule,
  type RequestOptions,
} from "../modules/hr/request-options";

const d = "2026-12-21",
  at = d + "T09:00:00+07:00",
  later = d + "T13:00:00+07:00";
const { employee, manager, hr, accountant, director } = names;
function data() {
  const b = sample(d);
  b.forms = [];
  b.jobs = [];
  b.punches = [];
  return b;
}
function apply(b: Book, c: Command, actor = hr) {
  return transition(b, c, { actor, at, rev: b.rev, op: "req" + b.rev });
}
function setup(
  b: Book,
  kind: Kind,
  opts: Partial<RequestRule> = {},
  limits: Partial<RequestOptions> = {},
  unit = "",
) {
  const o = { ...defaultRequests(), ...limits };
  o.rules = [{ ...ruleFor(o, kind), ...opts }];
  return apply(b, {
    action: "regulation",
    section: "requests",
    policy: b.policy,
    unit,
    from: d,
    requests: o,
  });
}
const seed = sample(d).forms[0];
function submit(b: Book, values: Partial<Form> = {}, actor = employee) {
  return apply(
    b,
    {
      action: "request",
      form: {
        ...seed,
        id: "TEST",
        employee: actor,
        kind: "NGHI_PHEP",
        from: d,
        to: d,
        half: "Cả ngày",
        reason: "Dữ liệu mẫu",
        amount: 0,
        advance: 0,
        project: "",
        ...values,
      },
    },
    actor,
  );
}
const approve: Command = { action: "approve", id: "TEST", note: "Đã kiểm" };
const custom: RequestRule["steps"][number] = {
  name: "Đối chiếu",
  target: "role",
  role: "hr",
  person: "",
  hours: 4,
  by: "employee",
  minDays: 1,
  minAmount: null,
  escalate: false,
};
test("Q75 · đơn công tác mới đổi ngưỡng 5 triệu, đơn lưu giữ đường duyệt cũ", () => {
  for (const amount of [4999999, 5000000, 5000001]) {
    const b = submit(data(), { kind: "CONG_TAC", project: "CT-01", amount });
    assert.deepEqual(
      b.forms[0].steps,
      amount < 5000000 ? ["manager"] : ["manager", "accountant", "director"],
    );
    if (amount === 5000000) {
      const old = structuredClone(b);
      old.forms[0].steps = ["manager"];
      old.forms[0].flow = undefined;
      assert.equal(apply(old, approve, manager).forms[0].status, "Đã duyệt");
      const first = apply(b, approve, manager);
      assert.throws(() => apply(first, approve, director));
      assert.equal(apply(apply(first, approve, accountant), approve, director).forms[0].status, "Đã duyệt");
    }
  }
});
test("2E · lập hộ cần quyền, lưu người thực hiện, phản đối nhả phần giữ đúng một lần", () => {
  const b = data();
  assert.throws(() => submit(b, { employee }, hr), /quyền lập hộ/);
  const enabled = setup(b, "NGHI_PHEP", { proxies: [hr] });
  assert.throws(() => submit(enabled, { employee }, manager), /quyền lập hộ/);
  const n = submit(enabled, { employee, filedBy: director }, hr);
  assert.equal(n.forms[0].filedBy, hr);
  assert.equal(leaveBalance(n, employee, 2026).held, 1);
  assert.equal(leaveBalance(n, hr, 2026).held, 0);
  const dissent: Command = { action: "objectProxy", note: "Không yêu cầu nghỉ", id: "TEST" };
  assert.throws(() => apply(n, dissent, hr));
  const next = apply(n, dissent, employee);
  assert.equal(next.forms[0].status, "Đã rút");
  assert.equal(leaveBalance(next, employee, 2026).held, 0);
  assert.throws(() => apply(next, dissent, employee));
  const same = submit(setup(data(), "NGHI_PHEP", { proxies: [manager] }), { employee }, manager);
  assert.equal(same.forms[0].flow?.[0].blocked, true);
  assert.throws(() => apply(same, approve, manager));
  assert.throws(() => apply(same, approve, hr));
});
test("2E · số ngày chỉnh có lý do, không né ngưỡng nghỉ ba ngày, nghỉ bù tính phút thực", () => {
  const edit = { to: "2026-12-23", dayOverride: 1.5, overrideReason: "Nghỉ theo lịch được điều chỉnh" };
  assert.throws(() => submit(data(), edit), /Chưa cho phép/);
  const b = setup(data(), "NGHI_PHEP", { adjust: true });
  assert.throws(() => submit(b, { ...edit, overrideReason: " " }), /lý do/);
  assert.throws(() => submit(b, { ...edit, dayOverride: 4 }), /phạm vi/);
  const n = submit(b, edit);
  assert.deepEqual(n.forms[0].steps, ["manager", "director"]);
  assert.equal(leaveBalance(n, employee, 2026).held, 1.5);
  const ok = apply(apply(n, approve, manager), approve, director);
  assert.equal(leaveBalance(ok, employee, 2026).used, 1.5);
  assert.throws(
    () => submit(setup(data(), "BU", { adjust: true }), { ...edit, kind: "BU" }),
    /Chưa cho phép/,
  );
});
test("2E · yêu cầu thu hồi giữ nguyên số công, quản lý duyệt mới trả quỹ, chặn kỳ khóa", () => {
  const command: Command = { action: "requestRecall", id: "TEST", note: "Đổi lịch công trình" };
  const ok: Command = { action: "acceptRecall", id: "TEST", note: "Đã đối chiếu" };
  assert.throws(() => apply(apply(submit(data()), approve, manager), command, employee), /Chưa bật/);
  const b = apply(submit(setup(data(), "NGHI_PHEP", { reverse: true })), approve, manager);
  assert.throws(() => apply(b, { ...command, note: " " }, employee), /lý do/);
  const n = apply(b, command, employee);
  assert.equal(n.forms[0].status, "Đã duyệt");
  assert.equal(leaveBalance(n, employee, 2026).used, 1);
  assert.throws(() => apply(n, ok, employee));
  assert.throws(() => apply(n, ok, hr));
  assert.throws(() => apply(n, command, employee));
  assert.equal(apply(n, { ...ok, action: "denyRecall" }, manager).forms[0].status, "Đã duyệt");
  const locked = structuredClone(n);
  locked.periods["2026-12"] = { locked: at } as Book["periods"][string];
  assert.throws(() => apply(locked, ok, manager), /khóa/);
  const next = apply(n, ok, manager);
  assert.equal(next.forms[0].status, "Đã rút");
  assert.equal(leaveBalance(next, employee, 2026).used, 0);
  assert.deepEqual(
    next.ledger?.filter((x) => x.request === "TEST").map((x) => x.reason),
    ["hold", "release", "used", "reverse"],
  );
  assert.throws(() => apply(next, ok, manager));
});
test("2E · Nhân sự điều phối bước thiếu người, không thể tự nhận hay bỏ cấp bắt buộc", () => {
  const b = setup(data(), "NGHI_PHEP", { steps: [{ ...custom, target: "person", person: employee }] });
  const n = apply(submit(b), approve, manager);
  const fix: Command = {
    action: "assignReviewer",
    id: "TEST",
    person: director,
    note: "Chuyển người duyệt đủ điều kiện",
  };
  assert.throws(() => apply(n, { ...fix, person: hr }, hr));
  assert.throws(() => apply(n, fix, manager));
  const next = apply(n, fix, hr);
  assert.equal(next.forms[0].status, "Chờ duyệt");
  assert.throws(() => apply(next, approve, hr));
  assert.equal(apply(next, approve, director).forms[0].status, "Đã duyệt");
  const owner = submit(setup(data(), "NGHI_PHEP", { proxies: [manager] }), { employee }, manager);
  assert.throws(() => apply(owner, fix, hr), /bắt buộc/);
});
test("2E · Q74 giữ quản lý, ba ngày thêm Giám đốc, đơn trưởng bộ phận chuyển cấp", () => {
  const b = data();
  assert.deepEqual(submit(b).forms[0].steps, ["manager"]);
  assert.deepEqual(submit(b, { to: "2026-12-23" }).forms[0].steps, ["manager", "director"]);
  assert.deepEqual(submit(b, {}, manager).forms[0].steps, ["director"]);
});
test("2E · công tác trước, tại và trên ngưỡng. Đường duyệt giữ nguyên khi sửa quy định", () => {
  const b = data();
  for (const amount of [sampleLimit - 1, sampleLimit, sampleLimit + 1]) {
    const n = submit(b, { kind: "CONG_TAC", amount, project: "CT-01" });
    assert.deepEqual(
      n.forms[0].steps,
      amount < sampleLimit ? ["manager"] : ["manager", "accountant", "director"],
    );
    const changed = setup(n, "CONG_TAC", { enabled: false });
    assert.deepEqual(changed.forms[0].flow, n.forms[0].flow);
    assert.throws(() => apply(changed, approve, accountant));
    assert.equal(apply(changed, approve, manager).forms[0].step, 1);
  }
});
test("2E · bước bổ sung có điều kiện, quá hạn chỉ nhắc và không tự duyệt", () => {
  const n = submit(setup(data(), "NGHI_PHEP", { steps: [custom] }));
  assert.throws(() => apply(n, approve, employee));
  assert.throws(() => apply(n, approve, hr));
  const next = apply(n, approve, manager);
  const f = next.forms[0];
  assert.equal(f.status, "Chờ duyệt");
  assert.ok(lateApproval(f, later));
  assert.equal(waitingFor(f, later), "hr");
  assert.equal(apply(next, approve, hr).forms[0].status, "Đã duyệt");
  assert.deepEqual(
    submit(setup(data(), "NGHI_PHEP", { steps: [{ ...custom, minDays: 2 }] })).forms[0].steps,
    ["manager"],
  );
});
test("2E · thiếu trưởng đơn vị hoặc trùng người lập thì chờ điều phối, không bỏ bước", () => {
  for (const target of ["unit", "person"] as const) {
    const b = setup(data(), "NGHI_PHEP", { steps: [{ ...custom, target, person: employee }] });
    const n = apply(submit(b), approve, manager);
    const f = n.forms[0];
    assert.equal(waitingFor(f, later), "hr");
    assert.ok(f.warnings?.length);
    for (const id of Object.values(names)) assert.equal(canSign(f, id, later), false);
    assert.throws(() => apply(n, approve, hr));
  }
});
test("2E · chỉ định một nhân viên thường không tự cấp quyền duyệt", () => {
  const other = data().employees.find((p) => p.active && !Object.values(names).includes(p.id))!;
  assert.ok(other);
  const b = setup(data(), "NGHI_PHEP", { steps: [{ ...custom, target: "person", person: other.id }] });
  const n = apply(submit(b), approve, manager);
  const f = n.forms[0];
  assert.equal(f.flow?.[1].blocked, true);
  assert.equal(waitingFor(f, at), "hr");
  assert.throws(() => apply(n, approve, other.id));
  f.flow![1].blocked = false;
  assert.equal(canSign(f, other.id, at), false);
  assert.throws(() => apply(n, approve, other.id));
});
test("2E · ủy quyền có ngày và loại, không bỏ hai cấp", () => {
  const b = apply(data(), { action: "cover", period: { from: d, to: d, kinds: ["NGHI_PHEP"] } }, manager);
  assert.ok(canSign(submit(b).forms[0], director, at, b.cover));
  assert.equal(canSign(submit(b, { kind: "NGHI_KHONG_LUONG" }).forms[0], director, at, b.cover), false);
  assert.equal(canSign(submit(b, { to: "2026-12-23" }).forms[0], director, at, b.cover), false);
});
test("2E · hạn nộp, số phút và số lần trễ sớm tính cả đơn chờ", () => {
  const late: Partial<Form> = { kind: "DI_TRE", start: "08:00", end: "08:08" };
  const b = setup(data(), "DI_TRE", {}, { minutes: 10 });
  const n = submit(b, late);
  assert.throws(() => submit(n, { ...late, id: "NEXT", from: "2026-12-22", to: "2026-12-22" }), /10 phút/);
  assert.throws(() => submit(setup(data(), "DI_TRE", { before: 1 }), late), /trước/);
  assert.throws(
    () => submit(setup(data(), "DI_TRE", { after: 0 }), { ...late, from: "2026-12-18", to: "2026-12-18" }),
    /nộp bù/,
  );
  assert.throws(() => submit(setup(data(), "DI_TRE", { enabled: false }, {}, "VP"), late), /ngừng/);
});
test("2E · trường bổ sung bắt buộc, sai chứng từ và không cho hơn 10 trường", () => {
  const field = { label: "Mã hạng mục", initial: "", required: true, visible: true };
  const n = setup(data(), "NGHI_PHEP", { fields: [field] });
  assert.throws(() => submit(n), /Mã hạng mục/);
  assert.equal(
    submit(n, { fields: [{ label: "Mã hạng mục", value: "CT-01" }] }).forms[0].fields?.[0].value,
    "CT-01",
  );
  assert.throws(() => setup(data(), "NGHI_PHEP", { fields: Array(11).fill(field) }));
  assert.throws(
    () => submit(setup(data(), "NGHI_PHEP", { proof: "required" }), { proof: "", attachments: [] }),
    /chứng từ/,
  );
});
test("2E · không lương khi còn phép có thể nhắc hoặc chặn", () => {
  const info = { kind: "NGHI_KHONG_LUONG" } as const;
  const n = submit(setup(data(), info.kind, {}, { unpaid: "warn" }), info);
  assert.equal(n.forms[0].warnings?.length, 1);
  assert.throws(() => submit(setup(data(), info.kind, {}, { unpaid: "deny" }), info), /Còn phép/);
});
test("2E · nghỉ ca 7 giờ, giữ phép 0,875 hoặc 1 ngày, không sinh cảnh báo đổi ca", () => {
  const db = data();
  db.shifts[0].end = "16:30";
  for (const convert of ["shift", "eight"] as const) {
    const n = submit(setup(db, "NGHI_PHEP", {}, { convert }));
    const qty = convert === "eight" ? 0.875 : 1;
    assert.equal(n.forms[0].days, qty);
    assert.equal(leaveBalance(n, employee, 2026).held, qty);
    const result = apply(n, approve, manager);
    assert.equal(leaveBalance(result, employee, 2026).used, qty);
    assert.ok(!workday(result, result.employees[0], d, d).warnings.some((w) => w.includes("đổi ca")));
  }
});
