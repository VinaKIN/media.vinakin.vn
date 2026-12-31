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

test(
  "Hai tab · trả phiếu Marketing khi Sale đang mở hộp chuyển khách",
  { timeout: 120000 },
  async (t) => {
    const browser = await chromium.launch({
      executablePath: process.env.CHROME_BIN,
    });
    t.after(() => browser.close());
    const ctx = await browser.newContext({
      locale: "vi-VN",
      serviceWorkers: "block",
      reducedMotion: "reduce",
      viewport: { width: 1440, height: 900 },
    });
    const errors = [];
    // Share one origin. Serve only the two pages and their local assets.
    const origin = "https://crm.example.test/";
    const sales = origin + "business.html#crm-customers?tab=Tiềm%20năng";
    const marketing = origin + "marketing-v10.html#leads";
    await ctx.route(/^https?:/, (route) => {
      const url = route.request().url().split(/[?#]/)[0];
      for (const file of [
        "business.html",
        "marketing-v10.html",
        "assets/logo/vinakin-logo.svg",
        "assets/crm/navigation.css",
        "assets/mascot2/bubble/vk-bub-dung.webp",
        "fonts/arimo/Arimo-wght.ttf",
      ])
        if (url === origin + file)
          return route.fulfill({ path: resolve(file) });
      errors.push(new URL(url).origin);
      return route.abort();
    });
    ctx.on("page", (page) =>
      page.on("pageerror", (e) => errors.push(e.message)),
    );
    const p = await ctx.newPage();
    const click = (page, name) =>
      page.getByRole("button", { name, exact: true }).first().click();
    const company = "Tổ chức thử",
      project = "Công trình thử",
      ward = "Phường thử";
    await p.addInitScript(() =>
      sessionStorage.setItem("vk.mkt.seat.v10.director", "Marketing"),
    );
    await p.goto(marketing);
    await click(p, "Lead Data");
    await click(p, "Tạo Lead");
    const form = p.locator("form:visible").last();
    await form.getByLabel("Họ tên").fill("Khách bàn giao thử");
    await form
      .getByRole("textbox", { name: "Email" })
      .fill("chuyen-phieu@example.test");
    await form.getByLabel(/Thương hiệu/).selectOption({ label: "GERTIO" });
    await form.getByLabel(/Loại hàng/).selectOption({ label: "Cửa nhôm kính" });
    await form.getByLabel(/Tỉnh/).selectOption({ label: "Hà Nội" });
    await form.getByLabel("Công ty").fill(company);
    await form.getByPlaceholder("VD. Villa Tây Hồ").fill(project);
    await form.getByLabel(/Phường/).fill(ward);
    await click(p, "Lưu Lead");
    await p.getByText("Xem phiếu bàn giao", { exact: true }).first().waitFor();
    await p.evaluate(() => sessionStorage.setItem("vk.group.position", "sale"));
    const open = async () => {
      await p.goto(sales);
      const block = p
        .locator("details")
        .filter({ hasText: "Nhu cầu đã bàn giao" })
        .first();
      await block.locator("summary").click();
      return block;
    };
    const panel = await open();
    await panel.getByRole("link", { name: /Khách bàn giao thử/ }).click();
    const take = p.getByRole("button", { name: "Nhận bàn giao", exact: true });
    await take.click();
    await take.waitFor({ state: "hidden" });
    const source = p.url();
    await open();
    await click(p, "Tiếp nhận vào Kinh doanh");
    await p.waitForURL(/MKT-V10-NK-/);
    const rows = () =>
      p.evaluate(
        () => JSON.parse(localStorage.getItem("vk.crm.demo.sales.v1")).rows,
      );
    const lead = Object.values(await rows()).find(
      (r) => r.kind === "lead" && r.email === "chuyen-phieu@example.test",
    );
    assert.deepEqual(
      [lead.org, lead.place, lead.ward],
      [company, project, ward],
    );
    for (const stage of ["Đang liên hệ", "Đủ điều kiện"]) {
      const step = p.getByRole("button", { name: stage, exact: true }).first();
      if (await step.isVisible()) await step.click();
    }
    await click(p, "Chuyển thành khách");
    const dialog = p.locator("dialog[open]").last();
    await dialog
      .locator("select[name=group]")
      .selectOption({ label: "Nhà thầu" });
    const before = await rows();
    const other = await ctx.newPage();
    await other.addInitScript(() =>
      sessionStorage.setItem("vk.group.position", "sale"),
    );
    await other.goto(source);
    await other
      .locator("summary")
      .filter({ hasText: "Trả về Marketing" })
      .first()
      .click();
    await other.getByLabel("Cần bổ sung gì?").fill("Cần xác minh địa chỉ");
    await click(other, "Trả đúng nhu cầu");
    await other
      .getByText(/Đã trả về Marketing/)
      .first()
      .waitFor();
    await click(dialog, "Chuyển");
    await p.locator("select[name=group]").waitFor({ state: "hidden" });
    await p.reload();
    await p
      .getByText("Chờ bổ sung từ Marketing", { exact: true })
      .filter({ visible: true })
      .first()
      .waitFor();
    assert.equal(
      await p
        .getByRole("button", { name: "Chuyển thành khách", exact: true })
        .count(),
      0,
    );
    assert.deepEqual(await rows(), before);
    await p.goto(sales);
    await p
      .locator("tr:visible")
      .filter({ hasText: "Khách bàn giao thử" })
      .filter({ hasText: "Chờ bổ sung từ Marketing" })
      .first()
      .waitFor();
    assert.deepEqual(errors, []);
  },
);
