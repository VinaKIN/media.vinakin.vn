import assert from "node:assert/strict";
import test from "node:test";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { NetworkMap } from "../modules/settings/center/NetworkMap";
import { sites } from "../modules/settings/logic/overview";

const cities = { hn: "Hà Nội", dn: "Đà Nẵng", hcm: "TP.HCM" };

test("F20 · Từng chấm tròn, nhãn và dòng thành phố mở cùng một sơ đồ", () => {
  const html = renderToStaticMarkup(createElement(NetworkMap, {}));
  const map = html.match(/<svg viewBox="0 0 174 212"[\s\S]*?<\/svg>/)?.[0] ?? "";
  assert.equal((map.match(/<a /g) ?? []).length, 3);
  assert.doesNotMatch(map, /aria-hidden="true"/);
  for (const [id, name] of Object.entries(cities)) {
    const links = html.match(/<a [^>]*>/g) ?? [];
    const toCity = links.filter((tag) => tag.includes(`href="#org/${id}"`));
    assert.equal(toCity.length, id === "hn" ? 4 : 3);
    assert.ok(toCity.some((tag) => map.includes(tag) && tag.includes(name)));
  }
});

test("F20 · Điểm đang chọn và mũi tên theo đúng thành phố", () => {
  for (const { id, name } of sites) {
    const html = renderToStaticMarkup(createElement(NetworkMap, { selected: id }));
    const links = html.match(/<a [^>]*>/g) ?? [];
    const arrow = links.find((tag) => tag.includes("Mở sơ đồ tổ chức"));
    assert.ok(arrow?.includes(`href="#org/${id}"`));
    const current = links.filter((tag) => tag.includes('aria-current="location"'));
    assert.ok(current.some((tag) => tag.includes("sc-pin") && tag.includes(name)));
    assert.ok(current.every((tag) => tag.includes(`href="#org/${id}"`)));
  }
});
