import { test } from "node:test";
import assert from "node:assert/strict";
import { createRequire } from "node:module";
import { existsSync } from "node:fs";
const { chromium } = createRequire(import.meta.url)(
  process.env.VK_PLAYWRIGHT || "playwright-core",
);

test(
  "Chatbot V10 · chỉ đọc bản cũ, soạn và bàn giao riêng, không gọi mạng ngoài",
  { timeout: 120000 },
  async (t) => {
    const browser = await chromium.launch({
      executablePath: process.env.CHROME_BIN,
    });
    t.after(() => browser.close());
    const page = await browser.newPage({
      serviceWorkers: "block",
      locale: "vi-VN",
    });
    page.setDefaultTimeout(12000);
    const base = "http://localhost:3055/";
    const errors = [];
    page.on("pageerror", (e) => errors.push(e.message));
    page.on("console", (e) => {
      if (e.type() === "error") errors.push(e.text().slice(0, 110));
    });
    await page.route("**/*", (r) => {
      const url = new URL(r.request().url()),
        path = url.pathname.slice(1);
      if (
        url.origin + "/" === base &&
        /^(marketing-v10\.html|(assets|fonts)\/[\w./-]+)$/.test(path) &&
        !path.includes("..") &&
        existsSync(path)
      )
        return r.fulfill({ path });
      errors.push("Yêu cầu ngoài trang xem thử");
      return r.abort();
    });
    const open = () => page.goto(base + "marketing-v10.html#chatbot");
    const center = page.locator(".botCenter");
    const tab = (name) => center.getByRole("tab", { name, exact: true });
    const act = (name) => center.getByRole("button", { name, exact: true });
    const store = () => page.evaluate(() => localStorage.getItem("vk_sim_v2"));
    const value = JSON.stringify({
      v: 2,
      convs: {
        a: {
          id: "a",
          sandbox: true,
          name: "Khách thử",
          channel: "zalo",
          msgs: [{ r: "u", t: "Câu cần xem lại" }],
        },
      },
      order: ["a"],
      templates: {
        chao: {
          key: "chao",
          ver: 2,
          title: "Câu thử",
          text: "Bản soạn cũ",
          status: "duyet",
        },
      },
      leads: [],
      unanswered: [],
      connect: { secret: "CANARY" },
    });
    await open();
    await center.waitFor();
    assert.equal(await store(), null);
    await page.evaluate((v) => localStorage.setItem("vk_sim_v2", v), value);
    await page.reload();
    await center.getByText(/Có bản lưu trên máy/).waitFor();
    assert.ok(!(await center.innerText()).includes("Khách thử"));
    await page.evaluate(() => {
      sessionStorage.setItem("vk_static_login", "1");
      localStorage.setItem("vk-cc-theme", "dark");
    });
    await page.reload();
    await center.getByText(/Đang xem bản lưu/).waitFor();
    assert.equal(await center.getByRole("tab").count(), 10);
    for (const width of [1280, 768, 390]) {
      await page.setViewportSize({ width, height: 840 });
      for (const button of await center.getByRole("tab").all()) {
        await button.click();
        assert.equal(await button.getAttribute("aria-selected"), "true");
        assert.equal(
          await center.evaluate(
            (e) =>
              e.scrollWidth <= e.clientWidth + 2 &&
              document.documentElement.scrollWidth <= innerWidth + 2,
          ),
          true,
          await button.innerText(),
        );
        assert.ok(!(await center.innerText()).includes("CANARY"));
      }
    }
    await tab("Tổng quan").click();
    await page.keyboard.press("ArrowRight");
    assert.equal(await tab("Zalo").getAttribute("aria-selected"), "true");
    await center
      .locator(".botConversation")
      .filter({ hasText: "Khách thử" })
      .locator("summary")
      .click();
    await center.locator(".botDialog").getByText("Câu cần xem lại").waitFor();
    await tab("Kịch bản").click();
    await center.locator(".botScript summary").click();
    await act("Dùng làm mẫu V10").click();
    assert.equal(
      await center.locator("textarea[name=body]").inputValue(),
      "Bản soạn cũ",
    );
    await center.locator("textarea[name=body]").fill("Bản soạn V10");
    await act("Lưu cấu hình thử").click();
    await center.getByText("Bản soạn V10", { exact: true }).waitFor();
    await page.reload();
    await tab("Kịch bản").click();
    await center.getByText("Bản soạn V10", { exact: true }).waitFor();
    assert.equal(await store(), value);
    await act("Thử kịch bản").click();
    await center.getByLabel("Câu hỏi thử").fill("Câu cần bàn giao");
    await act("Thử trả lời").click();
    await act("Chuyển hội thoại cho nhân viên").click();
    await page.waitForURL("**#social-media");
    await page
      .getByText(/Câu cần bàn giao/)
      .first()
      .waitFor();
    assert.equal(await store(), value);
    await page.evaluate(() => localStorage.setItem("vk_sim_v2", "{broken"));
    await open();
    await center.getByText(/Không đọc được định dạng/).waitFor();
    assert.equal(await store(), "{broken");
    assert.equal(await center.locator('a[href*="legacy-adv"]').count(), 0);
    await page.evaluate(() =>
      sessionStorage.setItem("vk.mkt.seat.v10.director", "Sale"),
    );
    await page.reload();
    await page.locator("main").waitFor();
    assert.equal(await center.count(), 0);
    assert.deepEqual(errors, []);
  },
);
