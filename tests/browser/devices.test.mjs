import { test } from "node:test";
import assert from "node:assert/strict";
import { pathToFileURL } from "node:url";
import { createRequire } from "node:module";

// Playwright ngoài dự án, chạy trên các trang tĩnh vừa sinh, không dùng tài khoản thật.
const { chromium } = createRequire(import.meta.url)(
  process.env.VK_PLAYWRIGHT || "playwright-core",
);
test("Bố cục VinaKIN theo thiết bị", { timeout: 180000 }, async (t) => {
  const browser = await chromium.launch({
    executablePath: process.env.CHROME_BIN,
    headless: true,
  });
  t.after(() => browser.close());
  const c = await browser.newContext({
    viewport: { width: 390, height: 844 },
    isMobile: true,
    hasTouch: true,
    locale: "vi-VN",
    serviceWorkers: "block",
  });
  await c.route(/^https?:/, (r) => r.abort());
  const p = await c.newPage();
  p.setDefaultTimeout(4200);
  const open = async (file, width = 390, height = 844, query = "") => {
    await p.setViewportSize({ width, height });
    await p.goto(pathToFileURL(file + ".html").href + query);
    await p.waitForTimeout(400);
  };
  const chat = ".vh-float:visible";
  await t.test(
    "Chấm công nhận được chạm ở cả ba nút dưới, không bị chat che khi xoay",
    async () => {
      await open("hr");
      await p.locator(".vh-dock").waitFor({ state: "attached" });
      for (const name of ["Lịch công", "Đơn từ", "Cá nhân"])
        await p
          .getByRole("button", { name, exact: true })
          .filter({ visible: true })
          .first()
          .tap({ trial: true, timeout: 1600 });
      await p.setViewportSize({ width: 844, height: 390 });
      assert.equal(await p.locator(chat).count(), 0);
    },
  );
  await t.test(
    "Trang chủ 360 px vừa khung, vẫn có đường vào tin nhắn",
    async () => {
      await open("home", 360, 800);
      assert.equal(
        await p.evaluate(() => document.documentElement.scrollWidth),
        360,
      );
      assert.equal(
        (await p.locator('a[href="chat.html"]:visible').count()) > 0,
        true,
      );
    },
  );
  await t.test(
    "Marketing có lối chọn ngày đủ lớn thay cho chạm từng điểm",
    async () => {
      for (const file of ["marketing", "marketing-v10"]) {
        await open(file);
        const day = p.getByLabel("Xem khách theo ngày trên biểu đồ");
        await day.waitFor();
        assert.ok((await day.boundingBox()).height >= 40);
        assert.equal(
          await day.locator("option").count(),
          (await p.locator(".dotarea").count()) + 1,
        );
        const links = p.locator(".vbrief button, .vbar .link, .webReview a");
        assert.ok(await links.count());
        assert.ok(
          await links.evaluateAll((a) => a.every((e) => e.offsetHeight >= 40)),
        );
        await day.selectOption({ index: 1 });
        await p.getByText("Ngày 1/12", { exact: true }).first().waitFor();
      }
    },
  );
  await t.test("Thẻ lương đủ chỗ cho nhãn và giá trị đến ô cuối", async () => {
    for (const w of [390, 768]) {
      await open("payroll", w, w === 390 ? 844 : 1024);
      const cells = p.locator(".px-grid tbody td[data-label]");
      await cells.first().waitFor();
      const info = await cells.evaluateAll((a) =>
        a.map((e) => [e.dataset.label, e.clientWidth, e.scrollWidth]),
      );
      assert.ok(info.some((x) => x[0].includes("Tạm ứng")));
      assert.deepEqual(
        info.filter((x) => x[1] < 78 || x[2] > x[1] + 1),
        [],
      );
    }
  });
  await t.test("Nút quản lý ca làm việc có độ tương phản dễ đọc", async () => {
    await open("people");
    const contrast = await p
      .getByRole("link", { name: "Quản lý ca làm việc" })
      .evaluate((e) => {
        const lum = (s) =>
          s
            .match(/\d+/g)
            .slice(0, 3)
            .map((n) => Number(n) / 255)
            .map((v) =>
              v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4,
            )
            .reduce((a, v, i) => a + v * [0.2126, 0.7152, 0.0722][i], 0);
        const s = getComputedStyle(e),
          a = lum(s.color),
          b = lum(s.backgroundColor);
        return (Math.max(a, b) + 0.05) / (Math.min(a, b) + 0.05);
      });
    assert.ok(contrast >= 4.5);
  });
  await t.test(
    "Nút đầu trang Marketing có vùng bấm tối thiểu 40 px",
    async () => {
      for (const f of ["marketing", "marketing-v10"]) {
        await open(f);
        const b = await p
          .getByRole("button", { name: "Mở menu", exact: true })
          .boundingBox();
        assert.ok(b.width >= 40 && b.height >= 40);
      }
    },
  );
  await t.test("Truy cập mục cuối mà không cần đoán cách cuộn", async () => {
    for (const [f, q, sel] of [
      ["payroll", "", ".rk-side nav"],
      ["workflow", "?tab=goals", ".wf-tabs"],
    ]) {
      await open(f, 390, 844, q);
      const more = p.getByRole("button", { name: /^Xem thêm mục/ }).first();
      await more.tap();
      await p.waitForTimeout(220);
      const box = await p
        .locator(sel)
        .first()
        .evaluate((e) => [e.clientWidth, e.scrollWidth]);
      assert.ok(box[0] >= box[1] - 1);
    }
  });

  await t.test(
    "Xoay máy giữ nội dung và các nút vẫn ở trên bàn phím ảo",
    async () => {
      await open("payroll");
      await p.getByRole("button", { name: "Nhập Excel", exact: true }).tap();
      const field = p.locator("textarea:visible").first();
      await field.fill("NV01;10000");
      await p.setViewportSize({ width: 844, height: 390 });
      await p.setViewportSize({ width: 390, height: 844 });
      await field.focus();
      await p.evaluate(() => {
        Object.defineProperty(visualViewport, "height", {
          configurable: true,
          value: 480,
        });
        visualViewport.dispatchEvent(new Event("resize"));
      });
      await p.locator("html[data-vk-keyboard]").waitFor({ state: "attached" });
      await p.waitForTimeout(260);
      assert.equal(await field.inputValue(), "NV01;10000");
      for (const name of [/^Hủy$/, /^Lưu .*dòng/]) {
        const r = await p.getByRole("button", { name }).first().boundingBox();
        assert.ok(r && r.y >= 0 && r.y + r.height <= 481);
      }
    },
  );
});
