import test from "node:test";
import assert from "node:assert/strict";
import { createRequire } from "node:module";
import { resolve } from "node:path";
import { pathToFileURL } from "node:url";

const { chromium } = createRequire(import.meta.url)(
  process.env.VK_PLAYWRIGHT || "playwright-core",
);

test(
  "Marketing B · lọc nhóm, bản nháp, nút tư vấn và xếp lịch",
  { timeout: 180000 },
  async (t) => {
    const browser = await chromium.launch({
      executablePath: process.env.CHROME_BIN,
    });
    t.after(() => browser.close());
    const ctx = await browser.newContext({
      locale: "vi-VN",
      viewport: { width: 1440, height: 920 },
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
    p.setDefaultTimeout(18000);
    await p.addInitScript(() =>
      sessionStorage.setItem("vk.mkt.seat.previewB.director", "Marketing"),
    );
    const url = pathToFileURL(resolve("marketing-pheu.html")).href;
    const area = p.locator(".vstudio");
    const btn = (name) => area.getByRole("button", { name, exact: true });
    const go = async (key) => {
      await p.goto(url + "#" + key);
      await area.waitFor();
    };
    await go("segments");
    await btn("Chọn 104").click();
    await area.getByPlaceholder("Vùng, thương hiệu, kênh…").fill("GERTIO");
    await area.getByText("35 đã chọn", { exact: true }).waitFor();
    await area.locator('[data-drop="Đại lý"] button').first().click();
    await p.waitForFunction(
      () =>
        JSON.parse(localStorage.getItem("vk.b.studio.3012.v1") || "{}")
          .groups?.["Đại lý"]?.length === 35,
    );
    for (const key of ["email-library", "landing-library"]) {
      await go(key);
      const tile = area.locator(".vtile").first();
      await tile.click();
      const text = area.locator(".vblock textarea").first();
      const draft = "Nội dung chưa lưu " + key;
      await text.fill(draft);
      await go("desk");
      await area
        .getByText("Tùy chỉnh bàn làm việc", { exact: true })
        .first()
        .waitFor();
      await go(key);
      await tile.click();
      assert.equal(await text.inputValue(), draft);
      await btn("Xuất HTML").click();
      await area
        .getByText(/Cần điền đường dẫn HTTPS/)
        .first()
        .waitFor();
      await area
        .locator(".vblock")
        .getByRole("button", { name: "Nút bấm", exact: true })
        .first()
        .click();
      await area
        .getByLabel("Liên kết HTTPS khi xuất")
        .fill("https://example.test/form");
      const download = p.waitForEvent("download");
      await btn("Xuất HTML").click();
      assert.match((await download).suggestedFilename(), /\.html$/);
    }
    await go("schedule");
    const tab = async (i) => area.locator(".vtabs button").nth(i).click();
    await tab(0);
    const title = area.locator("input").first();
    await title.fill("Công trình 1");
    await tab(2);
    await btn("Mở trình dựng mẫu").click();
    await p.waitForURL(url + "#email-library");
    await p.goBack();
    await tab(0);
    assert.equal(await title.inputValue(), "Công trình 1");
    await tab(1);
    await area.locator("input").first().fill("12001");
    await tab(4);
    assert.equal(await btn("Lưu kế hoạch thử").isDisabled(), true);
    assert.match(await area.innerText(), /Cần từ 1 đến 12.000/);
    await tab(1);
    await area.locator("input").first().fill("4200");
    await tab(4);
    await btn("Lưu kế hoạch thử").click();
    await btn("Thử bằng địa chỉ giả").waitFor();
    await tab(3);
    assert.match(await btn("T5 8 giờ").innerText(), /Đầy/);
    assert.doesNotMatch(await btn("T5 10 giờ").innerText(), /Đầy/);
    await go("designer");
    await area
      .locator(".vnode")
      .nth(6)
      .locator("button:not(.vgrip)")
      .first()
      .click();
    await area.locator("textarea[name=value]").fill("-1 giờ");
    await btn("Áp dụng").click();
    await btn("Kiểm tra").click();
    await area
      .getByText(/Thời gian chờ phải/)
      .first()
      .waitFor();
    assert.equal(await btn("Khóa phiên bản thử").isDisabled(), true);
    assert.deepEqual(errors, []);
  },
);
