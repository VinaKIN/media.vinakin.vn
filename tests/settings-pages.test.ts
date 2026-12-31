import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";
import { demoNow } from "../lib/group/demo";
import { notices } from "../lib/crm/notices";
import { leadReport } from "../lib/crm/lead-report";
import { reps } from "../lib/crm/presentation";
import { seedAll } from "../lib/crm/sales-seed-web";
import {
  empty,
  list,
  live,
  type Changes,
  type DB,
  type Role,
  type Row,
} from "../lib/crm/sales-model";
import { execute, type Command } from "../lib/crm/sales-store";
import { changed, eventNames } from "../components/crm/SalesUI";
import {
  confirmed,
  debt,
  localDay,
  makeLine,
  plus,
  sum,
} from "../lib/crm/sales-calc";
import { handoffAll, workOf } from "../modules/settings/logic/handoff";
import { powerTable } from "../modules/settings/logic/powers";
import {
  heldOrders,
  holdEnd,
  hotLeads,
  idleClients,
} from "../modules/settings/logic/watch";

const base = seedAll(demoNow),
  today = localDay(demoNow);
function session() {
  let delta: Changes = empty();
  return {
    db: (): DB => live({ ...base, ...delta.rows }),
    delta: () => delta,
    go(role: Role, ...commands: Command[]) {
      for (const c of commands) delta = execute(base, delta, role, c, demoNow);
    },
  };
}
const customer = (id: string, data: Partial<Row> = {}): Command => ({
  id,
  action: "save",
  data: { kind: "customer", name: "Khách " + id, rep: reps[0], ...data },
});

test("N10: gộp Facebook và FB còn một dòng báo cáo, tổng không đổi", () => {
  const s = session();
  s.go(
    "director",
    customer("KH901", { source: "Facebook" }),
    customer("KH902", { source: "FB" }),
    customer("KH903", { source: "FB" }),
    { id: "KH903", action: "toggle", reason: "Đóng cửa hàng" },
  );
  const bySource = (db: DB) => {
    const out = new Map<string, number>();
    for (const c of list(db, "customer"))
      out.set(c.source ?? "", (out.get(c.source ?? "") ?? 0) + 1);
    return out;
  };
  const before = bySource(s.db()),
    money = sum(list(s.db(), "order"), debt),
    lead = leadReport(s.db(), () => true, "2000-01-01", today, "Nguồn");
  assert.equal(before.get("FB"), 2);
  const command: Command = {
    id: "settings",
    action: "relabel",
    include: ["source", "FB", "Facebook"],
    data: { lists: { source: [{ name: "Facebook" }, { name: "Website" }] } },
  };
  assert.throws(() => s.go("sale", command));
  s.go("manager", command);
  const after = bySource(s.db());
  assert.equal(after.get("FB"), undefined);
  // The closed customer moved too: a report never shows the two side by side.
  assert.equal(after.get("Facebook"), before.get("Facebook")! + 2);
  assert.equal(
    sum([...after.values()], (n) => n),
    sum([...before.values()], (n) => n),
  );
  assert.equal(sum(list(s.db(), "order"), debt), money);
  assert.deepEqual(
    leadReport(s.db(), () => true, "2000-01-01", today, "Nguồn").rows.map(
      (r) => r.key,
    ),
    lead.rows.map((r) => r.key).filter((k) => k !== "FB"),
  );
  // Only the word is written down, not the whole record.
  const note = s.delta().log.find((e) => e.action === "relabel")!;
  assert.deepEqual(Object.keys(JSON.parse(note.after)), ["source"]);
});

test("Danh mục: chữ dùng trong tính toán không đổi tên được", () => {
  const s = session();
  assert.throws(
    () =>
      s.go("director", {
        id: "settings",
        action: "relabel",
        include: ["legal", "Cá nhân", "Người lẻ"],
        data: { lists: { legal: [{ name: "Người lẻ" }] } },
      }),
    /không đổi tên/,
  );
});

test("Giữ hàng: đơn xác nhận giữ hạn cũ khi đổi luật", () => {
  const s = session(),
    goods = base["SP-05"];
  s.go("director", {
    id: "settings",
    action: "save",
    data: { holds: { days: 9, ranks: [0, 0, 0] } },
  } as Command);
  // Someone who has bought before may order without a quote.
  const client = list(base, "order").find(
    (o) => confirmed(o) && !debt(o) && base[o.customer!].active,
  )!.customer!;
  s.go(
    "director",
    {
      id: client,
      action: "save",
      data: { kind: "customer", credit: 1e12 },
    } as Command,
  );
  s.go("manager",
    {
      id: "DH901",
      action: "save",
      data: {
        kind: "order",
        name: "Đơn thử",
        customer: client,
        lines: [makeLine(goods, 1, today)],
        warehouse: "Hà Nội",
        address: "Số 1",
        receiver: "Anh A",
        due: plus(today, 30),
      },
    } as Command,
  );
  s.go("manager", { id: "DH901", action: "confirm" });
  if (s.db().DH901.status === "Chờ duyệt")
    s.go("manager", { id: "DH901", action: "approve" });
  const until = s.db().DH901.holdUntil;
  assert.equal(until, plus(today, 9));
  s.go("director", {
    id: "settings",
    action: "save",
    data: { holds: { days: 2, ranks: [0, 0, 0] } },
  } as Command);
  assert.equal(s.db().DH901.holdUntil, until);
  assert.equal(holdEnd(s.db(), s.db().DH901, today, today), plus(today, 2));
  assert.ok(
    heldOrders(s.db(), today).some(
      (x) => x.order.id === "DH901" && x.left === 9,
    ),
  );
});

test("Nhắc việc: tắt nhóm nào thì nhóm đó thôi nhắc, nhắc trước đổi số mục", () => {
  const db = live(base),
    all = notices(db, "director", today, demoNow),
    group = all[0].group,
    rest = notices(db, "director", today, demoNow, { off: [group], ahead: {} });
  assert.ok(rest.every((x) => x.group !== group));
  assert.equal(rest.length, all.filter((x) => x.group !== group).length);
  const due = (days: number) =>
    notices(db, "director", today, demoNow, {
      off: [],
      ahead: { "Đơn đến hạn thu": days },
    }).filter((x) => x.group === "Đơn đến hạn thu").length;
  assert.ok(due(60) >= due(0));
  assert.ok(due(60) > 0);
});

test("Bàn giao: người nghỉ không còn hồ sơ mở nào, đơn đã xác nhận giữ người bán", () => {
  const s = session(),
    [from, to] = reps,
    sold = list(s.db(), "order").filter(
      (o) => o.rep === from && !["Nháp", "Trả lại"].includes(o.status),
    ),
    before = workOf(s.db(), from),
    got = workOf(s.db(), to);
  assert.ok(before.clients.length && before.deals.length);
  const commands = handoffAll(s.db(), from, to, "Nghỉ việc");
  assert.throws(() => s.go("sale", commands[0]));
  s.go("manager", ...commands);
  const left = workOf(s.db(), from),
    now = workOf(s.db(), to);
  for (const key of ["clients", "leads", "deals", "tasks", "quotes"] as const) {
    assert.equal(left[key].length, 0, key);
    assert.equal(now[key].length, before[key].length + got[key].length, key);
  }
  for (const o of sold) assert.equal(s.db()[o.id].rep, from);
});

test("Bảng quyền lấy từ mã, khớp luật đang chạy", () => {
  const rows = powerTable(base, demoNow),
    cell = (name: string) => rows.find((r) => r.name === name)!.cells;
  assert.deepEqual(cell("Xem khách hàng, liên hệ"), {
    director: "Toàn bộ",
    manager: "Toàn bộ",
    sale: "Của mình",
  });
  const only = (name: string, ...who: string[]) =>
    assert.deepEqual(
      Object.entries(cell(name))
        .filter(([, v]) => v === "Có")
        .map(([k]) => k),
      who,
      name,
    );
  only("Sửa hồ sơ mình phụ trách", "director", "manager", "sale");
  only("Sửa hồ sơ của người khác", "director", "manager");
  only("Giao người phụ trách, bàn giao", "director", "manager");
  only("Danh mục, chia khách, chấm điểm", "director", "manager");
  only("Ngưỡng duyệt, mục tiêu, bước bán, mẫu in", "director");
  only("Xóa vĩnh viễn", "director");
  only("Lập phiếu kho", "manager");
  assert.match(cell("Nhập từ Excel").sale, /Khách hàng/);
  assert.doesNotMatch(cell("Nhập từ Excel").sale, /Đơn hàng|Tồn/);
});

test("Khách lâu không chăm sóc: khách mới tạo chưa tính, đổi số ngày thì đổi danh sách", () => {
  const s = session();
  s.go("director", customer("KH901"));
  const few = idleClients(s.db(), today, 3650),
    many = idleClients(s.db(), today, 1);
  assert.equal(few.length, 0);
  assert.ok(many.length > 0);
  assert.ok(!many.some((x) => x.row.id === "KH901"));
  assert.ok(many.every((x, i) => !i || many[i - 1].since >= x.since));
});

test("Gợi ý tiềm năng nóng: theo điểm ở Thiết lập, bỏ người đã liên hệ và người rút đồng ý", () => {
  const s = session(),
    id = "TN-901";
  s.go("director", {
    id: "settings",
    action: "save",
    data: {
      scoring: {
        rules: [
          {
            id: "p",
            name: "Có điện thoại",
            field: "phone",
            test: "has",
            points: 10,
          },
        ],
        hot: 10,
        warm: 5,
      },
    },
  });
  s.go("director", {
    id,
    action: "save",
    data: {
      kind: "lead",
      name: "Khách nóng",
      phone: "0900 000 977",
      rep: reps[0],
    },
  });
  const db = s.db(),
    has = (row: Partial<Row>) =>
      hotLeads({ ...db, [id]: { ...db[id], ...row } }).some(
        (x) => x.lead.id === id,
      );
  assert.ok(has({}));
  assert.ok(!has({ status: "Đang liên hệ" }));
  assert.ok(!has({ phone: "" }));
  const no = { at: demoNow, by: "Khách", granted: false };
  assert.ok(
    !has({
      consents: [{ ...no, purpose: "contact" }] as unknown as Row["consents"],
    }),
  );
});

test("Nhật ký không hiện tên thao tác bằng tiếng Anh", () => {
  const store = readFileSync("lib/crm/sales-store.ts", "utf8"),
    [, type] = /export type Action =([\s\S]*?);/.exec(store)!,
    actions = [...type.matchAll(/"(\w+)"/g)].map((x) => x[1]);
  assert.ok(actions.length > 40);
  assert.deepEqual(
    actions.filter((a) => !eventNames[a]),
    [],
  );
});

test("Nhật ký danh mục nói rõ giá trị nào thêm, bỏ, ẩn", () => {
  const word = (name: string, off = false) => (off ? { name, off } : { name }),
    say = (was: object[], now: object[]) =>
      changed(
        JSON.stringify({ lists: { source: was } }),
        JSON.stringify({ lists: { source: now } }),
      );
  assert.deepEqual(
    say(
      [word("Website"), word("FB"), word("Zalo")],
      [word("Website"), word("Zalo", true), word("TikTok")],
    ),
    ["Nguồn khách: thêm TikTok; bỏ FB; ẩn Zalo"],
  );
  assert.deepEqual(
    say([word("Website"), word("Zalo")], [word("Zalo"), word("Website")]),
    ["Nguồn khách: đổi thứ tự"],
  );
});

test("Hạn chăm sóc: Giám đốc và QLKD sửa, Sale và Đại lý bị từ chối", () => {
  const save = (data: Partial<Row>, date?: string): Command => ({
    id: "settings",
    action: "save",
    data,
    date,
  });
  const service = { respond: 2, resolve: 4 };
  for (const role of ["director", "manager"] as const) {
    const s = session();
    s.go(role, save({ service }));
    assert.deepEqual(s.db().settings.service, service);
    assert.equal(s.db().settings.stamps?.service?.by, role);
  }
  for (const role of ["sale", "dealer"] as const)
    assert.throws(() => session().go(role, save({ service })), role);
  const row = powerTable(base, demoNow).find((r) => r.name === "Hạn chăm sóc");
  assert.deepEqual(row?.cells, {
    director: "Có",
    manager: "Có",
    sale: "Không",
  });
});

test("Mở hạn chăm sóc cho QLKD không mở kèm mục nào khác", () => {
  const now = base.settings,
    service = { respond: 2, resolve: 4 };
  const closed: Partial<Row>[] = [
    { limits: { manager: 1, director: 2 } },
    { creditTier: { over: 12, late: 40 } },
    { goals: now.goals },
    { repGoals: now.repGoals },
    { tiers: now.tiers },
    { odds: now.odds },
    { deadlines: now.deadlines },
    { idle: 30 },
  ];
  for (const data of closed) {
    const name = Object.keys(data).join();
    for (const sent of [data, { service, ...data }, { ...data, service }])
      assert.throws(
        () =>
          session().go("manager", {
            id: "settings",
            action: "save",
            data: sent,
          }),
        /Chỉ Giám đốc/,
        name,
      );
  }
});
