import { test } from "node:test";
import assert from "node:assert/strict";
import { createRequire } from "node:module";
import { resolve } from "node:path";
import { pathToFileURL } from "node:url";

const { chromium } = createRequire(import.meta.url)(
  process.env.VK_PLAYWRIGHT || "playwright-core",
);

test("Marketing B · hủy ở Phân nhóm và phản hồi trước hạn đều dừng thư sau Form", { timeout: 120000 }, async t => {
  const b = await chromium.launch({ executablePath: process.env.CHROME_BIN });
  t.after(() => b.close());
  const ctx = await b.newContext({ locale: "vi-VN", serviceWorkers: "block", reducedMotion: "reduce" });
  const errors = [];
  await ctx.route(/^https?:/, req => { errors.push("Có yêu cầu ra ngoài"); return req.abort(); });
  const p = await ctx.newPage();
  p.on("pageerror", e => errors.push(e.message));
  p.setDefaultTimeout(16000);
  await p.addInitScript(() => sessionStorage.setItem("vk.mkt.seat.previewB.director", "Marketing"));
  const at = Date.parse("2026-12-28T09:00:00+07:00");
  await p.clock.setFixedTime(at);
  const url = pathToFileURL(resolve("marketing-pheu.html")).href;
  const go = async hash => {
    await p.goto(url + "#" + hash);
    await p.locator("main footer").first().waitFor({ state: "attached" });
  };
  const main = p.locator("main");
  const click = async name => main.getByRole("button", { name, exact:true }).first().click();
  for (const n of [1,2,3]) {
    await go("form");
    const f = main.locator("form").filter({has:p.locator("input[name=name]")}).last();
    await f.locator("[name=name]").fill("Khách kiểm tra " + n);
    await f.locator("[name=email]").fill("kiemtra" + n + "@example.test");
    await f.locator("[name=brand]").selectOption("GERTIO");
    await f.getByPlaceholder("VD. Villa Tây Hồ").fill("Dự án " + n);
    await f.locator("select").last().selectOption("Đà Nẵng");
    await f.locator("[name=opt]").check();
    await click("Gửi biểu mẫu thử");
    await main.getByText(/Đã ghi nhận nguồn và địa bàn/).waitFor();
    await go("segments");
  }
  await main.getByPlaceholder("Vùng, thương hiệu, kênh…").fill("Khách kiểm tra 1");
  await click("Hủy nhận thử");
  await main.getByText("Đã hủy trong bản thử").first().waitFor();
  await go("intake");
  await click("Khách kiểm tra 2");
  await click("Khách phản hồi");
  await main.getByText(/Marketing · Khách phản hồi/).first().waitFor();
  await p.clock.setFixedTime(at + 120000);
  await p.reload();
  await go("workflow");
  await main.getByText(/Gửi thử · Email/).first().waitFor();
  const content = (await main.innerText()).replace(/\s+/g, " ");
  assert.match(content, /Khách kiểm tra 1 · NK-00001 Đã chặn/);
  assert.match(content, /Khách kiểm tra 2 · NK-00002 Đã chặn/);
  assert.match(content, /Khách kiểm tra 3 · NK-00003 Chờ tương tác/);
  assert.deepEqual(errors, []);
});
