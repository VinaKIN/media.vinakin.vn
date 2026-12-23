import test from "node:test";
import assert from "node:assert/strict";
import { demoNow } from "../lib/group/demo";
import { seed } from "../lib/crm/sales-seed";
import { empty, list, type DB, type Role } from "../lib/crm/sales-model";
import { execute, scope } from "../lib/crm/sales-store";
import {
  confirmed,
  debt,
  inventory,
  localDay,
  stats,
  sum,
  total,
} from "../lib/crm/sales-calc";
import { reps } from "../lib/crm/presentation";
import { sliceValue } from "../lib/crm/dashboard";
import {
  figures,
  pinId,
  readPin,
  watched,
  type Figures,
} from "../lib/crm/workspace";
import { quietBuckets, untilBirthday } from "../lib/crm/board-panels";
import { pack, type Pin, type Size } from "../lib/crm/layout";

const base = seed(demoNow),
  today = localDay(demoNow),
  roles: Role[] = ["director", "manager", "sale"],
  periods = ["Tuần", "Tháng", "Quý", "Năm"];
const all = (f: Figures, id: string) =>
  sum(f.panels[id].slices, (s) => sliceValue(f.panels[id], s));

test("B6: every block agrees with the report figures, for 3 roles and 4 periods", () => {
  for (const role of roles)
    for (const period of periods) {
      const db = scope(base, role),
        f = figures(db, role, today, { period }),
        where = role + " " + period,
        own = list(db, "order").filter(
          (o) => role !== "sale" || o.rep === reps[0],
        ),
        card = stats(own, f.from, f.to, today);
      for (const id of ["doanh-so", "nhan-vien", "loai", "ma", "hang"])
        assert.equal(all(f, id), card.sales, where + " " + id);
      assert.equal(all(f, "don-hang"), card.count, where);
      assert.equal(all(f, "da-thu"), card.paid, where);
      assert.equal(all(f, "con-phai-thu"), card.debt, where);
      assert.equal(all(f, "tuoi-no"), sum(own, debt), where);
      assert.equal(
        sliceValue(f.panels["luy-ke"], f.panels["luy-ke"].slices.at(-1)!),
        card.sales,
        where,
      );
      const open = list(db, "deal").filter(
        (d) => d.status === "Đang mở" && f.own(d),
      );
      assert.equal(all(f, "co-hoi"), sum(open, total), where);
      assert.equal(all(f, "buoc"), sum(open, total), where);
      const customers = all(f, "khach-cua");
      for (const id of ["khach-nhom", "khach-nguon", "khach-tinh", "khach-lau"])
        assert.equal(all(f, id), customers, where + " " + id);
    }
});
test("Sale never meets another person's name or records", () => {
  const db = scope(base, "sale");
  for (const period of periods) {
    const f = figures(db, "sale", today, { period, scope: "Toàn công ty" });
    for (const [id, panel] of Object.entries(f.panels))
      for (const s of panel.slices) {
        assert.ok(!reps.slice(1).some((r) => s.label.includes(r)), id);
        for (const e of s.entries) assert.equal(db[e.id]?.rep, reps[0], id);
      }
  }
});
test("Customer and work boards count what they say", () => {
  const f = figures(base, "director", today, {});
  const placed = list(base, "order").filter(
    (o) => confirmed(o) && o.date >= "2026-12-01" && o.date <= today,
  );
  assert.equal(all(f, "khach-cua"), 40);
  assert.equal(
    all(f, "khach-mua"),
    new Set(placed.map((o) => o.customer)).size,
  );
  assert.equal(f.panels["khach-lau"].slices.length, quietBuckets.length);
  const top = f.panels["khach-top"].slices.map((s) =>
    sliceValue(f.panels["khach-top"], s),
  );
  assert.ok(top.length <= 10);
  assert.deepEqual(
    top,
    top.slice().sort((a, b) => b - a),
  );
  const open = list(base, "activity").filter((a) => a.status !== "Hoàn thành");
  assert.equal(
    sum(
      ["nhiem-vu", "lich-hen", "cuoc-goi", "di-tuyen", "viec-bao-gia"],
      (id) => all(f, id),
    ),
    open.filter((a) => a.date <= today).length,
  );
  const week = f.panels["bay-ngay"].slices,
    days = sum(
      week.filter((s) => !s.key.includes("~")),
      (s) => s.entries.length,
    );
  assert.equal(
    sum(
      week.filter((s) => s.key.includes("~")),
      (s) => s.entries.length,
    ),
    days,
  );
});
test("birthdays wrap over the new year and bad text is ignored", () => {
  assert.equal(untilBirthday("18/12", today), 0);
  assert.equal(untilBirthday("1/1", today), 14);
  assert.equal(untilBirthday("17/12", today), 364);
  assert.equal(untilBirthday("31/02", today), null);
  assert.equal(untilBirthday("29/02", today), 72);
  assert.equal(untilBirthday("tháng 6", today), null);
  assert.equal(untilBirthday(undefined, today), null);
});
test("a late finish counts as late, and repeats start clean", () => {
  const late = list(base, "activity").find(
    (a) =>
      a.status !== "Hoàn thành" && a.date < today && a.date >= "2026-12-01",
  )!;
  const done = execute(
    base,
    empty(),
    "director",
    { id: late.id, action: "finish", reason: "Đã xong" },
    demoNow,
  );
  assert.equal(done.rows[late.id].handled, today);
  const keys = (db: DB) =>
    figures(db, "director", today, {}).panels["dung-han"].slices.flatMap((s) =>
      s.entries.map((e) => e.id),
    );
  assert.ok(!keys({ ...base, ...done.rows }).includes(late.id));
});
test("watched items follow their value and vanish with the permission", () => {
  const stock = inventory(base),
    order = list(base, "order").find((o) => o.rep === reps[1] && debt(o))!;
  const pin = (type: Pin["type"], id: string): Pin => ({
    type,
    id,
    base: 1,
    at: today,
  });
  const id = pinId("nhan-vien", reps[1], { period: "Tháng", scope: "" });
  assert.deepEqual(readPin(id), {
    panel: "nhan-vien",
    key: reps[1],
    search: "period=Th%C3%A1ng",
    conditions: { period: "Tháng" },
  });
  const pins = [
    pin("metric", id),
    pin("record", order.id),
    pin("metric", "khong-co~all"),
    pin("metric", "constructor~x"),
    pin("record", "KHONG-CO"),
    pin("metric", pinId("doanh-so", "all", {})),
  ];
  const seen = watched(pins, base, "director", today, stock);
  assert.deepEqual(
    seen.map((x) => x.value),
    [1300e6, debt(order), 4860e6],
  );
  const sale = watched(pins, scope(base, "sale"), "sale", today, stock);
  assert.deepEqual(
    sale.map((x) => x.value),
    [1520e6],
  );
  assert.ok(!JSON.stringify(sale.map((x) => x.label)).includes(reps[1]));
});
test("packed blocks fill every row at every width", () => {
  const sizes: Size[] = [1, 2, 3];
  for (let n = 0; n < 200; n++) {
    const list = Array.from(
      { length: 1 + (n % 9) },
      (_, i) => sizes[(n * 7 + i * 5 + ((n >> 2) ^ i)) % 3],
    );
    for (const columns of [2, 3]) {
      let used = 0;
      for (const span of pack(list, columns)) {
        used += span;
        assert.ok(used <= columns);
        if (used === columns) used = 0;
      }
      assert.equal(used, 0);
    }
  }
});
