import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";
import { runInNewContext } from "node:vm";

const html = readFileSync("crm-guide/excel.html", "utf8");
const code = readFileSync("crm-guide/prepare.js", "utf8");
const ids = ["sample", "download", "file"] as const;

test("Excel 7 mốc · không nhận thao tác trước khi bộ đọc sẵn sàng", () => {
  for (const id of ids) {
    const tag = html.match(new RegExp('<(?:button|input) id="' + id + '"[^>]*>'))?.[0];
    assert.ok(tag && /\bdisabled\b/.test(tag), id);
  }
  for (const ready of [false, true]) {
    let wired = false;
    const controls = ids.map(id => ({
      id, disabled: true, onclick: null, onchange: null,
    }));
    const status = { textContent: "" };
    const document = {
      getElementById: (id: string) =>
        id === "status" ? status : controls.find(c => c.id === id),
      querySelectorAll() {
        wired = controls.every(c => typeof (c.onclick ?? c.onchange) === "function");
        return controls;
      },
    };
    const VKSheet = ready ? { readSheets() {}, writeXlsx() {} } : undefined;
    runInNewContext(code, { document, VKSheet });
    assert.ok(controls.every(c => c.disabled === !ready));
    if (ready) {
      assert.ok(wired);
      assert.equal(status.textContent, "");
    } else {
      assert.match(status.textContent, /tải lại/i);
    }
  }
});
