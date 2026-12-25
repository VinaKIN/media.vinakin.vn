import assert from "node:assert/strict";
import test from "node:test";
import { createElement, type ReactNode } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { SalesProvider } from "../components/crm/useSales";
import { Paper } from "../components/crm/Paper";
import { MissingData } from "../components/crm/DataGaps";
import { demoNow } from "../lib/group/demo";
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
import { localDay } from "../lib/crm/sales-calc";
import { printKinds, printOf } from "../modules/settings/public";
import { gaps } from "../modules/settings/logic/quality";
import { groups, Settings } from "../modules/settings/Settings";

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
const page = (role: Role, params: Record<string, string>, body: ReactNode) =>
  renderToStaticMarkup(
    createElement(
      SalesProvider,
      {
        role,
        slug: "crm-all",
        portable: true,
        initial: params,
      } as Parameters<typeof SalesProvider>[0],
      body,
    ),
  );
const settingsPage = (role: Role, section = "") =>
  page(role, { tab: "Thiết lập", section }, createElement(Settings));

test("N14, N15: Sale chỉ có Thông báo và Giao diện, đại lý không có mục nào của công ty", () => {
  const personal = ["Thông báo", "Giao diện"],
    others = groups
      .flatMap((g) => g.pages)
      .map((p) => p.name)
      .filter((n) => !personal.includes(n));
  const sale = settingsPage("sale");
  for (const name of personal) assert.match(sale, new RegExp("<b>" + name));
  for (const name of others)
    assert.ok(!sale.includes("<b>" + name + "</b>"), name);
  // A typed address opens nothing either.
  for (const p of groups.flatMap((g) => g.pages))
    if (!personal.includes(p.name)) {
      const html = settingsPage("sale", p.key);
      assert.match(html, /không thuộc quyền/, p.key);
      assert.ok(!html.includes("<h2>" + p.name + "</h2>"), p.key);
    }
});

test("Mọi trang Thiết lập vẽ được cho Giám đốc và QLKD, có nơi đang dùng", () => {
  for (const role of ["director", "manager"] as const)
    for (const p of groups.flatMap((g) => g.pages)) {
      const html = settingsPage(role, p.key);
      if (role === "manager" && p.who === "director")
        assert.match(html, /không thuộc quyền/, p.key);
      else assert.ok(html.includes("<h2>" + p.name + "</h2>"), role + p.key);
      assert.doesNotMatch(html, /type="password"/);
      // Cost never shows, whatever the page.
      assert.doesNotMatch(html, /giá vốn|lãi gộp/i);
    }
  for (const key of ["lists", "limits", "holds", "fields", "prints", "intake"])
    assert.match(settingsPage("director", key), /Đang được dùng ở/, key);
});

test("N19: năm mẫu in có đủ cột đã chọn, không in ghi chú nội bộ", () => {
  const secret = "Ghi chú kín 7781",
    order = {
      ...list(base, "order").find((o) => o.lines?.length)!,
      inside: secret,
    } as Row,
    quote = {
      ...list(base, "quote").find((q) => q.lines?.length)!,
      inside: secret,
    } as Row;
  for (const kind of printKinds) {
    const row = kind.startsWith("quote") ? quote : order,
      html = page(
        "director",
        {},
        createElement(Paper, {
          row,
          kind,
          view: {
            ...printOf(undefined, kind),
            closing: "Lời cuối riêng",
            signers: ["Người mua", "Người bán"],
          },
        }),
      );
    assert.ok(html.includes(row.id), kind);
    assert.ok(!html.includes(secret), kind);
    assert.match(html, /Lời cuối riêng/);
    assert.match(html, /Người mua/);
    assert.doesNotMatch(html, /giá vốn|chiết khấu nội bộ/i);
  }
});

test("Chất lượng dữ liệu: đếm đúng hồ sơ thiếu, Sale chỉ đếm của mình", () => {
  const s = session(),
    before = gaps(s.db(), today);
  s.go(
    "director",
    customer("KH901", { legal: "Công ty", rep: reps[1] }),
    customer("KH902", {
      phone: "0900 000 991",
      city: "Hà Nội",
      group: "Đại lý",
      source: "Nguồn lạ",
    }),
    customer("KH903", { phone: "+84900000991", taxId: "0109999999" }),
  );
  const after = gaps(s.db(), today),
    fresh = (key: keyof typeof after) =>
      after[key]
        .map((r) => r.id)
        .filter((id) => !before[key].some((r) => r.id === id));
  assert.deepEqual(fresh("phone"), ["KH901"]);
  assert.deepEqual(fresh("tax"), ["KH901"]);
  assert.deepEqual(fresh("twin"), ["KH902", "KH903"]);
  assert.deepEqual(fresh("words"), ["KH902"]);
  const html = page("sale", {}, createElement(MissingData));
  assert.doesNotMatch(html, /chưa có người phụ trách/);
});
