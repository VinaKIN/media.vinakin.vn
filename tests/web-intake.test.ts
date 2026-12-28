import test from "node:test";
import assert from "node:assert/strict";
import { demoNow } from "../lib/group/demo";
import { seed } from "../lib/crm/sales-seed";
import { seedAll } from "../lib/crm/sales-seed-web";
import {
  list,
  type Changes,
  type DB,
  type Role,
  type Row,
} from "../lib/crm/sales-model";
import { execute, nextCode, scope, type Command } from "../lib/crm/sales-store";
import { localDay, pipeline, stats } from "../lib/crm/sales-calc";
import {
  answerDue,
  answerState,
  canErase,
  consentState,
  dossierLate,
  dueErase,
  intakeOf,
  isTwin,
} from "../lib/crm/web-view";
import { samples, sampleEvent } from "../lib/crm/simulate";
import { leadReport } from "../lib/crm/lead-report";
import { webBoard } from "../lib/crm/web-board";
import { notices } from "../lib/crm/notices";
import { nextSteps } from "../lib/crm/after-view";
import { hasConsent, stages } from "../lib/web/rules";
import type { Source } from "../lib/web/contract";

const base = seedAll(demoNow),
  today = localDay(demoNow);
const names = (db: DB) => Object.values(db).filter((r) => r.kind === "lead");
function session(from: DB = base) {
  let delta: Changes = { rows: {}, log: [], revision: 0 };
  const read = (): DB => ({ ...from, ...delta.rows });
  const go = (role: Role, c: Command, now = demoNow) => {
    delta = execute(from, delta, role, c, now);
  };
  return {
    read,
    go,
    log: () => delta.log,
    // One message, the way the server or the simulator would hand it over.
    event(body: unknown, source: Source = "gertio", now = demoNow) {
      const id = nextCode(read(), "event");
      go(
        "manager",
        {
          id,
          action: "save",
          data: {
            kind: "event",
            event: {
              source,
              uuid: "",
              type: "",
              occurred: now,
              received: now,
              result: "Đã nhận",
              code: "",
              body: typeof body === "string" ? body : JSON.stringify(body),
            },
          },
        },
        now,
      );
      return read()[id].event!;
    },
  };
}
const uuid = (n: number) =>
  "1b7c1f5e-6c1d-4a53-9d0e-" + String(n).padStart(12, "0");
const wrap = (n: number, type: string, data: object) => ({
  schema: "1",
  event_id: uuid(n),
  type,
  occurred_at: demoNow,
  data,
});
const consent = (purpose = "contact") => ({
  purpose,
  granted: true,
  at: demoNow,
  policy_version: "1",
  notice_id: "n1",
});
const lead = (n: number, x: object = {}) =>
  wrap(n, "lead.submitted", {
    submission_id: "S-" + n,
    form: "contact",
    name: "Khách thử " + n,
    phone: "0900 000 9" + String(n).padStart(2, "0"),
    province: "Đà Nẵng",
    consent: consent(),
    ...x,
  });
const dossier = (n: number, x: object = {}, host = "gertio.com") =>
  wrap(n, "dossier.upserted", {
    dossier_code: "HS-T-1",
    dealer_ref: "gt-dl-201",
    stage: "intake",
    est_value_vnd: 100_000_000,
    updated_at: demoNow,
    revision: 1,
    dossier_url: "https://" + host + "/ho-so/HS-T-1",
    ...x,
  });

test("sample web data has the asked counts and moves no phase 1 figure", () => {
  const web = names(base).filter((r) => r.web);
  assert.equal(web.length, 80);
  assert.equal(web.filter((r) => isTwin(base, r)).length, 5);
  assert.equal(
    web.filter((r) => answerState(base, r, demoNow) === "Quá hạn phản hồi")
      .length,
    6,
  );
  const turned = web.filter((r) => r.status === "Đã chuyển");
  assert.equal(turned.length, 12);
  assert.ok(turned.every((r) => base[r.deal!].customer === r.customer));
  assert.equal(new Set(web.map((r) => r.status)).size, 5);
  assert.equal(new Set(web.map((r) => r.web!.form)).size, 7);
  const files = list(base, "dossier");
  assert.equal(files.length, 36);
  for (const s of stages)
    assert.ok(
      files.some((d) => d.dossier!.stage === s.id),
      s.id,
    );
  assert.equal(files.filter((d) => d.status === "Chờ đối chiếu").length, 2);
  assert.equal(list(base, "request").length, 6);
  const both = list(base, "customer").filter(
    (c) => new Set(c.dealer?.accounts.map((a) => a.source)).size === 2,
  );
  assert.equal(both.length, 3);
  const results = list(base, "event").map((e) => e.event!.result);
  assert.equal(results.filter((x) => x === "Đến muộn").length, 2);
  assert.equal(results.filter((x) => x === "Chờ đối chiếu").length, 2);
  assert.equal(results.filter((x) => x === "Lỗi").length, 1);
  // Only made-up contact details, and the same records on every run.
  for (const r of Object.values(base)) {
    if (r.web) assert.match(r.phone!, /^0\d/);
    if (r.email) assert.match(r.email, /@example\.test$/);
  }
  assert.deepEqual(seedAll(demoNow), base);

  const old = seed(demoNow);
  for (const db of [old, base]) {
    const month = stats(list(db, "order"), "2026-12-01", today, today);
    assert.equal(month.sales, 4_860_000_000);
    assert.equal(
      pipeline(list(db, "deal"), db.settings).forecast,
      2_671_000_000,
    );
  }
  for (const kind of ["order", "quote", "activity", "movement", "return"])
    assert.deepEqual(
      list(base, kind as Row["kind"]),
      list(old, kind as Row["kind"]),
    );
});

test("L2: the value of web dossiers stays an estimate of its own", () => {
  const board = webBoard(base, today, demoNow);
  assert.ok(board.value > 0);
  assert.equal(board.late, 6);
  assert.equal(
    board.bySource.flatMap((s) => s.stages).reduce((n, s) => n + s.count, 0),
    36,
  );
  const s = session();
  s.event(dossier(1, { est_value_vnd: 900_000_000 }));
  assert.equal(
    webBoard(s.read(), today, demoNow).value,
    board.value + 900_000_000,
  );
  assert.equal(
    pipeline(list(s.read(), "deal"), s.read().settings).forecast,
    2_671_000_000,
  );
  assert.equal(
    stats(list(s.read(), "order"), "2026-12-01", today, today).sales,
    4_860_000_000,
  );
});

test("W2: the same event counts once, and a changed body is a conflict", () => {
  const s = session(),
    before = names(s.read()).length,
    body = lead(1);
  assert.equal(s.event(body).result, "Đã nhận");
  for (let i = 0; i < 9; i++) assert.equal(s.event(body).result, "Trùng");
  assert.equal(names(s.read()).length, before + 1);
  const other = s.event(lead(1, { message: "khác" }));
  assert.deepEqual([other.result, other.code], ["Lỗi", "conflict"]);
  assert.equal(names(s.read()).length, before + 1);
  // The same form sent again under another event number is still one person.
  assert.equal(s.event({ ...lead(1), event_id: uuid(77) }).result, "Trùng");
});

test("W3, W7: revisions, sources, unknown stages and unknown dealers", () => {
  const s = session();
  assert.equal(
    s.event(dossier(1, { revision: 3, stage: "quoting" })).result,
    "Đã nhận",
  );
  assert.equal(s.event(dossier(2, { revision: 2 })).result, "Đến muộn");
  const mine = () =>
    list(s.read(), "dossier").filter((d) => d.dossier!.code === "HS-T-1");
  assert.equal(mine().length, 1);
  assert.deepEqual(
    [mine()[0].dossier!.revision, mine()[0].dossier!.stage],
    [3, "quoting"],
  );
  // The other website may use the same code; it may not use the other's address.
  assert.equal(
    s.event(dossier(3, { dealer_ref: "rm-dl-101" }), "romadio").code,
    "invalid_event",
  );
  assert.equal(
    s.event(dossier(4, { dealer_ref: "rm-dl-101" }, "romadio.com"), "romadio")
      .result,
    "Đã nhận",
  );
  assert.equal(mine().length, 2);
  // Personal details of the home owner are refused and not kept.
  const refused = s.event(dossier(5, { owner_phone: "0900 000 999" }));
  assert.deepEqual([refused.result, refused.body], ["Lỗi", ""]);
  // A strange stage waits; one answer settles it and is remembered.
  const strange = s.event(dossier(6, { dossier_code: "HS-T-2", stage: "la" }));
  assert.equal(strange.code, "unknown_stage");
  const waiting = list(s.read(), "dossier").at(-1)!;
  assert.throws(() =>
    s.go("sale", {
      id: waiting.id,
      action: "advance",
      data: { status: "intake" },
    }),
  );
  s.go("manager", {
    id: waiting.id,
    action: "advance",
    data: { status: "technical" },
  });
  assert.equal(s.read()[waiting.id].status, "Đã gắn");
  assert.equal(intakeOf(s.read()).stages.gertio.la, "technical");
  assert.equal(
    s.event(dossier(7, { dossier_code: "HS-T-3", stage: "la" })).result,
    "Đã nhận",
  );
  // An unknown account waits too, and never becomes a dealer by itself.
  const customers = list(s.read(), "customer").length;
  assert.equal(
    s.event(dossier(8, { dossier_code: "HS-T-4", dealer_ref: "moi" })).code,
    "unknown_dealer",
  );
  assert.equal(list(s.read(), "customer").length, customers);
  const lost = list(s.read(), "dossier").at(-1)!;
  assert.throws(
    () =>
      s.go("manager", {
        id: lost.id,
        action: "approve",
        data: { customer: "KH-104" },
      }),
    /Đại lý/,
  );
  s.go("manager", {
    id: lost.id,
    action: "approve",
    data: { customer: "KH-102" },
  });
  assert.equal(s.read()[lost.id].customer, "KH-102");
  assert.ok(
    list(s.read(), "event").every(
      (e) => e.target !== lost.id || e.event!.result === "Đã nhận",
    ),
  );
  assert.equal(
    s.event(dossier(9, { dossier_code: "HS-T-5", dealer_ref: "moi" })).result,
    "Đã nhận",
  );
});

test("L1: response time skips nights and Sundays; a lead converts once", () => {
  const s = session();
  // Q70: Saturday 11:50 plus 30 minutes ends on Monday 8:20.
  s.event(lead(1), "gertio", "2026-12-19T04:50:00.000Z");
  const id = names(s.read()).at(-1)!.id;
  const left = (now: string) => answerDue(s.read(), s.read()[id], now);
  assert.equal(left("2026-12-19T10:30:00.000Z"), 20);
  assert.equal(left("2026-12-20T05:00:00.000Z"), 20);
  assert.equal(left("2026-12-21T01:20:00.000Z"), 0);
  assert.equal(left("2026-12-21T01:50:00.000Z"), -30);
  const deals = list(s.read(), "deal").length;
  const turn: Command = { id, action: "convert", data: { group: "Nhà thầu" } };
  s.go("manager", turn);
  assert.throws(() => s.go("manager", turn));
  assert.equal(list(s.read(), "deal").length, deals + 1);
  const r = s.read()[id];
  assert.equal(r.status, "Đã chuyển");
  assert.ok(r.web!.responded);
  assert.equal(left("2026-12-22T01:50:00.000Z"), undefined);
  // The need and the consent travel with the person.
  assert.equal(s.read()[r.deal!].step, 1);
  assert.equal(s.read()[r.customer!].consents!.length, 1);
});

test("leads are shared by province and load; moving one needs a reason", () => {
  const s = session();
  s.event(lead(1));
  const first = names(s.read()).at(-1)!;
  const holder = Object.entries(intakeOf(base).areas).find(([, places]) =>
    places.includes("Đà Nẵng"),
  )![0];
  assert.notEqual(holder, "Hoàng Anh");
  assert.equal(first.rep, holder);
  assert.throws(
    () => s.go("manager", { id: first.id, action: "assign", rep: "Hoàng Anh" }),
    /lý do/,
  );
  s.go("manager", {
    id: first.id,
    action: "assign",
    rep: "Hoàng Anh",
    reason: "Khách quen",
  });
  assert.equal(s.read()[first.id].rep, "Hoàng Anh");
  s.event(lead(2, { province: "Cà Mau" }));
  const second = names(s.read()).at(-1)!;
  assert.equal(second.rep, "");
  // A lead in the company queue has no verified team yet (Q134).
  assert.ok(!scope(s.read(), "sale")[second.id]);
  assert.ok(scope(s.read(), "sale")[first.id]);
  assert.equal(second.team, undefined);
  assert.ok(!scope(s.read(), "manager")[second.id]);
  for (const viewer of [{ id: "QL", team: "B1" }, { id: "QT", team: "T1" }]) {
    assert.ok(!scope(s.read(), "manager", viewer)[second.id]);
  }
  assert.equal(scope(s.read(), "director")[second.id], second);
  assert.equal(list(scope(s.read(), "sale"), "event").length, 0);
  assert.equal(list(scope(s.read(), "sale"), "request").length, 0);
  assert.deepEqual(scope(s.read(), "dealer"), scope(base, "dealer"));
});

test("each form starts its own work, and duplicates are only pointed out", () => {
  const s = session();
  const made = () => list(s.read(), "activity").at(-1)!;
  s.event(lead(1, { form: "sample_box" }));
  assert.equal(made().name, "Gọi xác nhận địa chỉ và gửi hộp mẫu");
  s.event(
    lead(2, {
      form: "showroom",
      visit_date: "2026-12-22",
      visit_slot: "afternoon",
      visitors: 3,
    }),
  );
  assert.deepEqual(
    [made().group, made().date, made().time],
    ["Lịch hẹn", "2026-12-22", "14:00"],
  );
  const requests = list(s.read(), "request").length;
  s.event(lead(3, { form: "footer", party: "dealer" }));
  assert.equal(list(s.read(), "request").length, requests + 1);
  s.event(lead(4, { phone: base["KH-102"].phone }));
  const twin = names(s.read()).at(-1)!;
  assert.ok(isTwin(s.read(), twin));
  assert.deepEqual(s.read()["KH-102"], base["KH-102"]);
  s.go("manager", {
    id: twin.id,
    action: "link",
    data: { customer: "KH-102" },
  });
  assert.ok(!isTwin(s.read(), s.read()[twin.id]));
  assert.deepEqual(s.read()["KH-102"], base["KH-102"]);
  s.go("manager", { id: twin.id, action: "convert", data: {} });
  assert.equal(s.read()[twin.id].customer, "KH-102");
});

test("C1: consent is kept by purpose, never widened, and withdrawn at once", () => {
  const s = session();
  assert.equal(
    s.event(lead(1, { form: "footer", consent: consent("marketing") })).code,
    "invalid_event",
  );
  s.event(lead(2, { form: "footer" }));
  const id = names(s.read()).at(-1)!.id,
    given = () =>
      consentState(s.read()[id])
        .filter((x) => x.granted)
        .map((x) => x.purpose);
  assert.deepEqual(given(), ["contact"]);
  s.event(
    wrap(3, "consent.changed", {
      submission_id: "S-2",
      purpose: "contact",
      granted: false,
    }),
  );
  assert.deepEqual(given(), []);
  assert.equal(s.read()[id].consents!.length, 2);
  // Nobody is told to call this person any more, however late the answer is.
  const later = "2026-12-22T03:00:00.000Z",
    state = () => answerState(s.read(), s.read()[id], later);
  assert.equal(state(), "Đã rút đồng ý");
  assert.equal(answerDue(s.read(), s.read()[id], later), undefined);
  assert.ok(
    !notices(s.read(), "manager", "2026-12-22", later).some(
      (n) => n.record.id === id,
    ),
  );
  s.event(
    wrap(4, "consent.changed", {
      dealer_ref: "gt-dl-201",
      purpose: "dealer_notice",
      granted: false,
    }),
  );
  const dealer = list(s.read(), "customer").find((c) =>
    c.dealer?.accounts.some((a) => a.ref === "gt-dl-201"),
  )!;
  assert.ok(!hasConsent(dealer.consents!, "dealer_notice"));
  // Nobody known by that number: kept as an error that can be run again.
  const lost = s.event(
    wrap(5, "consent.changed", {
      submission_id: "S-9",
      purpose: "contact",
      granted: false,
    }),
  );
  assert.equal(lost.code, "unknown_subject");
  s.event(lead(9));
  const row = list(s.read(), "event").find((e) => e.event!.uuid === uuid(5))!;
  s.go("manager", { id: row.id, action: "replay" });
  assert.equal(s.read()[row.id].event!.result, "Đã nhận");
  // By hand, a change needs its ground and is added to the history.
  const entry = [
    { purpose: "drawing" as const, granted: true, at: demoNow, notice: "" },
  ];
  assert.throws(() =>
    s.go("manager", { id, action: "consent", data: { consents: entry } }),
  );
  s.go("manager", {
    id,
    action: "consent",
    reason: "Khách gọi điện",
    data: { consents: entry },
  });
  assert.equal(s.read()[id].consents!.length, 3);
  assert.equal(state(), "Đã rút đồng ý");
  s.go("manager", {
    id,
    action: "consent",
    reason: "Khách gọi lại, đồng ý liên hệ",
    data: { consents: [{ ...entry[0], purpose: "contact" }] },
  });
  assert.equal(state(), "Quá hạn phản hồi");
});

test("erasing a person clears every trace but keeps the papers", () => {
  const s = session();
  s.event(
    lead(1, { message: "Chuyện riêng", form: "footer", party: "dealer" }),
  );
  const id = names(s.read()).at(-1)!.id;
  s.go("manager", { id, action: "advance", data: { status: "Đang liên hệ" } });
  assert.throws(() => s.go("sale", { id, action: "forget" }));
  s.go("manager", { id, action: "erase", reason: "Khách yêu cầu" });
  assert.equal(s.read()[id].erase!.due, "2027-01-17");
  assert.ok(dueErase(s.read(), today).some((r) => r.id === id));
  // Same rule as migration 012: no new customer from someone asking to leave.
  assert.ok(
    !nextSteps(s.read()[id], "manager").some((x) => x.action === "convert"),
  );
  assert.throws(() => s.go("manager", { id, action: "convert" }), /yêu cầu xóa/);
  s.go("manager", { id, action: "forget" });
  const text = JSON.stringify([
    s.read()[id],
    s.log(),
    list(s.read(), "event"),
    list(s.read(), "request"),
  ]);
  for (const secret of ["Khách thử 1", "0900 000 901", "Chuyện riêng"])
    assert.ok(!text.includes(secret), secret);
  assert.equal(s.read()[id].active, false);
  // Someone with an order stays, whatever the age of the lead.
  const buyer = names(base).find((r) => r.status === "Đã chuyển")!;
  if (list(base, "order").some((o) => o.customer === buyer.customer)) {
    assert.ok(!canErase(base, buyer));
    assert.throws(
      () => s.go("manager", { id: buyer.id, action: "forget" }),
      /đơn/,
    );
  }
  assert.ok(dueErase(base, "2030-01-01").every((r) => canErase(base, r)));
});

test("a dealer request becomes a dealer only by a person's decision", () => {
  const s = session(),
    waiting = list(base, "request").filter((r) => r.status === "Chờ xét"),
    [first] = waiting,
    others = waiting.slice(1),
    same = others.find((r) => r.inlet!.source === first.inlet!.source)!,
    other = others.find((r) => r.inlet!.source !== first.inlet!.source)!;
  assert.throws(() =>
    s.go("manager", { id: first.id, action: "approve", data: {} }),
  );
  s.go("manager", {
    id: first.id,
    action: "approve",
    data: { rep: "Đức Huy", city: "Hà Nội", external: "moi-1" },
  });
  const made = s.read()[s.read()[first.id].customer!];
  assert.deepEqual(
    [made.group, made.rep, made.dealer!.accounts[0].ref],
    ["Đại lý", "Đức Huy", "moi-1"],
  );
  assert.throws(() =>
    s.go("manager", { id: first.id, action: "reject", reason: "Muộn" }),
  );
  // An account belongs to one dealer, but each website numbers its own.
  const claim = (id: string): Command => ({
    id,
    action: "approve",
    data: { customer: "KH-102", external: "moi-1" },
  });
  assert.throws(() => s.go("manager", claim(same.id)), /đã gắn/);
  s.go("manager", claim(other.id));
  assert.equal(s.read()[other.id].customer, "KH-102");
});

test("every sample message of the connection screen lands as labelled", () => {
  const expected: Record<string, string> = {
    "Gửi trùng": "Trùng",
    "Đến muộn": "Đến muộn",
    "Dữ liệu sai": "Lỗi",
    "Đại lý chưa gắn": "Chờ đối chiếu",
  };
  for (const source of ["gertio", "romadio"] as const) {
    const s = session();
    for (const name of samples) {
      const id = nextCode(s.read(), "event");
      s.go("manager", {
        id,
        action: "save",
        data: sampleEvent(s.read(), source, name, demoNow),
      });
      const e = s.read()[id].event!;
      assert.equal(e.result, expected[name] ?? "Đã nhận", source + " " + name);
      assert.equal(e.source, source);
    }
  }
});

test("dossiers and deals more than a week apart are flagged, never moved", () => {
  const late = list(base, "dossier").filter((d) =>
    dossierLate(base, d, demoNow),
  );
  assert.ok(late.length > 0);
  const s = session(),
    [d] = late,
    step = base[d.deal!].step;
  s.event(
    dossier(
      1,
      {
        dossier_code: d.dossier!.code,
        dealer_ref: d.dossier!.dealer,
        revision: d.dossier!.revision + 1,
        stage: "done",
      },
      d.dossier!.source + ".com",
    ),
    d.dossier!.source,
  );
  assert.equal(s.read()[d.id].dossier!.stage, "done");
  assert.equal(s.read()[d.deal!].step, step);
});

test("the source report counts each order once, for the first lead", () => {
  const all = (by: string, db = base) =>
    leadReport(db, () => true, "2026-01-01", today, by).rows;
  const totals = (rows: ReturnType<typeof all>) => [
    rows.reduce((n, r) => n + r.leads, 0),
    rows.reduce((n, r) => n + r.orders, 0),
    rows.reduce((n, r) => n + r.sales, 0),
  ];
  const [a, b, c] = ["Nguồn", "Biểu mẫu", "Chiến dịch"].map((x) =>
    totals(all(x)),
  );
  assert.equal(a[0], names(base).length);
  assert.deepEqual(a, b);
  assert.deepEqual(a, c);
  // A later lead of the same deal does not take its orders.
  const first = names(base).find((r) => r.web && r.deal)!,
    order = list(base, "order").find((o) => o.recorded)!;
  const db: DB = {
    ...base,
    [order.id]: { ...order, deal: first.deal },
    "TN-999": {
      ...first,
      id: "TN-999",
      source: "Khác",
      web: { ...first.web!, submission: "x", received: demoNow },
    },
  };
  const rows = all("Nguồn", db);
  assert.equal(rows.find((r) => r.key === "Khác")!.orders, 0);
  assert.ok(rows.find((r) => r.key === first.source)!.sales > 0);
});
