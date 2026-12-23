import test from "node:test";
import assert from "node:assert/strict";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { Bars, Columns, Lines, noData } from "../components/crm/charts/Charts";
import { webLink } from "../components/crm/record/RecordTabs";
import { demoNow } from "../lib/group/demo";
import { docKinds, myTurn, nextSteps } from "../lib/crm/after-view";
import {
  byCategory,
  compareSlice,
  sliceValue,
  type Entry,
} from "../lib/crm/dashboard";
import { notices } from "../lib/crm/notices";
import { reps } from "../lib/crm/presentation";
import { draftQuotes, findAll, findGoods, linkTo } from "../lib/crm/quick-find";
import { inventory, localDay, short, sum } from "../lib/crm/sales-calc";
import {
  empty,
  isOpenTask,
  list,
  type DB,
  type Role,
  type Row,
} from "../lib/crm/sales-model";
import { seed } from "../lib/crm/sales-seed";
import { execute, scope, type Command } from "../lib/crm/sales-store";
import { figures } from "../lib/crm/workspace";

const db = seed(demoNow),
  today = localDay(demoNow);
const after = (role: Role, cmd: Command): DB => ({
  ...db,
  ...execute(db, empty(), role, cmd, demoNow).rows,
});

test("search reaches leads and every after-sales document by code", () => {
  // The sample has no refund yet, so one is written next to a return.
  const sample = list(db, "return")[0],
    refund: Row = { ...sample, kind: "refund", id: "HT-901" },
    all: DB = { ...db, [refund.id]: refund };
  for (const kind of ["lead", ...docKinds] as const) {
    const row = list(all, kind)[0],
      group = findAll(all, row.id, today).find((g) =>
        g.hits.some((h) => h.id === row.id),
      );
    assert.ok(group, row.id + " is not found");
    const [slug, values] = linkTo(row);
    assert.equal(slug, group.slug);
    assert.deepEqual(values, { view: row.id, tab: group.tab });
  }
  const own = scope(db, "sale");
  const foreign = Object.values(db).filter(
    (r) => (r.kind === "lead" || r.kind === "return") && !own[r.id],
  );
  assert.ok(foreign.length);
  for (const r of foreign)
    assert.ok(
      !findAll(own, r.id, today, 99).some((g) =>
        g.hits.some((h) => h.id === r.id),
      ),
    );
});

test("stock lookup filters by category and offers only quotes still open", () => {
  const category = list(db, "category").find((c) =>
    list(db, "product").some((p) => p.parent === c.id && p.active),
  )!;
  const found = findGoods(db, "", category.id);
  assert.ok(found.length);
  assert.ok(found.length < findGoods(db, "").length);
  assert.ok(
    draftQuotes(db).every((q) => ["Nháp", "Trả lại"].includes(q.status)),
  );
});

test("the workspace and the bell count the same approvals", () => {
  for (const role of ["director", "manager", "sale"] as const) {
    const seen = scope(db, role),
      turn = myTurn(seen, role).map((r) => r.id);
    const board = figures(seen, role, today, {});
    assert.deepEqual(
      board.approvals.map((r) => r.id),
      turn,
    );
    assert.equal(
      sliceValue(
        board.panels["cho-duyet"],
        board.panels["cho-duyet"].slices[0],
      ),
      turn.length,
    );
    const bell = notices(seen, role, today)
      .filter((n) => n.group === "Chờ tôi duyệt")
      .map((n) => n.record.id);
    assert.deepEqual([...new Set(bell)].sort(), [...turn].sort());
    for (const r of myTurn(seen, role))
      if (docKinds.includes(r.kind as never))
        assert.ok(nextSteps(r, role).some((s) => s.action === "approve"));
  }
  assert.equal(myTurn(db, "director").length, 5);
  assert.equal(myTurn(db, "manager").length, 5);
});

test("low stock opens as a popup with the same number as its chart", () => {
  const stock = inventory(db),
    f = figures(db, "director", today, {}, stock);
  const low = list(db, "product").filter(
    (p) => p.nature === "Hàng hóa" && stock(p.id).available < (p.minStock ?? 0),
  );
  assert.deepEqual(
    f.panels["sap-het"].slices[0].entries.map((e) => e.id).sort(),
    low.map((p) => p.id).sort(),
  );
});

test("the category analysis adds up to the figure it explains", () => {
  for (const brand of ["", "CMECH"])
    for (const period of ["Tháng", "Năm"]) {
      const f = figures(db, "director", today, { period, brand });
      for (const id of ["doanh-so", "da-thu", "con-phai-thu", "co-hoi", "loai"])
        for (const slice of f.panels[id].slices)
          assert.equal(
            sum(byCategory(db, slice.entries, true, brand), (x) => x[1]),
            sliceValue(f.panels[id], slice),
            [id, slice.key, brand, period].join(" "),
          );
    }
  const f = figures(db, "director", today, {}),
    chart = f.panels["loai"].slices.map((s) => [
      s.label,
      sliceValue(f.panels["loai"], s),
    ]);
  assert.deepEqual(
    byCategory(db, f.panels["doanh-so"].slices[0].entries, true).sort(
      (a, b) => b[1] - a[1],
    ),
    chart,
  );
});

test("a slice reports the records that changed and those that left", () => {
  const quote = list(db, "quote").find((q) => q.status === "Chờ duyệt")!;
  const entry = (r: Row): Entry => ({ id: r.id, amount: 0, points: [] });
  const waiting = (from: DB) => ({
    db: from,
    entries: list(from, "quote")
      .filter((q) => q.status === "Chờ duyệt")
      .map(entry),
  });
  assert.deepEqual(compareSlice(waiting(db), waiting(structuredClone(db))), {
    changed: [],
    left: [],
  });
  const noted = after("director", {
    id: "GC-999",
    action: "save",
    data: { kind: "note", target: quote.id, note: "Đã gọi" },
  });
  assert.deepEqual(compareSlice(waiting(db), waiting(noted)).changed, [
    quote.id,
  ]);
  const done = { ...db, [quote.id]: { ...quote, status: "Đã duyệt" } };
  assert.deepEqual(
    compareSlice(waiting(db), waiting(done)).left.map((e) => e.id),
    [quote.id],
  );
});

test("a cancelled activity keeps its history and is no longer work to do", () => {
  const task = list(db, "activity").find(
    (a) => isOpenTask(a) && a.rep === reps[0] && a.date <= today,
  )!;
  assert.throws(() => after("sale", { id: task.id, action: "cancel" }));
  const next = after("sale", {
    id: task.id,
    action: "cancel",
    reason: "Khách đổi kế hoạch",
  });
  assert.equal(next[task.id].status, "Đã hủy");
  assert.equal(next[task.id].reason, "Khách đổi kế hoạch");
  const count = (from: DB) => figures(from, "sale", today, {}).tasks.length;
  assert.equal(count(next), count(db) - 1);
  for (const action of ["finish", "reschedule", "cancel"] as const)
    assert.throws(() =>
      execute(
        next,
        empty(),
        "sale",
        { id: task.id, action, reason: "x", date: today },
        demoNow,
      ),
    );
});

test("a contact can be stopped and reopened, the main one cannot", () => {
  const other = list(db, "contact").find((c) => !c.main && c.active)!,
    main = list(db, "contact").find((c) => c.main && c.active)!;
  const stop = (id: string) =>
    after("director", { id, action: "toggle", reason: "Đã nghỉ việc" });
  assert.equal(stop(other.id)[other.id].active, false);
  assert.throws(() => stop(main.id));
});

test("charts tell a negative value, a zero and a missing one apart", () => {
  const items = [
    { key: "1", label: "Tháng 1", value: 300 },
    { key: "2", label: "Tháng 2", value: -100 },
    { key: "3", label: "Tháng 3", value: 0 },
    { key: "4", label: "Tháng 4", value: 0, missing: true },
  ];
  for (const html of [
    renderToStaticMarkup(
      createElement(Columns, { items, format: String, full: String }),
    ),
    renderToStaticMarkup(createElement(Bars, { items, format: String })),
    renderToStaticMarkup(
      createElement(Lines, {
        items: items.slice(0, 3).map((x) => ({ ...x, prior: null })),
        format: String,
        full: String,
      }),
    ),
  ]) {
    assert.doesNotMatch(html, /(height|width|bottom|left|top):-|NaN/);
    assert.match(html, /vz-zero/);
  }
  const html = renderToStaticMarkup(
    createElement(Columns, { items, format: String, full: String }),
  );
  assert.equal(html.match(/vz-neg/g)?.length, 1);
  assert.equal(html.match(/vz-nil/g)?.length, 1);
  assert.ok(html.includes("Tháng 4 · " + noData));
  assert.equal(short(-250e6), "-250 triệu");
  const only = renderToStaticMarkup(
    createElement(Columns, {
      items: [{ key: "1", label: "Tháng 1", value: -5 }],
      format: String,
      full: String,
    }),
  );
  assert.doesNotMatch(only, /NaN|Infinity|height:-/);
});

test("a document link opens only when it is a web address", () => {
  assert.equal(webLink("https://example.test/a"), "https://example.test/a");
  assert.equal(webLink("javascript:alert(1)"), undefined);
  assert.equal(webLink("KM-12"), undefined);
  assert.equal(webLink(), undefined);
});
