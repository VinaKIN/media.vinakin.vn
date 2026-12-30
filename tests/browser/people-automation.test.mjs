import { test } from "node:test";
import assert from "node:assert/strict";
import { fork } from "node:child_process";
import { createRequire } from "node:module";
import { once } from "node:events";
import { pathToFileURL } from "node:url";
const { chromium } = createRequire(import.meta.url)(
  process.env.VK_PLAYWRIGHT || "playwright-core",
);
test(
  "Q96 · chọn gợi ý, giữ ô cũ, đối chiếu theo sổ đang xem",
  { timeout: 120000 },
  async (t) => {
    const browser = await chromium.launch({
      executablePath: process.env.CHROME_BIN,
      headless: true,
    });
    t.after(() => browser.close());
    const p = await browser.newPage({ viewport: { width: 390, height: 860 } });
    const issues = [];
    p.on("pageerror", (e) => issues.push(e.message));
    const base = pathToFileURL("people.html").href;
    await p.goto(base + "?tab=list&sample=248&view=new");
    await p.locator(".pq-hint summary").click();
    await p.locator('[name="name"]').fill("Giữ nguyên");
    await p
      .getByLabel("Nội dung CV")
      .fill("Full name: Minh An\nSĐT: 0900000101\nPhone: 0900000102");
    await p.locator('[data-pick="phone"]').first().check();
    await p.locator('[data-pick="phone"]').last().check();
    assert.equal(
      await p.locator('[data-pick="phone"]').first().isChecked(),
      false,
    );
    await p.locator('[data-pick="name"]').check();
    await p.getByText("Điền các mục đã chọn").click();
    assert.equal(await p.locator('[name="phone"]').inputValue(), "0900000102");
    assert.equal(await p.locator('[name="name"]').inputValue(), "Giữ nguyên");
    await p.goto(base + "?tab=sync&sample=248");
    await p.getByText("Về sổ ban đầu").click();
    const button = p.locator(".pc-counts button").first();
    await button.click();
    assert.equal(await p.getByLabel("Trạng thái gửi").inputValue(), "Chờ gửi");
    await button.click();
    assert.equal(await p.getByLabel("Trạng thái gửi").inputValue(), "");
    await p.getByText("Xem kết quả đối chiếu").click();
    await p.locator(".pc-review .pp-line").first().waitFor();
    for (const width of [320, 390, 768, 1280, 1440]) {
      await p.setViewportSize({ width, height: 870 });
      assert.ok(
        await p.evaluate(
          () => document.documentElement.scrollWidth <= innerWidth + 1,
        ),
        String(width),
      );
    }
    await p.locator(".pc-review button").first().click();
    await p.locator(".pq-body").waitFor();
    assert.deepEqual(issues, []);
  },
);

test(
  "Q96 · Windows OCR cục bộ qua Chrome, ảnh và PDF, chặn sai nguồn và sai tệp",
  { timeout: 140000, skip: process.platform !== "win32" },
  async (t) => {
    const child = fork("scripts/people-lab.ts", [], {
      execArgv: ["--import", "tsx"],
      silent: true,
      windowsHide: true,
    });
    t.after(() => {
      if (child.connected) child.disconnect();
    });
    const [data] = await Promise.race([
      once(child.stdout, "data"),
      once(child, "exit").then(() => {
        throw Error("Không khởi động được OCR");
      }),
    ]);
    const url = String(data).trim(),
      origin = new URL(url).origin;
    const browser = await chromium.launch({
      executablePath: process.env.CHROME_BIN,
      headless: true,
    });
    t.after(() => browser.close());
    const cv = await browser.newPage({
      viewport: { width: 1050, height: 430 },
    });
    await cv.setContent(
      '<div style="font:36px/1.5 Arial;padding:45px">Full name: Minh An<br>Phone: 0900000101<br>Skills: Design</div>',
    );
    const png = await cv.screenshot(),
      jpeg = await cv.screenshot({ type: "jpeg" }),
      pdf = await cv.pdf();
    await cv.setContent('<p style="break-after:page">CV</p>'.repeat(4));
    const tooLong = await cv.pdf();
    const p = await browser.newPage({ viewport: { width: 1280, height: 900 } });
    await p.goto(url);
    assert.ok(
      await p.evaluate(async () => {
        await document.fonts.ready;
        return performance
          .getEntriesByType("resource")
          .some(
            (x) => x.name.includes("Arimo-wght.ttf") && x.decodedBodySize > 0,
          );
      }),
    );
    await p.locator(".pq-hint summary").click();
    const input = p.getByLabel("Đọc CV giả định");
    for (const [name, mimeType, buffer] of [
      ["test.png", "image/png", png],
      ["test.jpeg", "image/jpeg", jpeg],
      ["test.pdf", "application/pdf", pdf],
    ]) {
      await input.setInputFiles({ name, mimeType, buffer });
      await p.locator('[data-pick="name"]').waitFor();
      assert.match(await p.locator(".pq-hint").innerText(), /Minh An/);
      assert.equal(await p.locator('[name="name"]').inputValue(), "");
      await p
        .locator(".pq-hint summary")
        .evaluate((e) => e.scrollIntoView({ block: "start" }));
      if (process.env.PEOPLE_SHOTS)
        await p.screenshot({
          path: process.env.PEOPLE_SHOTS + "/c5-" + name.split(".")[1] + ".png",
        });
      await p.getByText("Bỏ gợi ý").click();
    }
    await p.setViewportSize({ width: 390, height: 870 });
    await input.setInputFiles({
      name: "long.pdf",
      mimeType: "application/pdf",
      buffer: tooLong,
    });
    await p.getByText("Mỗi PDF tối đa 3 trang.").waitFor();
    assert.ok(
      await p
        .locator("dialog[open]")
        .last()
        .evaluate((e) => e.scrollWidth <= e.clientWidth + 1),
    );
    await input.setInputFiles({
      name: "bad.png",
      mimeType: "image/png",
      buffer: Buffer.from("invalid"),
    });
    await p.locator(".pq-hint [role=status]").waitFor();
    assert.equal(await p.locator("[data-pick]").count(), 0);
    const nonce = await p
      .locator('meta[name="people-local"]')
      .getAttribute("content");
    for (const headers of [
      { origin },
      { origin: "https://example.test", "x-people-local": nonce },
    ]) {
      const r = await fetch(origin + "/recognize", {
        method: "POST",
        headers,
        body: png,
      });
      assert.equal(r.status, 403);
    }
  },
);
