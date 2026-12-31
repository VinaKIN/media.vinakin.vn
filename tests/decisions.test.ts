// Rules set by the owner's decisions. The thresholds here are sample numbers.
import assert from "node:assert/strict";
import test from "node:test";
import { creditTurn, myTurn, releaseTurn } from "../lib/crm/after-view";
import { defaultTiers, brandsOf } from "../lib/crm/dealers";
import { notices } from "../lib/crm/notices";
import {
  approvals,
  inventory,
  localDay,
  makeLine,
  plus,
  quoteDays,
  totals,
} from "../lib/crm/sales-calc";
import { creditReviewer, exposure, released } from "../lib/crm/sales-links";
import {
  empty,
  list,
  rankScopes,
  salesBrands,
  stockRooms,
  type DB,
  type Row,
} from "../lib/crm/sales-model";
import { seed } from "../lib/crm/sales-seed";
import { execute, loadChanges, type Command } from "../lib/crm/sales-store";
import { demoNow } from "../lib/group/demo";
import { responseDeadline } from "../lib/web/rules";

const base = seed(demoNow),
  today = localDay(demoNow),
  M = 1e6,
  customer = "KH-101",
  id = "DH-Q";
function session(initial: DB = base) {
  let delta = empty();
  return {
    go(
      role: Parameters<typeof execute>[2],
      action: Command["action"],
      extra: Partial<Command> = {},
      target = id,
    ) {
      delta = execute(
        initial,
        delta,
        role,
        { id: target, action, ...extra },
        demoNow,
      );
    },
    read: (): DB => ({ ...initial, ...delta.rows }),
    delta: () => delta,
  };
}
const fields = {
  kind: "order",
  customer,
  lines: [makeLine(base["SP-04"], 2, today)],
  warehouse: "Hà Nội",
  receiver: "A",
  address: "HN",
  due: plus(today, 5),
} satisfies Partial<Row>;
// Without the orders of one customer, so a case sets its debt exactly.
const clean: DB = Object.fromEntries(
  Object.entries(base).filter(
    ([, r]) => r.kind !== "order" || r.customer !== customer,
  ),
);
// One order of 100 million, due a number of days from today and never paid.
const owed = (due: number): Row => ({
  ...base["ĐH-1201"],
  customer,
  discount: 0,
  payments: [],
  schedule: undefined,
  due: plus(today, due),
  lines: [{ ...makeLine(base["SP-34"], 1, today), vat: 0, price: 100 * M }],
});
function confirmed(db = base) {
  const s = session(db);
  s.go("sale", "save", { data: fields });
  s.go("sale", "confirm");
  return s;
}

test("Q60: stock leaves only after the seller asks and accounting agrees", () => {
  const s = confirmed(),
    held = inventory(s.read())("SP-04").actual;
  for (const [action, extra] of [
    ["dispatch", {}],
    ["ship", { index: 0, qty: 1 }],
  ] as const)
    assert.throws(() => s.go("warehouse", action, extra), /Kế toán duyệt xuất/);
  assert.throws(() => s.go("finance", "release"));
  assert.throws(() => s.go("director", "askRelease"));
  s.go("sale", "askRelease");
  assert.throws(() => s.go("sale", "askRelease"));
  for (const role of ["sale", "manager"] as const)
    assert.throws(() => s.go(role, "release"), /Kế toán/);
  assert.ok(releaseTurn(s.read(), s.read()[id], "finance", today));
  assert.ok(myTurn(s.read(), "finance", today).some((r) => r.id === id));
  assert.ok(!myTurn(s.read(), "manager", today).some((r) => r.id === id));
  assert.ok(!notices(s.read(), "director", today).some(n => n.record.id === id && /Duyệt xuất kho/.test(n.title)));
  assert.throws(() => s.go("finance", "holdRelease"));
  s.go("finance", "holdRelease", { reason: "Chưa rõ địa chỉ" });
  assert.ok(!released(s.read()[id]));
  s.go("sale", "askRelease");
  s.go("finance", "release");
  assert.throws(() => s.go("finance", "release"));
  assert.equal(inventory(s.read())("SP-04").actual, held);
  s.go("warehouse", "dispatch");
  s.go("warehouse", "ship", { index: 0, qty: 1 });
  s.go("warehouse", "ship", { index: 0, qty: 1 });
  assert.equal(s.read()[id].status, "Đã giao");
  assert.ok(loadChanges(JSON.stringify(s.delta())));
});

test("Q60, Q61: debt that got worse after confirming stops the release", () => {
  const s = confirmed(),
    late = owed(-1);
  s.go("sale", "askRelease");
  const x = session({ ...s.read(), [late.id]: late });
  assert.throws(() => x.go("finance", "release"), /ngoại lệ/);
  assert.ok(creditTurn(x.read(), x.read()[id], "manager", today));
  assert.ok(!releaseTurn(x.read(), x.read()[id], "finance", today));
  x.go("manager", "approveCredit", { reason: "Khách hẹn trả" });
  x.go("finance", "release");
  assert.ok(released(x.read()[id]));
});

test("Q61: the level depends on how far over and how long overdue", () => {
  const tier = { over: 10, late: 30 };
  const at = (projected: number, late = 0, creditTier?: typeof tier) => {
    const old = owed(-late),
      db: DB = {
        ...clean,
        [customer]: { ...base[customer], credit: 500 * M },
        [old.id]: old,
        settings: { ...base.settings, creditTier },
      };
    const x = exposure(db, customer, projected * M - 100 * M, today);
    assert.equal(x.projected, projected * M);
    return x.required ? x.level : undefined;
  };
  assert.deepEqual(
    [500, 501, 550, 551].map((n) => at(n, 0, tier)),
    [undefined, "manager", "manager", "director"],
  );
  assert.deepEqual(
    [1, 30, 31].map((n) => at(200, n, tier)),
    ["manager", "manager", "director"],
  );
  // Without thresholds nobody below the director may decide.
  assert.equal(at(501), "director");
});

test("Q61: a manager cannot decide what belongs to the director", () => {
  const s = session({
    ...base,
    [customer]: { ...base[customer], credit: 1 },
  });
  s.go("sale", "save", { data: fields });
  assert.equal(creditReviewer(s.read(), s.read()[id], today), "director");
  assert.throws(() => s.go("manager", "approveCredit", { reason: "Gấp" }));
  s.go("director", "approveCredit", { reason: "Khách lâu năm" });
  s.go("sale", "confirm");
});

test("Q61: only the director sets the thresholds", () => {
  const s = session(),
    data = { creditTier: { over: 12, late: 40 } };
  assert.throws(() => s.go("manager", "save", { data }, "settings"));
  s.go("director", "save", { data }, "settings");
  assert.deepEqual(s.read().settings.creditTier, data.creditTier);
});

test("Q30: sales are booked once, and only when everything is delivered", () => {
  const s = confirmed();
  s.go("sale", "askRelease");
  s.go("finance", "release");
  s.go("warehouse", "ship", { index: 0, qty: 1 });
  assert.equal(s.read()[id].status, "Giao một phần");
  assert.throws(() => s.go("sale", "request"), /giao đủ/);
  const early = session({
    ...s.read(),
    [id]: { ...s.read()[id], recognition: "Đề nghị ghi", requested: "sale" },
  });
  assert.throws(() => early.go("manager", "record"), /giao đủ/);
  assert.ok(!myTurn(early.read(), "manager", today).some((r) => r.id === id));
  s.go("warehouse", "ship", { index: 0, qty: 1 });
  s.go("sale", "request");
  s.go("manager", "record");
  assert.equal(s.read()[id].recorded, today);
  assert.throws(() => s.go("manager", "record"));
});

test("Q34: a cut of exactly the limit stays within it after rounding", () => {
  const limits = { manager: 4, director: 9 };
  for (const [cut, last] of [
    [4, undefined],
    [4.01, "manager"],
    [9, "manager"],
    [9.01, "director"],
  ] as const)
    for (const price of [333_333, 1_234_567, 2 * M]) {
      const line = { ...makeLine(base["SP-04"], 3, today), price, list: price };
      assert.equal(
        approvals(totals([{ ...line, base: price }], cut).rate, limits).at(-1),
        last,
        cut + "% " + price,
      );
    }
});

test("Q38: a quote holds for 15 days, a new version starts again", () => {
  assert.equal(quoteDays, 15);
  const s = session(),
    data = {
      kind: "quote" as const,
      customer,
      deal: "CH-251",
      lines: fields.lines,
    };
  assert.throws(
    () =>
      s.go(
        "sale",
        "save",
        { data: { ...data, until: plus(today, 16) } },
        "BG-Q",
      ),
    /15 ngày/,
  );
  s.go("sale", "save", { data: { ...data, until: plus(today, 15) } }, "BG-Q");
  const sent = session({
    ...s.read(),
    "BG-Q": {
      ...s.read()["BG-Q"],
      series: "BG-Q",
      status: "Đã gửi",
      until: plus(today, -1),
    },
  });
  assert.throws(() => sent.go("sale", "agree", {}, "BG-Q"), /hết hiệu lực/);
  sent.go("sale", "version", {}, "BG-Q");
  const next = list(sent.read(), "quote").find((q) => q.id === "BG-Q~2")!;
  assert.equal(next.until, plus(today, 15));
});

test("Q04: Đà Nẵng is a showroom, nothing new is kept or sent from there", () => {
  assert.deepEqual(stockRooms, ["Hà Nội", "TP.HCM"]);
  const s = session();
  s.go("sale", "save", { data: { ...fields, warehouse: "Đà Nẵng" } });
  assert.throws(() => s.go("sale", "confirm"), /kho/);
  let n = 0;
  const move = (warehouse: string, to?: string) => () =>
    s.go(
      "manager",
      "save",
      {
        data: {
          kind: "movement",
          sku: "SP-04",
          warehouse,
          to,
          qty: to ? -1 : 1,
          note: "Thử",
        },
      },
      "PK-Q" + ++n,
    );
  assert.throws(move("Đà Nẵng"), /kho/);
  assert.throws(move("Hà Nội", "Đà Nẵng"), /kho chuyển/);
  // What is still written there can be moved out.
  move("Đà Nẵng", "Hà Nội")();
});

test("Q37: dealer ranks are worked out brand by brand", () => {
  assert.equal(defaultTiers.scope, rankScopes[1]);
  assert.deepEqual(brandsOf(base), salesBrands);
  const s = session();
  assert.throws(() =>
    s.go(
      "director",
      "save",
      { data: { tiers: { ...defaultTiers, scope: rankScopes[0] } } },
      "settings",
    ),
  );
});

test("Q70: Saturday ends at noon", () => {
  const vn = (t: string) => new Date(t + "+07:00");
  assert.deepEqual(
    responseDeadline(vn("2026-12-26T11:50:00"), 30),
    vn("2026-12-28T08:20:00"),
  );
  assert.deepEqual(
    responseDeadline(vn("2026-12-26T15:00:00"), 30),
    vn("2026-12-28T08:30:00"),
  );
  assert.deepEqual(
    responseDeadline(vn("2026-12-25T17:10:00"), 30),
    vn("2026-12-26T08:10:00"),
  );
});
