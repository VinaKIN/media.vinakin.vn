import test from "node:test";
import assert from "node:assert/strict";
import { createRequire } from "node:module";
import { resolve } from "node:path";
import { pathToFileURL } from "node:url";
const { chromium } = createRequire(import.meta.url)(
  process.env.VK_PLAYWRIGHT || "playwright-core",
);
test(
  "Marketing B • thao tác studio không ra mạng",
  { timeout: 160000 },
  async (t) => {
    const b = await chromium.launch({ executablePath: process.env.CHROME_BIN });
    t.after(() => b.close());
    const url = pathToFileURL(resolve("marketing-pheu.html")).href;
    const ctx = await b.newContext({
      locale: "vi-VN",
      viewport: { width: 1440, height: 920 },
      reducedMotion: "reduce",
    });
    const calls = [],
      errors = [];
    await ctx.route(/^https?:/, (r) => {
      calls.push(new URL(r.request().url()).origin);
      return r.abort();
    });
    ctx.on("page", (p) => {
      p.on("pageerror", (e) => errors.push(e.message));
      p.setDefaultTimeout(12000);
    });
    const p = await ctx.newPage();
    const area = p.locator(".vstudio"),
      btn = (name) => area.getByRole("button", { name, exact: true }),
      zone = (label) => area.locator('[data-drop="' + label + '"]');
    async function go(route) {
      await p.goto(url + "#" + route);
      await area.waitFor({ state: "visible" });
      await p.waitForTimeout(200);
    }
    const state = () =>
      p.evaluate(() =>
        JSON.parse(localStorage.getItem("vk.b.studio.3012.v1") || "{}"),
      );
    const saved = () =>
      area
        .getByText(/Đã lưu trên máy/)
        .first()
        .waitFor();
    await go("desk");
    await btn("Tùy chỉnh bàn làm việc").click();
    await btn("Di chuyển Bài của tôi").dragTo(zone("Chờ duyệt"));
    await saved();
    assert.equal((await state()).layouts["Giám đốc:0"][0].key, "4");
    await p.reload();
    await area.waitFor();
    assert.match(
      await area.locator(".vwidget").first().innerText(),
      /Bài của tôi/,
    );
    await go("board");
    const other = await ctx.newPage();
    await other.goto(url + "#board");
    await other.locator(".vstudio").waitFor();
    await btn("Di chuyển Góc nhà tràn nắng").dragTo(zone("Viết bài"));
    await saved();
    assert.equal((await state()).posts[0].stage, 1);
    await other
      .locator(".vcol")
      .first()
      .getByText("Viết bài →")
      .first()
      .click();
    await other.getByText(/thay đổi ở thẻ khác/).waitFor();
    await other.close();
    await btn("Hoàn tác").click();
    await p.waitForTimeout(250);
    assert.equal((await state()).posts[0].stage, 0);
    const grip = btn("Di chuyển Góc nhà tràn nắng");
    await grip.focus();
    for (const key of ["Space", "ArrowRight", "ArrowRight", "Space"])
      await p.keyboard.press(key);
    await p.waitForTimeout(240);
    assert.equal((await state()).posts[0].stage, 1);
    await go("planner");
    await btn("Di chuyển Màu khung Champagne").dragTo(zone("Huy T2"));
    await saved();
    assert.equal((await state()).posts[8].day, 0);
    await go("schedule");
    assert.match(await area.innerText(), /3.000 email/);
    await btn("Di chuyển Ra mắt hệ cửa GERTIO").dragTo(zone("T2 22 giờ"));
    await area.getByText(/Ngoài khung/).waitFor();
    await btn("Di chuyển Ra mắt hệ cửa GERTIO").dragTo(zone("T2 8 giờ"));
    assert.match(await area.innerText(), /T2 · 08:00/);
    await btn("5 Kiểm tra").click();
    await btn("Lưu kế hoạch thử").click();
    await btn("Thử bằng địa chỉ giả").click();
    await btn("Chạy thử thêm 1 giờ").click();
    await p.waitForTimeout(350);
    assert.equal((await state()).trial.receipts.length, 1200);
    await btn("Dừng khẩn cấp").click();
    await p.waitForTimeout(150);
    assert.equal((await state()).trial.stopped, true);
    await go("designer");
    await btn("Kiểm tra").click();
    await area.getByText(/Đã kiểm tra/).waitFor();
    await btn("Chạy thử").click();
    await btn("Bước tiếp").click();
    await go("email-library");
    await area.locator(".vtile").first().click();
    await area.locator(".vblock textarea").first().fill("Tiêu đề thử");
    await saved();
    assert.equal(
      (await state()).docs["email-GERTIO-0"].blocks[0].text,
      "Tiêu đề thử",
    );
    await go("segments");
    await area.getByText("Hủy nhận thử", { exact: true }).first().click();
    await saved();
    assert.equal((await state()).unsub.length, 1);
    await p.evaluate(() =>
      sessionStorage.setItem("vk.mkt.seat.previewB.director", "Quản trị"),
    );
    await p.goto(url + "#permissions");
    await p.reload();
    await area.getByText("Quyền Marketing", { exact: true }).first().waitFor();
    await btn("+ Tạo nhóm quyền").click();
    await area.getByLabel("Tên nhóm quyền").fill("Trưởng phòng");
    await area.getByLabel("Duyệt và cho đăng").check();
    await btn("Lưu thay đổi").click();
    await saved();
    assert.equal((await state()).profiles.at(-1).name, "Trưởng phòng");
    console.log(
      "Drag, keyboard, conflict, plan, graph, autosave, unsubscribe and profiles OK",
    );

    await p.evaluate(() =>
      sessionStorage.setItem("vk.mkt.seat.previewB.director", "Sale"),
    );
    await p.reload();
    await p.goto(url + "#pipeline");
    await p.getByText(/Chưa có quyền sử dụng/).waitFor();
    assert.equal(await p.locator(".vstudio .vcol").count(), 0);
    assert.deepEqual(calls, []);
    assert.deepEqual(errors, []);
  },
);
