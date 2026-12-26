import { strict as assert } from "node:assert";
import { readFileSync } from "node:fs";
import { test } from "node:test";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { TaskMascot, type MascotAction } from "../components/crm/TaskMascot";

const files: MascotAction[] = ["calendar", "profile", "message", "payslip"];

test("Bốn tác vụ bổ sung có ảnh tĩnh, ảnh động chạy một lần và nút ẩn", () => {
  for (const action of files) {
    const stem = "assets/mascot2/actions/" + action;
    const gif = readFileSync(stem + ".gif");
    assert.equal(gif.toString("ascii", 0, 6), "GIF89a");
    assert.deepEqual([gif.readUInt16LE(6), gif.readUInt16LE(8)], [253, 264]);
    assert.equal(gif.includes(Buffer.from("NETSCAPE2.0")), false);
    assert.equal(readFileSync(stem + ".webp").toString("ascii", 8, 12), "WEBP");
    for (const portable of [true, false]) {
      const src = (portable ? "" : "/") + stem;
      const html = renderToStaticMarkup(createElement(TaskMascot, { action, portable }));
      assert.ok(html.includes('src="' + src + '.webp"'));
      assert.ok(html.includes('srcSet="' + src + '.gif"'));
      assert.ok(html.includes("prefers-reduced-motion: no-preference"));
      assert.ok(html.includes('aria-label="Ẩn linh vật VinaKIN"'));
    }
  }
});
