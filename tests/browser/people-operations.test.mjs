import { test } from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { pathToFileURL } from "node:url";
import { createRequire } from "node:module";
const { chromium } = createRequire(import.meta.url)(
  process.env.VK_PLAYWRIGHT || "playwright-core",
);
test("Q80 • Nhập theo tab, trường thêm, tài liệu và phản hồi có biên nhận", async (t) => {
  const browser = await chromium.launch({
    executablePath: process.env.CHROME_BIN,
  });
  t.after(() => browser.close());
  const p = await browser.newPage({
    viewport: { width: 1440, height: 960 },
    locale: "vi-VN",
    serviceWorkers: "block",
  });
  p.setDefaultTimeout(12000);
  const errs = [];
  p.on("pageerror", (e) => errs.push(e.message));
  await p.route(/^https?:/, (r) => r.abort());
  const nav = async (path) => {
    await p.goto(pathToFileURL("people.html").href + "?sample=248&tab=" + path);
    await p.locator(".pp-main").waitFor();
  };
  const btn = (name, root = p) =>
    root.getByRole("button", { name, exact: true });
  const click = (name, root) => btn(name, root).click();
  const state = () =>
    p.evaluate(() =>
      JSON.parse(localStorage.getItem("vk.people.presentation.1")),
    );
  const checkSize = async () =>
    assert.ok(
      await p.evaluate(
        () =>
          document.documentElement.scrollWidth <= innerWidth &&
          [...document.querySelectorAll(".pp-main,.ts-drawer[open]")].every(
            (el) => el.scrollWidth <= el.clientWidth + 2,
          ),
      ),
    );
  const shot = async (name) => {
    if (process.env.PEOPLE_SHOTS)
      await p.screenshot({
        path: process.env.PEOPLE_SHOTS + "/" + name + ".png",
      });
  };
  const paste = async (text) => {
    await p.getByText("Dán bảng từ Excel").click();
    await p.getByLabel("Bảng từ Excel").fill(text);
    await click("Đọc bảng");
    await click("Tiếp theo");
    await click("Kiểm tra dữ liệu");
  };
  await nav("settings");
  await p.locator('[name="label"]').fill("Ngoại ngữ");
  await click("Thêm trường");
  await p.locator(".px-manager b").getByText("Ngoại ngữ").waitFor();
  await nav("list");
  assert.equal(
    await p.locator(".pp-side").getByText("Nhập khẩu dữ liệu").count(),
    0,
  );
    assert.equal(await btn("Nhập Excel", p.locator(".pp-heading")).count(), 0);
    await click("Thêm nhân viên", p.locator(".pp-heading"));
    await click("Nhập Excel", p.locator("dialog[open]"));
  await click("Thêm mới và cập nhật");
  await paste(
    "Mã NV\tHọ tên\tKhối\tChức danh\tNgày vào làm\tNgoại ngữ\nNS015\t\t\t\t\tTiếng Anh\nNEW-80\tHồ sơ mẫu\tVP\tChuyên viên\t2026-01-01\tTiếng Pháp",
  );
  await click("Xác nhận 2 dòng");
  await p.locator(".pp-list").waitFor();
  const updated = await state();
  assert.equal(updated.staff.length, 249);
  assert.equal(updated.directory.profiles.NS015.extra.x0, "Tiếng Anh");
  assert.equal(updated.directory.profiles["NEW-80"].extra.x0, "Tiếng Pháp");
  await nav("equipment");
    assert.equal(await btn("Nhập Excel", p.locator(".pp-heading")).count(), 0);
    await nav("equipment&excel=equipment");
  await paste(
    "Mã NV\tLoại cấp phát\tTên vật phẩm\tSố lượng\tNgày cấp\nNS015\tBảo hộ\tMũ mẫu\t2\t2026-12-01",
  );
  await click("Lưu nháp 1 dòng");
  await p.locator(".px-batch summary").click();
  await click("Xác nhận áp dụng 1 dòng");
  await p.locator(".px-batch").waitFor({ state: "hidden" });
  assert.equal((await state()).directory.profiles.NS015.gear.at(-1).qty, 2);
  await nav("messages&person=NS015");
  await p.locator('select[name="item"]').selectOption("Hồ sơ tiếp nhận");
  await click("Tạo yêu cầu");
  await btn("Nộp bản mới").waitFor();
  const sendFile = async (n) => {
    await click("Nộp bản mới");
    await p.locator(".px-thread input[type=file]").setInputFiles({
      name: "Mau.pdf",
      mimeType: "application/pdf",
      buffer: Buffer.from("%PDF-1.4\n" + n + "\n%%EOF"),
    });
    await click("Xác nhận nộp 1 tệp");
    await p.locator(".px-thread .pp-badge").getByText("Chờ kiểm tra").waitFor();
  };
  await nav("messages&role=NS015");
  await sendFile(1);
  assert.equal(await btn("Xác minh bản 1").count(), 0);
  await nav("messages&person=NS015");
  await p.getByLabel("Trao đổi nội bộ").fill("Vui lòng bổ sung trang cuối");
  await click("Trả lại kèm lý do");
  await sendFile(2);
  await shot("trao-doi");
  await click("Xác minh bản 2");
  await p.locator(".px-thread .pp-badge").getByText("Đã xác minh").waitFor();
  await p.reload();
  const wait = p.waitForEvent("download");
  await p.getByRole("button", { name: /Bản 2 · PDF/ }).click();
  assert.equal((await wait).suggestedFilename(), "Tai-lieu-v2.pdf");
  await nav("sync&person=NS015");
  await btn("Thử mất kết nối").first().click();
  await click("Kiểm tra trước khi gửi lại");
  await p.getByText(/BN-/).first().waitFor();
  assert.equal((await state()).directory.packets[0].tries, 1);
  await nav("list&view=NS015&panel=6");
  await click("Nhập Excel", p.locator("dialog[open]"));
  await p.getByText("Nhập Excel · Đào tạo & Chứng chỉ").waitFor();
  await click("Trở về hồ sơ");
  await p.locator("dialog[open]").waitFor();
  for (const width of [1440, 1280, 768, 390]) {
    await p.setViewportSize({ width, height: 900 });
    for (const path of [
      "list",
      "contracts&excel=contracts",
      "messages&person=NS015",
      "sync",
      "settings",
    ]) {
      await nav(path);
      await checkSize();
      if (path === "list" || width === 390)
        await shot("ho-so-" + width + "-" + path.split("&")[0]);
    }
  }
  assert.deepEqual(errs, []);
});

test("Q80 • Tải và nhập lại từng mẫu, thêm danh mục và ghép tài liệu theo bảng kê", async (t) => {
  const browser = await chromium.launch({
    executablePath: process.env.CHROME_BIN,
  });
  t.after(() => browser.close());
  const p = await browser.newPage({ locale: "vi-VN", serviceWorkers: "block" });
  p.setDefaultTimeout(30000);
  await p.route(/^https?:/, (r) => r.abort());
  const nav = async (tab) => {
    await p.goto(pathToFileURL("people.html").href + "?sample=248&tab=" + tab);
    await p.locator(".pp-main").waitFor();
  };
  const click = (name) => p.getByRole("button", { name, exact: true }).click();
  const download = async (name) => {
    const event = p.waitForEvent("download");
    await click(name);
    const d = await event;
    assert.match(d.suggestedFilename(), /^[^.]+\.xlsx$/);
    return {
      name: d.suggestedFilename(),
      mimeType:
        "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
      buffer: await readFile(await d.path()),
    };
  };
  await nav("list&view=new");
  await click("Thêm vào Nguồn tuyển dụng");
  await p
    .getByLabel("Giá trị mới cho Nguồn tuyển dụng")
    .fill("Hội chợ việc làm");
  await click("Lưu giá trị");
  await p.waitForFunction(
    () => document.querySelector("[name=source]")?.value === "Hội chợ việc làm",
  );
  const names = new Set();
  for (const tab of [
    "list",
    "board",
    "org",
    "assets",
    "papers",
    "courses",
    "contracts",
    "changes",
    "equipment",
    "exit",
  ]) {
    const page = ["assets", "papers", "courses"].includes(tab) ? "list" : tab;
    await nav(page + "&excel=" + tab);
    const file = await download("Tải mẫu Excel");
    names.add(file.name);
    await p.locator(".pp-drop input").setInputFiles(file);
    await click("Tiếp theo");
    await click("Kiểm tra dữ liệu");
    const label = ["org", "list", "board"].includes(tab)
      ? "Xác nhận nhập 1 dòng"
      : "Lưu nháp 1 dòng";
    await p.getByRole("button", { name: label, exact: true }).waitFor();
  }
  assert.equal(names.size, 10);
  await nav("list&excel=papers");
  await click("Ghép tài liệu hàng loạt");
  const inputs = p.locator(".px-upload input[type=file]");
  await inputs
    .first()
    .setInputFiles(
      [15, 16].map((i) => ({
        name: "NS0" + i + "__mau.pdf",
        mimeType: "application/pdf",
        buffer: Buffer.from("%PDF-1.4\nabc" + i + "\n%%EOF"),
      })),
    );
  const manifest = await download("Tải bảng kê");
  await p.getByLabel("Mã nhân viên tệp 1").fill("XX");
  await inputs.last().setInputFiles(manifest);
  await click("Xác nhận nộp 2 tệp");
  await p.waitForFunction(() =>
    ["NS015", "NS016"].every(
      (id) =>
        JSON.parse(localStorage.getItem("vk.people.presentation.1"))?.directory
          ?.profiles[id]?.requests?.length,
    ),
  );
});
