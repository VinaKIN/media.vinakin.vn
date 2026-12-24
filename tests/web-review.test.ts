import test from "node:test";
import assert from "node:assert/strict";
import { demoNow } from "../lib/group/demo";
import { seedAll } from "../lib/crm/sales-seed-web";
import {
  list,
  type Changes,
  type DB,
  type Role,
  type Row,
} from "../lib/crm/sales-model";
import { execute, nextCode, scope, type Command } from "../lib/crm/sales-store";
import { localDay, makeLine, plus } from "../lib/crm/sales-calc";
import { nextSteps } from "../lib/crm/after-view";
import {
  answerDue,
  answerState,
  dueErase,
  noContact,
} from "../lib/crm/web-view";
import { notices } from "../lib/crm/notices";
import { leadReport } from "../lib/crm/lead-report";
import { incoming, supplyText } from "../lib/crm/lots";
import { inventory } from "../lib/crm/sales-calc";
import {
  closingRanks,
  dealerFigures,
  dealersOf,
  defaultTiers,
  keepSuggestion,
  monthlyNotice,
} from "../lib/crm/dealers";
import { keepPlan, noticeFor, standing } from "../lib/web/tier";
import type { Source } from "../lib/web/contract";

// Mistakes found while reviewing phase 2. Every test failed before its fix, except "a linked form can still become
// a new customer": there only the screen was wrong, and the test keeps the rule in place.
const base = seedAll(demoNow),
  today = localDay(demoNow),
  M = 1_000_000,
  [mine, second, third] = ["Hoàng Anh", "Bảo Trâm", "Minh Khang"];
function session(from: DB = base) {
  let delta: Changes = { rows: {}, log: [], revision: 0 };
  const read = (): DB => ({ ...from, ...delta.rows });
  const go = (role: Role, c: Command, now = demoNow) => {
    delta = execute(from, delta, role, c, now);
  };
  let n = 0;
  return {
    read,
    go,
    event(type: string, data: object, source: Source = "gertio") {
      const id = nextCode(read(), "event"),
        body = {
          event_id: "2c7c1f5e-6c1d-4a53-9d0e-" + String(++n).padStart(12, "0"),
          type,
          schema: "1",
          occurred_at: demoNow,
          data,
        };
      go("manager", {
        id,
        action: "save",
        data: {
          kind: "event",
          event: {
            source,
            uuid: "",
            type: "",
            occurred: demoNow,
            received: demoNow,
            result: "Đã nhận",
            code: "",
            body: JSON.stringify(body),
          },
        },
      });
      return read()[id].event!;
    },
  };
}
type Session = ReturnType<typeof session>;
const yes = {
  purpose: "contact",
  granted: true,
  at: "2026-12-18T01:00:00.000Z",
  policy_version: "1",
  notice_id: "mau-1",
};
function form(s: Session, data: object = {}, source: Source = "gertio") {
  const e = s.event(
    "lead.submitted",
    {
      submission_id: "RA-1",
      form: "showroom",
      name: "Khách rà soát",
      phone: "0900 000 951",
      province: "Hải Phòng",
      consent: yes,
      visit_date: "2026-12-28",
      visit_slot: "morning",
      visitors: 2,
      ...data,
    },
    source,
  );
  assert.equal(e.result, "Đã nhận", e.code);
  return list(s.read(), "lead").at(-1)!.id;
}
const footer = {
  form: "footer",
  party: "dealer",
  visit_date: undefined,
  visit_slot: undefined,
  visitors: undefined,
};
const work = (db: DB, id: string) =>
  list(db, "activity").filter((a) => a.target === id);
const ready = (s: Session, id: string) => {
  s.go("manager", { id, action: "advance", data: { status: "Đang liên hệ" } });
  s.go("manager", { id, action: "advance", data: { status: "Đủ điều kiện" } });
};
const convert = (id: string, data: Partial<Row> = {}): Command => ({
  id,
  action: "convert",
  data: { group: "Doanh nghiệp", ...data },
});

test("P1: web dossiers leave with the dealer, for both ways of handing over", () => {
  const dossier = list(base, "dossier").find(
      (d) => base[d.customer ?? ""]?.rep === mine,
    )!,
    dealer = dossier.customer!;
  assert.ok(scope(base, "sale")[dossier.id]);
  for (const move of [
    { id: dealer, action: "handoff", rep: second, reason: "Chia lại vùng" },
    { id: dealer, action: "assign", rep: second, reason: "Chia lại vùng" },
  ] as Command[]) {
    const s = session();
    s.go("manager", move);
    assert.equal(s.read()[dealer].rep, second);
    for (const d of list(s.read(), "dossier").filter(
      (d) => d.customer === dealer,
    ))
      assert.equal(d.rep, second);
    assert.equal(scope(s.read(), "sale")[dossier.id], undefined);
  }
});

test("C1: a refusal reaches every record of the same person at once", () => {
  const s = session(),
    id = form(s);
  ready(s, id);
  s.go("manager", convert(id));
  const client = s.read()[id].customer!,
    [call] = work(s.read(), id);
  assert.ok(call);
  const told = () =>
    notices(s.read(), "manager", "2026-12-29", demoNow).some(
      (x) => x.record.id === call.id,
    );
  assert.ok(told());
  assert.ok(!noContact(s.read()[client]));
  s.event("consent.changed", {
    submission_id: "RA-1",
    purpose: "contact",
    granted: false,
  });
  assert.ok(noContact(s.read()[id]));
  assert.ok(noContact(s.read()[client]));
  assert.ok(!told());
  // Agreeing again on the form does not speak for the customer's file.
  s.go("manager", {
    id,
    action: "consent",
    reason: "Khách gọi lại",
    data: {
      consents: [
        { purpose: "contact", granted: true, at: demoNow, notice: "" },
      ],
    },
  });
  assert.ok(!noContact(s.read()[id]));
  assert.ok(noContact(s.read()[client]));
});

test("C1: refusing at the customer stops the forms and requests behind it", () => {
  const s = session(),
    id = form(s, footer),
    request = list(s.read(), "request").at(-1)!.id;
  s.go("manager", { id, action: "link", data: { customer: "KH-102" } });
  s.go("manager", {
    id: "KH-102",
    action: "consent",
    reason: "Khách báo qua điện thoại",
    data: {
      consents: [
        { purpose: "contact", granted: false, at: demoNow, notice: "" },
      ],
    },
  });
  for (const x of ["KH-102", id, request]) assert.ok(noContact(s.read()[x]), x);
  assert.equal(answerDue(s.read(), s.read()[id], demoNow), undefined);
});

test("C1: without consent no call is prepared, and joining a customer keeps the refusal", () => {
  const s = session(),
    id = form(s, { consent: { ...yes, granted: false } });
  assert.equal(work(s.read(), id).length, 0);
  const client = list(s.read(), "customer").find(
    (c) => c.active && c.rep === s.read()[id].rep && !noContact(c),
  )!;
  s.go("manager", { id, action: "advance", data: { status: "Đủ điều kiện" } });
  s.go("manager", convert(id, { customer: client.id }));
  assert.ok(noContact(s.read()[client.id]));
});

test("erasing stops before it could leave a customer half erased", () => {
  const s = session(),
    id = form(s);
  ready(s, id);
  s.go("manager", { id, action: "erase", reason: "Khách yêu cầu" });
  assert.throws(() => s.go("manager", convert(id)), /xóa/);
  const t = session(),
    done = form(t);
  ready(t, done);
  t.go("manager", convert(done));
  for (const action of ["erase", "forget"] as const)
    assert.throws(() =>
      t.go("manager", { id: done, action, reason: "Khách yêu cầu" }),
    );
  assert.ok(dueErase(t.read(), "2030-01-01").every((r) => r.id !== done));
});

test("an erased form is not chased, re-assigned or counted as waiting", () => {
  const s = session(),
    id = form(s);
  s.go("manager", { id, action: "erase", reason: "Khách yêu cầu" });
  s.go("manager", { id, action: "forget" });
  const later = "2026-12-24T03:00:00.000Z";
  assert.equal(answerDue(s.read(), s.read()[id], later), undefined);
  assert.equal(answerState(s.read(), s.read()[id], later), "Đã xóa dữ liệu");
  assert.ok(
    notices(s.read(), "manager", localDay(later), later).every(
      (x) => x.record.id !== id,
    ),
  );
  assert.throws(
    () =>
      s.go("manager", {
        id,
        action: "assign",
        rep: second,
        reason: "Chia lại",
      }),
    /không giao lại/,
  );
});

test("work of a form follows whoever takes the form", () => {
  const s = session(),
    id = form(s);
  assert.equal(work(s.read(), id)[0].rep, mine);
  s.go("manager", { id, action: "assign", rep: second, reason: "Đúng vùng" });
  assert.equal(work(s.read(), id)[0].rep, second);
  // Linking to a customer someone else looks after moves the form there too.
  const other = list(base, "customer").find(
    (c) => c.active && !c.mergedInto && c.rep === third,
  )!;
  s.go("manager", { id, action: "link", data: { customer: other.id } });
  assert.equal(s.read()[id].rep, third);
  assert.equal(work(s.read(), id)[0].rep, third);
  // The edit form is not a way around the reason.
  assert.throws(
    () =>
      s.go("manager", {
        id,
        action: "save",
        data: { ...s.read()[id], rep: second },
      }),
    /lý do/,
  );
});

test("a linked form can still become a new customer", () => {
  const s = session(),
    id = form(s);
  s.go("manager", { id, action: "link", data: { customer: "KH-102" } });
  ready(s, id);
  s.go("manager", convert(id, { customer: "" }));
  assert.notEqual(s.read()[id].customer, "KH-102");
  assert.equal(s.read()[s.read()[id].customer!].name, "Khách rà soát");
});

test("turning someone down needs a reason, and the button asks for it", () => {
  const s = session(),
    id = form(s),
    refuse = (reason?: string): Command => ({
      id,
      action: "advance",
      reason,
      data: { status: "Không phù hợp" },
    });
  assert.equal(
    nextSteps(s.read()[id], "manager").find(
      (x) => x.status === "Không phù hợp",
    )!.ask,
    "reason",
  );
  assert.throws(() => s.go("manager", refuse()), /lý do/);
  s.go("manager", refuse("Ngoài vùng phục vụ"));
  assert.equal(s.read()[id].reason, "Ngoài vùng phục vụ");
});

test("deciding a dealer request answers the form behind it", () => {
  for (const approve of [true, false]) {
    const s = session(),
      id = form(s, footer),
      request = list(s.read(), "request").at(-1)!.id;
    s.go(
      "manager",
      approve
        ? { id: request, action: "approve", data: { rep: second } }
        : { id: request, action: "reject", reason: "Ngoài vùng" },
    );
    const lead = s.read()[id];
    assert.equal(lead.web!.responded, demoNow);
    assert.equal(
      answerDue(s.read(), lead, "2026-12-29T03:00:00.000Z"),
      undefined,
    );
    assert.deepEqual(
      [lead.status, lead.customer],
      approve ? ["Đã chuyển", s.read()[request].customer] : ["Mới", undefined],
    );
  }
});

test("a form and a dealer request may carry the same number", () => {
  const s = session();
  form(s, { ...footer, submission_id: "1001" });
  const e = s.event("dealer.requested", {
    request_id: "1001",
    company_name: "Công ty rà soát",
    contact_name: "Người rà soát",
    phone: "0900 000 952",
    email: "ra-soat@example.test",
    consent: yes,
  });
  assert.equal(e.result, "Đã nhận");
  assert.equal(list(s.read(), "request").at(-1)!.name, "Công ty rà soát");
});

test("merging a dealer keeps its web accounts, files and answers", () => {
  const dossier = list(base, "dossier").find(
      (d) => base[d.customer ?? ""]?.dealer?.accounts.length,
    )!,
    from = dossier.customer!,
    into = list(base, "customer").find(
      (c) => c.active && !c.mergedInto && c.id !== from && !c.dealer,
    )!,
    s = session();
  s.go("manager", {
    id: from,
    action: "merge",
    reason: "Trùng",
    data: { customer: into.id },
  });
  const db = s.read();
  assert.deepEqual(db[into.id].dealer!.accounts, base[from].dealer!.accounts);
  assert.deepEqual(db[from].dealer!.accounts, []);
  assert.deepEqual(
    [db[dossier.id].customer, db[dossier.id].rep],
    [into.id, into.rep],
  );
  assert.equal(
    db[into.id].consents?.length ?? 0,
    (into.consents?.length ?? 0) + (base[from].consents?.length ?? 0),
  );
});

test("a dossier that changes account waits for that account, then clears", () => {
  const s = session(),
    [account] = dealersOf(base).flatMap((d) =>
      d.dealer!.accounts.filter((a) => a.source === "gertio"),
    );
  const send = (revision: number, dealer_ref: string, stage: string) =>
    s.event("dossier.upserted", {
      dossier_code: "HS-RA-1",
      revision,
      dealer_ref,
      project_name: "Công trình rà soát",
      stage,
      est_value_vnd: 100_000_000,
      dossier_url: "https://gertio.com/ho-so/HS-RA-1",
      updated_at: demoNow,
    });
  assert.equal(send(1, account.ref, "giai-doan-la").result, "Chờ đối chiếu");
  assert.equal(send(2, account.ref, "quoting").result, "Đã nhận");
  const events = () =>
    list(s.read(), "event").filter((e) => e.event!.body?.includes("HS-RA-1"));
  assert.ok(events().every((e) => e.event!.result === "Đã nhận"));
  assert.equal(send(3, "tai-khoan-la", "quoting").code, "unknown_dealer");
  const row = list(s.read(), "dossier").at(-1)!;
  assert.deepEqual([row.customer, row.rep], [undefined, ""]);
});

test("the source report credits only customers found through the web", () => {
  const known: Row = {
      ...list(base, "customer").find((c) => c.active && c.rep === mine)!,
      id: "KH-950",
      date: plus(today, -200),
    },
    before: DB = { ...base, [known.id]: known },
    order = list(base, "order").find((o) => o.recorded)!;
  const orders = (s: Session, customer: string) =>
    leadReport(
      {
        ...s.read(),
        "DH-951": {
          ...order,
          id: "DH-951",
          customer,
          deal: undefined,
          date: plus(today, 3),
        },
      },
      () => true,
      today,
      today,
      "Chiến dịch",
    ).rows.find((r) => r.key === "ra-soat")!.orders;
  const s = session(before),
    id = form(s, { utm_campaign: "ra-soat" });
  ready(s, id);
  s.go("manager", convert(id, { customer: known.id }));
  assert.equal(orders(s, known.id), 0);
  // A customer opened from the form counts, also after being merged away.
  const t = session(before),
    fresh = form(t, { utm_campaign: "ra-soat" });
  ready(t, fresh);
  t.go("manager", convert(fresh));
  const made = t.read()[fresh].customer!;
  assert.equal(orders(t, made), 1);
  t.go("manager", {
    id: made,
    action: "merge",
    reason: "Trùng",
    data: { customer: known.id },
  });
  assert.equal(orders(t, known.id), 1);
});

test("a lot covers the purchase it closes, and says when it is late", () => {
  const need = list(base, "purchase").find((p) => p.status === "Đã duyệt")!,
    lot = (cut: number): Command => ({
      id: "LO-950",
      action: "save",
      data: {
        kind: "lot",
        name: "Lô rà soát",
        org: "Nhà cung cấp mẫu",
        warehouse: "Hà Nội",
        date: today,
        eta: plus(today, 10),
        target: need.id,
        cargo: need.parts!.map((p) => ({
          sku: p.sku,
          qty: p.qty - cut,
          received: 0,
        })),
      },
    }),
    s = session();
  const [part] = need.parts!;
  assert.throws(() => s.go("manager", lot(part.qty / 2)), /cần đủ/);
  s.go("manager", lot(0));
  assert.throws(
    () =>
      s.go("manager", {
        ...lot(part.qty / 2),
        data: { kind: "lot", cargo: lot(part.qty / 2).data!.cargo },
      }),
    /cần đủ/,
  );
  const db = Object.fromEntries(
      Object.entries(s.read()).filter(
        ([id, r]) => id === "LO-950" || !["lot", "order"].includes(r.kind),
      ),
    ),
    text = (day: string) =>
      supplyText(inventory(db), incoming(db), part.sku, "Hà Nội", day);
  assert.match(text(today), /dự kiến/);
  assert.match(text(plus(today, 11)), /LO-950 trễ hẹn/);
});

test("a lot moved twice leaves one call per order, with the last date", () => {
  const lot = list(base, "lot").find(
      (l) => incoming(base).affected(l.id).length,
    ),
    s = session();
  // The samples may hold nothing on a lot; an order for more than the stock does.
  const target = lot ?? list(base, "lot").find((l) => l.status === "Đã đặt")!,
    [cargo] = target.cargo!,
    client = list(base, "customer").find((c) => c.rep === mine)!;
  const from: DB = {
      ...base,
      "DH-950": {
        ...list(base, "order")[0],
        id: "DH-950",
        customer: client.id,
        rep: mine,
        status: "Đã xác nhận",
        warehouse: target.warehouse,
        reservation: 0,
        deliveries: undefined,
        lines: [makeLine(base[cargo.sku], 5000, today)],
      } as Row,
    },
    t = lot ? s : session(from),
    move = (days: number) =>
      t.go("manager", {
        id: target.id,
        action: "reschedule",
        date: plus(today, days),
        reason: "Tàu chậm",
      });
  move(40);
  const calls = () =>
    list(t.read(), "activity").filter((a) =>
      a.name.startsWith("Báo khách ngày hàng về mới"),
    );
  const count = calls().length;
  assert.ok(count > 0);
  move(50);
  assert.equal(calls().length, count);
  const said = plus(today, 50).split("-").reverse().join("/");
  assert.ok(calls().every((a) => a.note!.endsWith(said)));
});

const levels: [number, number, number] = [1000 * M, 3000 * M, 6000 * M];
test("ranks: a grace period is counted once, however many periods it spans", () => {
  const [dealer] = dealersOf(base),
    pending = plus(today, 20),
    october = base["KC-2026-10"];
  const from: DB = {
    ...base,
    settings: { ...base.settings, tiers: { ...defaultTiers, grace: 60 } },
    [october.id]: {
      ...october,
      ranks: october.ranks!.map((x) =>
        x.customer === dealer.id
          ? { ...x, before: 3 as const, rank: 0 as const, from: pending }
          : x,
      ),
    },
  };
  const now = closingRanks(from, "2026-11-30", today).ranks.find(
    (x) => x.customer === dealer.id,
  )!;
  assert.ok(now.rank < now.before);
  assert.equal(now.from, pending);
});

test("ranks: already below the level, or dipping in between, is a warning", () => {
  const below = standing(
    [{ date: plus(today, -30), amount: 900 * M }],
    today,
    levels,
    90,
    2,
  );
  assert.equal(below.toKeep, 2100 * M);
  assert.equal(below.deadline, today);
  // Two sales leave the year in a month; the return that hides it leaves later.
  const dip = standing(
    [
      { date: plus(today, -335), amount: 2500 * M },
      { date: plus(today, -300), amount: -2000 * M },
      { date: plus(today, -20), amount: 2600 * M },
    ],
    today,
    levels,
    90,
    2,
  );
  assert.equal(dip.revenue, 3100 * M);
  assert.equal(dip.expectedRank, 1);
  assert.equal(dip.lowestRank, 0);
  assert.equal(dip.toKeep, 2400 * M);
});

test("ranks by brand: the notice names each brand, goods stay within it", () => {
  const line = (sku: string, amount: number) => ({
      ...makeLine(base[sku], 1, today),
      price: amount,
      base: amount,
      list: amount,
      discount: 0,
      vat: 0,
    }),
    goods = list(base, "product").filter(
      (p) => p.nature === "Hàng hóa" && p.brand,
    ),
    [a] = goods,
    b = goods.find((p) => p.brand !== a.brand)!,
    dealer = dealersOf(base).find(
      (d) => monthlyNotice(base, d, today).eligible,
    )!;
  const db: DB = {
    ...Object.fromEntries(
      Object.entries(base).filter(
        ([, r]) => !["order", "closing"].includes(r.kind),
      ),
    ),
    settings: {
      ...base.settings,
      tiers: { ...defaultTiers, scope: "Tách theo thương hiệu" },
    },
    "DH-950": {
      ...list(base, "order").find((o) => o.recorded)!,
      id: "DH-950",
      customer: dealer.id,
      date: plus(today, -10),
      recorded: plus(today, -10),
      returns: undefined,
      lines: [line(a.id, 1200 * M), line(b.id, 200 * M)],
    },
  };
  const note = monthlyNotice(db, dealer, today);
  assert.ok(note.eligible);
  assert.ok(note.text.includes(a.brand!) && note.text.includes(b.brand!));
  assert.ok(note.text.includes("1.200.000.000 đ"));
  assert.ok(!note.text.includes("1.400.000.000 đ"));
  assert.equal(dealerFigures(db, dealer, today, a.brand).revenue, 1200 * M);
  // The cap of a brand is a share of that brand's sales, not of everything.
  const capped: DB = {
    ...db,
    settings: {
      ...db.settings,
      tiers: { ...defaultTiers, scope: "Tách theo thương hiệu", share: 10 },
    },
  };
  const of = (brand: string) =>
    keepSuggestion(capped, dealer, b, 5000 * M, 1e6, today, brand);
  assert.ok(of(b.brand!).amount <= 520 * M);
  assert.ok(of("").amount > 520 * M);
});

test("rank-keeping goods already bought use up the share; stopped customers get no notice", () => {
  const plan = (kept: number) =>
    keepPlan({
      missing: 100 * M,
      price: M,
      available: 1000,
      revenue: 900 * M,
      share: 5,
      kept,
      sold90: 90,
    }).qty;
  assert.equal(plan(0), 50);
  assert.equal(plan(30 * M), 20);
  assert.equal(plan(80 * M), 0);
  const dealer = dealersOf(base).find(
    (d) => monthlyNotice(base, d, today).eligible,
  )!;
  assert.ok(!monthlyNotice(base, { ...dealer, active: false }, today).eligible);
  const low = noticeFor(
    { name: "Đại lý rà soát", consents: dealer.consents! },
    standing(
      [{ date: plus(today, -30), amount: 900 * M }],
      today,
      levels,
      90,
      2,
    ),
    2,
  );
  assert.ok(low.eligible && /để giữ hạng/.test(low.text));
});

test("one level per effective date", () => {
  const s = session();
  const [first] = defaultTiers.history;
  assert.throws(
    () =>
      s.go("director", {
        id: "settings",
        action: "save",
        data: {
          tiers: {
            ...defaultTiers,
            history: [
              ...defaultTiers.history,
              { from: first.from, levels: [1, 2, 3] },
            ],
          },
        },
      }),
    /Mỗi ngày hiệu lực/,
  );
});
