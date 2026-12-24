import test from "node:test";
import assert from "node:assert/strict";
import {
  menu,
  activeRoute,
  badge,
  permittedMenu,
} from "../config/business-menu.config";
import { tags } from "../config/crm-tags.config";
import { validateRegistry } from "../lib/crm/crm-tags.schema";
import {
  getTagsByScreen,
  screenReader,
  validateScreens,
  getTagsByModule,
  formatBadgeTags,
  parseTagString,
} from "../lib/crm/tag-helpers";
test("menu contract", () => {
  assert.deepEqual(
    menu.map((t) => [t.order, t.slug, t.icon]),
    [
      [10, "crm-workspace", "layout-dashboard"],
      [20, "crm-customers", "building-2"],
      [30, "crm-contacts", "contact"],
      [40, "crm-deals", "target"],
      [50, "crm-quotes", "file-text"],
      [60, "crm-orders", "shopping-cart"],
      [70, "crm-activities", "calendar-check"],
      [80, "crm-products", "package"],
      [90, "crm-product-categories", "folders"],
      [100, "crm-pricing-policy", "tags"],
      [110, "crm-reports", "chart-column"],
      [120, "crm-ai-center", "sparkles"],
      [130, "crm-all", "grid-3x3"],
    ],
  );
  assert.deepEqual([null, undefined, -1, 1.1, 0, 1, 99, 100, 101].map(badge), [
    "",
    "",
    "",
    "",
    "",
    "1",
    "99",
    "99+",
    "99+",
  ]);
  assert.ok(activeRoute("/crm/products/42", "/crm/products"));
  assert.ok(!activeRoute("/crm/products2", "/crm/products"));
});
test("empty permissions deny protected menus", () => {
  assert.equal(permittedMenu(new Map()).length, 0);
  assert.equal(
    permittedMenu(new Map([["crm-ai-center", new Set(["read"])]])).length,
    0,
  );
  assert.equal(
    permittedMenu(new Map([["crm-ai-center", new Set(["read", "ai"])]])).length,
    1,
  );
});
test("registry", () => {
  const rows = validateRegistry();
  assert.deepEqual(
    rows.map((t) => t.slug),
    [
      ...menu.map((t) => t.slug),
      ...[
        "action-create",
        "action-import",
        "action-convert-lead",
        "action-from-customer",
        "action-from-deal",
        "action-filter",
        "action-search",
        "action-ai-ad-image",
        "action-ai-report",
        "activity-task",
        "activity-meeting",
        "activity-call",
        "activity-route",
        "product-discount-accumulated",
        "product-discount-order",
        "product-points",
        "report-debt",
        "report-pipeline-pool",
        "report-promotion",
        "report-inventory",
        "report-ecommerce",
      ],
    ],
  );
  assert.deepEqual(
    ["module", "action", "subfeature"].map(
      (k) => rows.filter((r) => r.kind === k).length,
    ),
    [13, 9, 12],
  );
  for (const bad of [
    { id: "bad" },
    { modules: ["other"] },
    { alias: "CKTL" },
    { source: "video_demo" },
    { label: "" },
  ])
    assert.throws(() =>
      validateRegistry([{ ...rows[0], ...bad }, ...rows.slice(1)]),
    );
});
test("parse and format", () => {
  for (const s of [null, "", " ; , \n"])
    assert.deepEqual(parseTagString(s), { slugs: [], unknown: [] });
  assert.deepEqual(
    parseTagString(" CKTL, CKĐH;DOIDIEM\nproduct-points,cktl,unknown"),
    {
      slugs: [
        "product-discount-accumulated",
        "product-discount-order",
        "product-points",
      ],
      unknown: ["cktl", "unknown"],
    },
  );
  const ids = tags.map((t) => t.slug);
  assert.deepEqual(
    parseTagString(formatBadgeTags([...ids, ...ids])).slugs,
    ids,
  );
  assert.deepEqual(getTagsByModule("bad"), []);
  assert.equal(getTagsByModule("crm-products").length, 9);
});
test("test-only ordered fixture", () => {
  assert.throws(() => getTagsByScreen("x"), /chưa/);
  const f = [3, 4, 5, 3, 5, 5, 9, 2, 2, 8].map(
    (n, i) => ["test-" + i, tags.slice(0, n).map((t) => t.slug)] as const,
  );
  assert.equal(validateScreens(f, structuredClone(f)).length, 25);
  assert.deepEqual(screenReader(f)("unknown"), []);
  assert.deepEqual(screenReader(f)("test-1"), tags.slice(0, 4));
  const b = structuredClone(f);
  b[1][1].reverse();
  assert.throws(() => validateScreens(b, f));
  b[0][1].fill("crm-all");
  assert.throws(() => validateScreens(b, b));
});
