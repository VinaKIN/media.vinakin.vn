import { test } from "node:test";
import assert from "node:assert/strict";
import { pathToFileURL } from "node:url";
import { createRequire } from "node:module";
const { chromium } = createRequire(import.meta.url)(
  process.env.VK_PLAYWRIGHT || "playwright-core",
);
async function setup(t) {
  const browser = await chromium.launch({
    executablePath: process.env.CHROME_BIN,
  });
  const p = await browser.newPage({
    viewport: { width: 1390, height: 920 },
    locale: "vi-VN",
    serviceWorkers: "block",
  });
  const errors = [];
  p.on("pageerror", (e) => errors.push(e.message));
  p.setDefaultTimeout(12000);
  await p.route(/^https?:/, (r) => r.abort());
  t.after(async () => {
    await browser.close();
    assert.deepEqual(errors, []);
  });
  const nav = async (route) => {
    const file = route.split(/[?#]/)[0];
    await p.goto(pathToFileURL(file).href + route.slice(file.length));
  };
  const button = (name, root = p) =>
    root.getByRole("button", { name, exact: true }).first();
  return { p, nav, button };
}
const dash = "workflow.html?studio=map&pane=reports&report=dashboard";

test("Bố cục • kéo, bàn phím, hủy, ẩn, lưu và đặt lại trên sáu Dashboard", async (t) => {
  const { p, nav, button } = await setup(t);
  for (const route of [
    dash,
    "people.html?tab=dashboard",
    "business.html#crm-workspace",
    "hr.html#home",
    "marketing-v10.html#dashboard",
    "payroll.html?tab=run&as=director&panel=overview",
  ]) {
    t.diagnostic(route);
    await nav(route);
    const root = p.locator(".vk-board").first(),
      cards = root.locator(".vb-tile");
    const click = (name) => button(name, root).click();
    const ids = () =>
      cards.evaluateAll((nodes) => nodes.map((x) => x.dataset.tile));
    await click("Bố cục");
    const orig = await ids();
    assert.ok(orig.length > 1);
    await root.locator('[aria-label^="Đưa xuống"]').first().click();
    assert.equal((await ids())[0], orig[1]);
    await click("Hủy");
    await click("Bố cục");
    assert.deepEqual(await ids(), orig);
    if (route === dash) {
      await root
        .locator(".vb-handle span[draggable]")
        .first()
        .dragTo(cards.nth(1));
    } else await root.locator('[aria-label^="Đưa lên"]').nth(1).click();
    assert.equal((await ids())[0], orig[1]);
    await root.getByRole("slider").first().press("End");
    await root.locator('[aria-label^="Ẩn ·"]').last().click();
    assert.equal(await cards.count(), orig.length - 1);
    const order = await ids();
    await click("Lưu");
    await p.reload();
    await root.getByText("Cá nhân", { exact: true }).waitFor();
    assert.deepEqual(await ids(), order);
    assert.equal(await cards.first().getAttribute("data-wide"), "true");
    await click("Bố cục");
    await p.setViewportSize({ width: 390, height: 844 });
    assert.ok(
      await p.evaluate(
        () => document.documentElement.scrollWidth <= innerWidth + 2,
      ),
      route,
    );
    await click("Dùng mặc định");
    await click("Lưu");
    await p.setViewportSize({ width: 1390, height: 920 });
    await click("Bố cục");
    assert.deepEqual(await ids(), orig);
    await click("Hủy");
  }
});

test("Mẫu chung • giữ bản riêng, quyền nhân viên và giới hạn hiển thị", async (t) => {
  const { p, nav, button } = await setup(t);
  await nav("payroll.html?tab=run&as=director&panel=overview");
  const root = p.locator(".vk-board").first();
  await root.locator(".vb-config summary").click();
  await button("Mẫu biểu đồ nhân viên", root).click();
  assert.equal(await root.locator(".vb-sample").count(), 2);
  assert.equal(await root.locator(".vpay-box").count(), 0);
  await root.locator('[aria-label^="Đưa xuống"]').first().click();
  await button("Lưu mặc định", root).click();
  await nav("payroll.html?tab=run&as=employee");
  await button("Hiện số tiền").click();
  await root.locator(".vb-tile").first().waitFor();
  assert.equal(await root.locator(".vb-config").count(), 0);
  assert.equal(
    await root.locator(".vb-tile").first().getAttribute("data-tile"),
    "annual",
  );
  await nav("people.html?tab=dashboard&seat=one");
  await button("Bố cục", root).click();
  await root.locator('[aria-label^="Đưa xuống"]').first().click();
  await button("Lưu", root).click();
  await nav("people.html?tab=dashboard&seat=two");
  await root.locator(".vb-tile").first().waitFor();
  assert.equal(
    await root.locator(".vb-tile").first().getAttribute("data-tile"),
    "p0",
  );
  await nav("people.html?tab=dashboard&seat=one");
  await root.getByText("Cá nhân", { exact: true }).waitFor();
  assert.equal(
    await root.locator(".vb-tile").first().getAttribute("data-tile"),
    "p1",
  );
});

test("Nhập tệp • ghép cột, chặn mã trùng, kiểm tra quyền và chỉ mở bản xem trước", async (t) => {
  const { p, nav, button } = await setup(t);
  const drop = async (selector, str, filename = "test.csv") =>
    p
      .locator(selector)
      .first()
      .evaluate(
        (el, [csv, name]) => {
          const dt = new DataTransfer();
          dt.items.add(new File([csv], name, { type: "text/csv" }));
          for (const type of ["dragenter", "dragover", "drop"])
            el.dispatchEvent(
              new DragEvent(type, {
                dataTransfer: dt,
                bubbles: true,
                cancelable: true,
              }),
            );
        },
        [str, filename],
      );
  const sample =
    "Mã nhân viên,Họ và tên,Bộ phận,Chức danh,Ngày vào làm,Ca làm việc\nKT-MAU,Người kiểm thử,VP,Kỹ thuật,2026-01-01,HC";

  await nav("people.html?sample=248&tab=list");
  const list = p.locator(".pp-list");
  await list.waitFor();
  assert.equal(await button("Nhập Excel", p.locator(".pp-heading")).count(), 0);
  await button("Thêm nhân viên").click();
  await button("Nhập Excel", p.locator("dialog[open]")).waitFor();
  await p.keyboard.press("Escape");
  await p.locator("dialog[open]").waitFor({ state: "hidden" });
  await drop(".pp-list", sample, "test.exe");
  await p.getByText(/Chọn tệp XLSX hoặc CSV có dữ liệu/).waitFor();
  await button("Đóng cảnh báo tệp").click();
  const snapshot = () =>
    p.evaluate(() => localStorage.getItem("vk.people.presentation.1"));
  const before = await snapshot();
  await drop(".pp-list", sample + "\n" + sample.split("\n")[1]);
  await button("Tiếp theo").click();
  await button("Kiểm tra dữ liệu").click();
  await p
    .getByText(/Trùng mã nhân viên trong tệp/)
    .first()
    .waitFor();
  assert.ok(await button("Xác nhận nhập 0 dòng").isDisabled());
  assert.equal(await snapshot(), before);
  await nav("people.html?sample=248&tab=list&role=NS015");
  await list.waitFor();
  await drop(".pp-list", sample);
  assert.ok(!p.url().includes("excel="));
  assert.equal(await button("Thêm nhân viên").count(), 0);
  for (const [route, selector, match] of [
    [
      "workflow.html?studio=map&pane=board",
      ".bp-content",
      /Thiếu cột Tên nhiệm vụ/,
    ],
    ["hr.html#logs", ".h-mainarea", /test\.csv/],
    ["business.html#crm-customers", ".sheet", /test\.csv/],
    [
      "payroll.html?tab=run&as=hr",
      ".rk-data",
      /không đúng mẫu của vai trò này/,
    ],
    ["marketing-v10.html#lead", ".shell main", /test\.csv/],
  ]) {
    t.diagnostic(route);
    await nav(route);
    await p.locator(selector).first().waitFor();
    await drop(selector, sample);
    await p.getByText(match).first().waitFor();
  }
});
