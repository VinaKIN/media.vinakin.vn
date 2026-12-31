import { test } from "node:test";
import { createRequire } from "node:module";
import { pathToFileURL } from "node:url";
import assert from "node:assert/strict";
const { chromium } = createRequire(import.meta.url)(
  process.env.VK_PLAYWRIGHT || "playwright-core",
);

async function start(t) {
  const browser = await chromium.launch({
    executablePath: process.env.CHROME_BIN,
  });
  const p = await browser.newPage({
    viewport: { width: 1440, height: 920 },
    locale: "vi-VN",
    serviceWorkers: "block",
  });
  const errors = [];
  p.on("pageerror", (e) => errors.push(e.message));
  p.setDefaultTimeout(20000);
  await p.route(/^https?:/, (r) => {
    errors.push(r.request().url().split("?")[0]);
    return r.abort();
  });
  t.after(async () => {
    await browser.close();
    assert.deepEqual(errors, []);
  });
  const url = pathToFileURL("workflow.html").href;
  const nav = async (part = "home") => {
    await p.goto(url + "?studio=" + part);
    await p.locator(".aw main h1").waitFor();
  };
  const main = p.locator(".aw main");
  const act = async (name) =>
    main
      .locator('[data-c="' + name + '"]')
      .first()
      .click();
  const button = (name) =>
    main.getByRole("button", { name, exact: true }).first();
  const board = main.locator(".vk-board");
  return { p, nav, main, act, button, board };
}

test("Tổng quan Tự động hóa • ứng dụng, lịch sử, thiết kế và biểu mẫu liên kết đúng nguồn", async (t) => {
  const { p, nav, main, act } = await start(t);
  await nav();
  await main.locator(".vb-tile").first().waitFor();
  assert.equal(await main.locator(".vb-tile").count(), 5);
  await main.locator("#source").selectOption("0");
  const n = Number(await main.locator(".metric .num").first().innerText());
  assert.ok(n > 0);
  const link = main.locator('[data-c="appRuns:0"]').last();
  assert.equal((await link.innerText()).trim(), n + " lượt");
  await main.locator(".metric").first().click();
  assert.equal(await main.locator("#source").inputValue(), "0");
  assert.ok(
    (await main.locator(".pack small").first().innerText()).startsWith(
      n + " lượt",
    ),
  );
  await act("quickState:pending");
  await main
    .getByText(/DH-052/)
    .first()
    .waitFor();
  await nav("home&source=0");
  await act("sourceFlows:0");
  assert.equal(await main.locator("#source").inputValue(), "0");
  await act("quickState:on");
  assert.equal(await main.locator("#filter").inputValue(), "on");
  await nav();
  await act("sourceSamples:1");
  assert.equal(await main.locator("#source").inputValue(), "1");
  await nav("connect");
  await act("appRuns:2");
  assert.equal(await main.locator("#source").inputValue(), "2");
  await nav("home&range=custom&days=40-40&source=5");
  await main.locator(".studio-empty").first().waitFor();
  assert.equal(await main.locator(".studio-rate").innerText(), "—");
  await act("scopeReset");
  assert.equal(await main.locator("#range").inputValue(), "7");
  assert.equal(await main.locator("#source").inputValue(), "");
  await nav("flows");
  const drop = async (file) =>
    main.evaluate((el, file) => {
      const dt = new DataTransfer();
      dt.items.add(
        new File(
          [
            "Tên luồng,Thư mục,Tên mẫu\nLuồng kiểm thử,Nhân sự,Báo người duyệt đơn nghỉ",
          ],
          file,
          { type: "text/csv" },
        ),
      );
      for (const type of ["dragover", "drop"])
        el.dispatchEvent(
          new DragEvent(type, {
            dataTransfer: dt,
            bubbles: true,
            cancelable: true,
          }),
        );
    }, file);
  await drop("wrong.exe");
  assert.equal(await p.locator(".aw #pop[open]").count(), 0);
  await drop("thu.csv");
  await p.locator(".aw #pop[open] .review-line").first().waitFor();
  await p.keyboard.press("Escape");
  await nav("flows&role=director");
  await drop("thu.csv");
  assert.equal(await p.locator(".aw #pop[open]").count(), 0);
});

test("Bố cục Tự động hóa • mặc định, cá nhân, kéo, đổi rộng, ẩn, hủy và khôi phục", async (t) => {
  const { p, nav, button, board } = await start(t);
  const cards = board.locator(".vb-tile");
  const ids = () =>
    cards.evaluateAll((nodes) => nodes.map((x) => x.dataset.tile));
  await nav("settings&section=layout");
  await board.locator(".vb-config summary").click();
  await button("Sửa bố cục mặc định").click();
  await board.locator('[aria-label^="Đưa xuống"]').first().click();
  await button("Lưu mặc định").click();
  await button("Mở Tổng quan").click();
  await cards.first().waitFor();
  assert.equal((await ids())[0], "sources");
  await button("Bố cục").click();
  const grip = await board
    .locator(".vb-handle span[draggable]")
    .first()
    .boundingBox();
  const target = await cards.nth(1).boundingBox();
  await p.mouse.move(grip.x + 40, grip.y + 8);
  await p.mouse.down();
  await p.mouse.move(target.x + 80, target.y + 20, { steps: 12 });
  await p.mouse.move(target.x + 85, target.y + 23);
  await p.mouse.up();
  assert.equal((await ids())[0], "trend");
  await board.getByRole("slider").first().press("End");
  await board.locator('[aria-label^="Ẩn ·"]').last().click();
  await p.locator('.aw aside [data-c="go:flows"]').click();
  await p.locator(".aw #pop").getByRole("button", { name: "Quay lại" }).click();
  assert.equal(await cards.count(), 4);
  await button("Lưu").click();
  await p.reload();
  await board.getByText("Cá nhân", { exact: true }).waitFor();
  assert.equal(await cards.count(), 4);
  assert.equal(await cards.first().getAttribute("data-wide"), "true");
  await nav("home&role=director");
  await cards.first().waitFor();
  assert.equal(await cards.count(), 5);
  assert.equal((await ids())[0], "sources");
  assert.equal(await board.locator(".vb-config").count(), 0);
  await nav();
  await button("Bố cục").click();
  await button("Dùng mặc định").click();
  await button("Hủy").click();
  assert.equal(await cards.count(), 4);
  await button("Bố cục").click();
  await button("Dùng mặc định").click();
  await button("Lưu").click();
  assert.equal((await ids())[0], "sources");
});

test("Tự động hóa • bảy tab, bàn phím và màn hình nhỏ", async (t) => {
  const { p, nav, main, board, button } = await start(t);
  await nav();
  for (const width of [1440, 1280, 768, 390]) {
    await p.setViewportSize({ width, height: 880 });
    for (const part of [
      "flows",
      "history",
      "library",
      "diagram",
      "connect",
      "settings",
      "home",
    ]) {
      if (width < 981) await p.locator(".aw [data-c=menu]").first().click();
      const container = width < 981 ? ".aw #pop" : ".aw aside";
      await p.locator(container + ' [data-c="go:' + part + '"]').click();
      await p.locator('.aw[data-view="' + part + '"] main h1').waitFor();
      assert.equal(new URL(p.url()).searchParams.get("studio"), part);
      assert.ok(
        await main.evaluate(
          (el) =>
            document.documentElement.scrollWidth <= innerWidth + 2 &&
            el.scrollWidth <= el.clientWidth + 2,
        ),
        part + " " + width,
      );
    }
    await button("Bố cục").click();
    await board.getByRole("slider").first().press("Escape");
    await button("Bố cục").waitFor();
  }
});
