import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { TaskMascot } from "../components/crm/TaskMascot";

const read = (file: string) => readFileSync(file, "utf8");
for (const [action, page] of [
  ["clock", "hr"], ["sales", "business"], ["tasks", "workflow"],
] as const) {
  test(`Linh vật ${page} có ảnh tĩnh mặc định, ảnh động tùy thiết bị và nút ẩn`, () => {
    const path = "assets/mascot2/actions/" + action;
    const html = read(page + ".html");
    assert.ok(html.includes(".vk-character-toggle"));
    for (const portable of [true, false]) {
      const src = (portable ? "" : "/") + path;
      const markup = renderToStaticMarkup(createElement(TaskMascot, { action, portable }));
      assert.ok(markup.includes('src="' + src + '.webp"'));
      assert.ok(markup.includes('srcSet="' + src + '.gif"'));
      assert.ok(markup.includes("(prefers-reduced-motion: no-preference) and (min-width: 361px)"));
      assert.ok(markup.includes('aria-label="Ẩn linh vật VinaKIN"'));
      assert.ok(markup.includes('alt=""'));
    }
    const gif = readFileSync(path + ".gif");
    assert.equal(gif.toString("ascii", 0, 6), "GIF89a");
    assert.deepEqual([gif.readUInt16LE(6), gif.readUInt16LE(8)], [253, 264]);
    assert.equal(readFileSync(path + ".webp").toString("ascii", 8, 12), "WEBP");
    if (page === "hr") {
      const worker = read("hr-sw.js");
      for (const extension of [".gif", ".webp"]) assert.ok(worker.includes(path + extension));
    }
  });
}
