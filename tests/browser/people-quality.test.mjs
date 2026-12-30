import { test } from "node:test";
import assert from "node:assert/strict";
import { pathToFileURL } from "node:url";
import { createRequire } from "node:module";
const { chromium } = createRequire(import.meta.url)(
  process.env.VK_PLAYWRIGHT || "playwright-core",
);
test(
  "Q80 · chuẩn hồ sơ, nhận hộ, xem trước, gợi ý và chặn ngoài phạm vi",
  { timeout: 90000 },
  async (t) => {
    const browser = await chromium.launch({
      executablePath: process.env.CHROME_BIN,
      headless: true,
    });
    t.after(() => browser.close());
    const p = await browser.newPage({
      locale: "vi-VN",
      viewport: { width: 1440, height: 930 },
    });
    p.setDefaultTimeout(8400);
    await p.route(/^https?:/, (r) => r.abort());
    const errors = [];
    p.on("pageerror", (e) => errors.push(e.message));
    const nav = async (q) =>
      p.goto(pathToFileURL("people.html").href + "?tab=list&sample=248&" + q);
    const click = (name) =>
      p.getByRole("button", { name, exact: true }).click();
    const last = p.locator("dialog[open]").last();
    const shot = async (tag) => {
      if (process.env.PEOPLE_SHOTS)
        await p.screenshot({
          path: process.env.PEOPLE_SHOTS + "/c4-" + tag + ".png",
        });
    };
    await nav("view=NS235");
    await p.locator(".pq-summary button").first().click();
    await p.locator(".pq-body").waitFor();
    await click("Cập nhật dữ liệu chuẩn");
    await last.locator('input[name="company"]').fill("Công ty mẫu");
    await last.locator('input[name="attendance"]').fill("NS235");
    await click("Lưu dữ liệu chuẩn");
    await p.locator(".pq-grid").getByText("Công ty mẫu").waitFor();
    await p.reload();
    await p.locator(".pq-grid").getByText("Công ty mẫu").waitFor();
    for (const w of [1440, 1280, 768, 390, 320]) {
      await p.setViewportSize({ width: w, height: 850 });
      assert.ok(
        await last.evaluate((el) => el.scrollWidth <= el.clientWidth + 1),
        "Tràn hồ sơ " + w,
      );
      if ([1440, 390].includes(w)) {
        await last.evaluate((el) =>
          Promise.all(
            el
              .getAnimations({ subtree: true })
              .filter((a) => a.effect?.getTiming().iterations === 1)
              .map((a) => a.finished.catch(() => {})),
          ),
        );
        await shot(w);
      }
    }
    await p.setViewportSize({ width: 1280, height: 900 });
    await nav("view=NS235&panel=4");
    await click("Đối chiếu bản giấy CCCD");
    await last.locator('input[name="note"]').fill("BB-01");
    await last.getByRole("checkbox").check();
    await click("Xác nhận đối chiếu");
    await last
      .locator(".pp-box > .pp-line")
      .filter({ hasText: "CCCD" })
      .locator(".pp-badge.good")
      .filter({ hasText: "Đã xác minh" })
      .waitFor();
    await last.locator('select[name="item"]').selectOption("Sơ yếu lý lịch");
    await click("Tạo yêu cầu");
    await click("Nộp bản mới");
    await p.locator(".px-thread input[type=file]").setInputFiles({
      name: "mau.png",
      mimeType: "image/png",
      buffer: Buffer.from(
        "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNk+A8AAQUBAScY42YAAAAASUVORK5CYII=",
        "base64",
      ),
    });
    await click("Xác nhận nộp 1 tệp");
    await click("Xem trước · v1");
    await p.locator("img.pq-preview").waitFor();
    await click("Đóng bản xem · v1");
    await nav("view=NS235&role=NS235");
    await p.locator(".ts-blocked").waitFor();
    await nav("view=NS015&panel=9&role=NS015");
    await last.waitFor();
    assert.equal(await p.locator(".pq-body").count(), 0);
    await nav("view=new");
    await p.getByText("Trợ lý nhập hồ sơ từ CV", { exact: true }).click();
    await p
      .getByLabel("Nội dung CV")
      .fill("Họ tên: Minh An\nĐiện thoại: 0900000101\nCCCD: 123");
    await p.locator('[data-pick="name"]').check();
    await click("Điền các mục đã chọn");
    assert.equal(await last.locator('[name="name"]').inputValue(), "Minh An");
    assert.equal(await last.locator('[name="phone"]').inputValue(), "");
    await nav("view=NS235&panel=9");
    await last.getByRole("button", { name: "Nhập Excel", exact: true }).click();
    const file = p.waitForEvent("download");
    await click("Tải mẫu Excel");
    const template = await file;
    await p.locator(".pp-drop input").setInputFiles({
      name: template.suggestedFilename(),
      buffer: await (
        await import("node:fs/promises")
      ).readFile(await template.path()),
      mimeType:
        "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
    });
    await click("Tiếp theo");
    await click("Kiểm tra dữ liệu");
    await click("Lưu nháp 1 dòng");
    await p.locator(".px-batch summary").waitFor();
    assert.deepEqual(errors, []);
  },
);
