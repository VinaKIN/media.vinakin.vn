import assert from "node:assert/strict";
import test from "node:test";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import Catalog from "../components/crm/Catalog";
import { demoNow } from "../lib/group/demo";
import { seedAll } from "../lib/crm/sales-seed-web";
import { empty, type Role } from "../lib/crm/sales-model";
import { execute, type Command } from "../lib/crm/sales-store";
import {
  defaultLists,
  listKeys,
  offered,
  sameWord,
} from "../modules/settings/public";
const base = seedAll(demoNow);
const run = (role: Role, ...commands: Command[]) =>
  commands.reduce((d, c) => execute(base, d, role, c, demoNow), empty());
const save = (data: Command["data"]): Command => ({
  id: "settings",
  action: "save",
  data,
});

test("lists start without repeated words and hidden words leave the forms", () => {
  for (const key of listKeys) {
    const words = defaultLists[key].map((x) => x.name);
    words.forEach((w, i) =>
      assert.ok(!words.slice(i + 1).some((o) => sameWord(o, w)), key + w),
    );
  }
  const lists = { source: [{ name: "Website" }, { name: "Zalo", off: true }] };
  assert.deepEqual(offered(lists, "source"), ["Website"]);
});

test("a sales manager changes lists, only the director changes the company", () => {
  const lists = { source: [{ name: "Hội chợ" }] },
    company = {
      name: "Công ty mẫu",
      address: "",
      taxId: "",
      phone: "",
      email: "",
      bank: "",
      footer: "",
    };
  assert.doesNotThrow(() => run("manager", save({ lists })));
  assert.throws(() => run("sale", save({ lists })));
  assert.throws(() => run("dealer" as Role, save({ lists })));
  assert.throws(() => run("manager", save({ company })), /Giám đốc/);
  assert.throws(() => run("manager", save({ lists, company })), /Giám đốc/);
  const next = run("director", save({ company }));
  assert.deepEqual(next.rows.settings?.company, company);
});

test("the settings centre opens from its link and has no field for a secret", () => {
  const html = renderToStaticMarkup(
    createElement(Catalog, {
      slug: "crm-all",
      path: "/crm/all",
      portable: true,
      query: { tab: "Thiết lập" },
    } as Parameters<typeof Catalog>[0]),
  );
  assert.match(html, /Tìm thiết lập/);
  assert.match(html, /Danh mục/);
  assert.doesNotMatch(html, /type="password"/);
});
