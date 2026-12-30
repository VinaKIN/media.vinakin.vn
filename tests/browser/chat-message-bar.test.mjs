import assert from "node:assert/strict";
import test from "node:test";
import { createRequire } from "node:module";
import { pathToFileURL } from "node:url";
import { resolve } from "node:path";

const { chromium } = createRequire(import.meta.url)(
  process.env.VK_PLAYWRIGHT || "playwright-core",
);

test(
  "Soạn tin · thu gọn khi gõ, giữ nháp, chèn emoji và mở lại trong Chat đầy đủ",
  { timeout: 120000 },
  async (t) => {
    const browser = await chromium.launch({
      executablePath: process.env.CHROME_BIN,
    });
    t.after(() => browser.close());
    const page = await browser.newPage({
      viewport: { width: 1513, height: 734 },
      deviceScaleFactor: 1.25,
      serviceWorkers: "block",
    });
    const errors = [];
    page.on("pageerror", (e) => errors.push(e.message));
    await page.route(/^https?:/, (r) => r.abort());
    await page.goto(pathToFileURL(resolve("home.html")).href);
    await page.locator('.vh-head[data-room="nhom-kinh-doanh"]').click();
    const panel = page.locator('.vh-window[aria-label="VINAKIN CHAT nhanh"]');
    const input = panel.locator(".vh-editor textarea");
    await input.waitFor();
    const button = (area, name) =>
      area.getByRole("button", { name, exact: true });
    const shot = async (area, name) => {
      if (process.env.VK_CHAT_SHOTS)
        await area.screenshot({
          path: resolve(process.env.VK_CHAT_SHOTS, name + ".png"),
        });
    };
    const empty = async (area) => {
      for (const name of [
        "Ghi âm",
        "Chọn ảnh",
        "Nhãn dán",
        "GIF",
        "Biểu tượng cảm xúc",
        "Gửi lượt thích",
      ])
        assert.ok(await button(area, name).isVisible(), name);
    };
    const bar = panel.locator(".vh-entry");
    await empty(bar);
    await shot(panel, "empty");
    const chooser = page.waitForEvent("filechooser");
    await button(bar, "Chọn ảnh").click();
    await (await chooser).setFiles([]);
    await button(bar, "GIF").click();
    await page.keyboard.press("Escape");
    assert.ok(
      await button(bar, "GIF").evaluate((n) => n === document.activeElement),
    );
    await empty(bar);
    await button(bar, "Gửi lượt thích").click();
    await panel
      .locator(".vh-messages article")
      .filter({ hasText: "👍" })
      .last()
      .waitFor();
    await button(bar, "Nhãn dán").click();
    await button(panel, "Gửi nhãn dán Cảm ơn").click();
    await panel
      .locator(".vh-messages .cr-sticker")
      .filter({ hasText: "Cảm ơn" })
      .waitFor();
    await button(bar, "GIF").click();
    await shot(panel, "gifs");
    await button(panel, "Gửi GIF Trái tim").click();
    const gif = panel.locator('.vh-messages img[alt="GIF Trái tim"]').last();
    await gif.waitFor();
    await gif.evaluate((img) => img.decode());
    assert.ok(await gif.evaluate((img) => img.naturalWidth >= 48));
    await input.fill("f");
    await shot(panel, "typing");
    assert.equal(await button(bar, "Ghi âm").count(), 0);
    await button(bar, "Thêm công cụ").click();
    await button(panel, "Đính kèm tệp").waitFor();
    await button(bar, "Thu gọn công cụ").click();
    await input.fill("A B");
    await input.evaluate((n) => n.setSelectionRange(1, 2));
    await button(bar, "Biểu tượng cảm xúc").click();
    await button(panel, "😄").click();
    assert.equal(await input.inputValue(), "A😄B");
    await button(bar, "Gửi nội bộ").click();
    await panel
      .locator(".vh-messages article")
      .filter({ hasText: "A😄B" })
      .waitFor();
    await empty(bar);
    for (const width of [390, 320, 768, 1280]) {
      await page.setViewportSize({ width, height: 710 });
      for (const text of ["", "Tin nhắn ".repeat(26)]) {
        await input.fill(text);
        const size = await bar.evaluate((el) => [
          el.clientWidth,
          el.scrollWidth,
          el.querySelector("textarea").clientWidth,
        ]);
        assert.ok(
          size[0] >= size[1] - 1 && size[2] >= 76,
          JSON.stringify({ width, size }),
        );
        if (width === 390)
          await shot(panel, text ? "mobile-typing" : "mobile-empty");
      }
    }
    await input.fill("Bản nháp chung");
    await panel.locator('a[aria-label="Mở VINAKIN CHAT đầy đủ"]').click();
    const form = page.locator(".vc-compose");
    const full = form.locator('textarea[aria-label="Tin nhắn"]');
    await full.waitFor();
    assert.equal(await full.inputValue(), "Bản nháp chung");
    await shot(form, "full-typing");
    await full.fill("");
    await empty(form);
    await shot(form, "full-empty");
    for (const width of [390, 320, 1280]) {
      await page.setViewportSize({ width, height: 720 });
      await full.waitFor();
      const fit = await form
        .locator(".vm-line")
        .evaluate(
          (el) =>
            el.scrollWidth <= el.clientWidth + 1 &&
            el.querySelector("textarea").clientWidth >= 76,
        );
      assert.ok(fit, "Chat đầy đủ " + width);
      if (width === 320) await shot(form, "full-small");
    }
    await button(form, "GIF").click();
    await button(form, "Gửi GIF Trái tim").click();
    await page.locator('.vc-app img[alt="GIF Trái tim"]').last().waitFor();
    await full.fill("Tin mới");
    await button(form, "Mở chức năng").click();
    await form
      .getByText("Giao việc", { exact: true })
      .waitFor({ state: "attached" });
    await button(form, "Đóng chức năng").click();
    assert.equal(await full.inputValue(), "Tin mới");
    await button(form, "Gửi").click();
    await page.waitForFunction(
      () => document.querySelector(".vc-compose textarea")?.value === "",
    );
    assert.deepEqual(errors, []);
  },
);
