import test from "node:test";
import assert from "node:assert/strict";
import { createRequire } from "node:module";
import { resolve } from "node:path";
import { pathToFileURL } from "node:url";

const { chromium } = createRequire(import.meta.url)(
  process.env.VK_PLAYWRIGHT || "playwright-core",
);

test(
  "CRM · Tổng tiềm năng và lịch thu sau khi đã nhận tiền",
  { timeout: 180000 },
  async (t) => {
    const browser = await chromium.launch({
      executablePath: process.env.CHROME_BIN,
    });
    t.after(() => browser.close());
    const ctx = await browser.newContext({
      locale: "vi-VN",
      reducedMotion: "reduce",
      serviceWorkers: "block",
    });
    const errors = [];
    await ctx.route(/^https?:/, (r) => {
      errors.push(new URL(r.request().url()).origin);
      return r.abort();
    });
    const p = await ctx.newPage();
    p.on("pageerror", (e) => errors.push(e.message));
    const url = pathToFileURL(resolve("business.html")).href;
    await p.goto(url + "#crm-customers?tab=Tiềm%20năng");
    for (const role of ["director", "sale"]) {
      await p.evaluate(
        (value) => sessionStorage.setItem("vk.group.position", value),
        role,
      );
      await p.reload();
      const count = p
        .locator("p")
        .filter({ hasText: "ngoài bốn nhóm trên" })
        .first();
      await count.waitFor();
      for (const width of [390, 1280]) {
        await p.setViewportSize({ width, height: 844 });
        await p.evaluate(
          () =>
            new Promise((done) =>
              requestAnimationFrame(() => requestAnimationFrame(() => done())),
            ),
        );
        const box = await count.boundingBox();
        assert.ok(
          box &&
            box.x >= 0 &&
            box.x + box.width <= width + 1 &&
            box.width > 200,
          role + " · " + width,
        );
      }
    }
    await p.goto(url + "#crm-orders?view=ĐH-1205&full=1");
    const click = (name) =>
      p.getByRole("button", { name, exact: true }).first().click();
    await click("Thu & hoàn tiền");
    await click("Lập lịch thu");
    const form = p.locator("dialog[open]").last();
    const qty = form.locator("input[name=qty]");
    await qty.fill("300000000");
    await form.getByRole("button", { name: "Xác nhận", exact: true }).click();
    assert.equal(await qty.isVisible(), true);
    await qty.fill("100000000");
    await form.locator("input[type=date]").fill("2026-12-19");
    await form.getByRole("button", { name: "Xác nhận", exact: true }).click();
    const due = p.getByText(/Hạn 19\/12\/2026 · 100.000.000 đ/).first();
    await due.waitFor();
    await p.reload();
    await due.waitFor();
    await p
      .getByText(/Hạn 20\/12\/2026 · 120.000.000 đ/)
      .first()
      .waitFor();
    assert.deepEqual(errors, []);
  },
);
