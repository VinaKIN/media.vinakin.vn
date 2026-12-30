import { test } from "node:test";
import assert from "node:assert/strict";
import { createRequire } from "node:module";
import { pathToFileURL } from "node:url";
import { readFile } from "node:fs/promises";
const { chromium } = createRequire(import.meta.url)(
  process.env.VK_PLAYWRIGHT || "playwright-core",
);
test("Hồ sơ cá nhân · ảnh, bìa, dự án, đối chiếu, danh bạ và chia sẻ có chọn lọc", async (t) => {
  const browser = await chromium.launch({
    executablePath: process.env.CHROME_BIN,
  });
  t.after(() => browser.close());
  const p = await browser.newPage({
    viewport: { width: 1440, height: 1020 },
    locale: "vi-VN",
    reducedMotion: "reduce",
    serviceWorkers: "block",
  });
  const issues = [];
  p.on("pageerror", (e) => issues.push(e.message));
  await p.route(/^https?:/, (r) => r.abort());
  p.setDefaultTimeout(18000);
  const shot = async (name) => {
    if (process.env.PEOPLE_SHOTS)
      await p.screenshot({
        path: process.env.PEOPLE_SHOTS + "/" + name + ".png",
      });
  };
  const open = async (q) => {
    await p.goto(pathToFileURL("people.html").href + "?" + q);
    await p.locator(".pp-main").waitFor();
  };
  const btn = (name) => p.getByRole("button", { name, exact: true });
  const click = (name) => btn(name).click();
  const sample = async (color, name = "image.png") => ({
    name,
    mimeType: "image/png",
    buffer: Buffer.from(
      await p.evaluate((color) => {
        const c = document.createElement("canvas");
        c.width = 720;
        c.height = 480;
        const ctx = c.getContext("2d");
        ctx.fillStyle = color;
        ctx.fillRect(0, 0, c.width, c.height);
        ctx.fillStyle = "#92bfce";
        ctx.fillRect(0, 300, 720, 200);
        ctx.fillStyle = "#ebcf92";
        ctx.beginPath();
        ctx.arc(360, 210, 90, 0, 2 * Math.PI);
        ctx.fill();
        return c.toDataURL().split(",")[1];
      }, color),
      "base64",
    ),
  });
  const add = async (name, color) => {
    await click(name);
    await p
      .getByLabel("Chọn ảnh", { exact: true })
      .setInputFiles(await sample(color));
    await click("Xoay 90°");
    if (name === "Ảnh dự án")
      await p.getByLabel("Tên dự án hoặc thành tích").fill("Công trình mẫu");
    await click("Lưu ảnh");
    await p.locator("dialog[open]").waitFor({ state: "hidden" });
  };
  const layout = async (name) => {
    for (const width of [1440, 1280, 768, 390]) {
      await p.setViewportSize({ width, height: 950 });
      await shot(name + width);
      assert.ok(
        await p.evaluate(
          () =>
            document.documentElement.scrollWidth <= innerWidth &&
            document.querySelector(".pp-main").scrollWidth <=
              document.querySelector(".pp-main").clientWidth + 2,
        ),
        name + width,
      );
    }
  };
  try {
    const mine = "tab=personal&sample=248&role=NS015";
    await open(mine);
    await layout("c3-new-");
    await p.setViewportSize({ width: 1440, height: 980 });
    assert.equal(await btn("Ảnh hồ sơ chính thức").count(), 0);
    await add("Đổi ảnh đại diện", "#204775");
    await add("Ảnh bìa", "#387556");
    await add("Ảnh dự án", "#36195c");
    await p.getByText("Công trình mẫu").waitFor();
    await p.locator('[name="bio"]').fill("Kỹ thuật công trình");
    await p.locator("summary").filter({ hasText: "Gợi ý điền" }).click();
    await p
      .getByLabel("Đọc tài liệu năng lực")
      .setInputFiles({
        name: "mau.txt",
        mimeType: "text/plain",
        buffer: Buffer.from("Kỹ năng: CAD\nNgoại ngữ: Anh"),
      });
    await p.waitForFunction(
      () => document.querySelector("[name=skills]")?.value === "CAD",
    );
    await p.locator("[name=listed]").check();
    await click("Lưu giới thiệu");
    await p.locator("[name=phone]").fill("0900000123");
    await click("Gửi đề nghị xác minh");
    await p.locator(".pc-request").waitFor();
    await p.reload();
    await p.locator(".pc-face [data-portrait]").first().waitFor();
    await layout("c3-profile-");
    await click("Danh thiếp");
    await click("Chia sẻ bên ngoài");
    assert.equal(await btn("Tải danh thiếp").count(), 0);
    await p.getByLabel(/Tôi đồng ý tạo/).check();
    await p.getByRole("img", { name: "Mã QR danh thiếp" }).waitFor();
    const downloaded = p.waitForEvent("download");
    await click("Tải danh thiếp");
    const content = await readFile(await (await downloaded).path(), "utf8");
    assert.doesNotMatch(content, /0900000123|NS015|EMAIL|TITLE/);
    assert.match(content, /BEGIN:VCARD/);
    await p.keyboard.press("Escape");
    await open("sample=248&tab=directory&role=NS016");
    await p.locator(".pc-tiles article").first().waitFor();
    assert.doesNotMatch(
      await p.locator(".pc-tiles").innerText(),
      /0900000123|1994|NS015/,
    );
    await open("tab=personal&sample=248&person=NS015");
    await p
      .getByLabel("Ghi nhận đối chiếu hoặc lý do trả lại")
      .fill("Đã kiểm tra");
    await click("Đã xác minh · Duyệt");
    await p
      .locator(".pc-request")
      .getByText("Đã xác minh", { exact: true })
      .waitFor();
    await p
      .locator("summary")
      .filter({ hasText: "Nhập ảnh hàng loạt" })
      .click();
    await p
      .getByLabel("Ảnh cần ghép")
      .setInputFiles([
        await sample("#112244", "NS015.png"),
        await sample("#225588", "them.png"),
      ]);
    await p
      .getByLabel("Đọc bảng kê ảnh")
      .setInputFiles({
        name: "bang.csv",
        mimeType: "text/csv",
        buffer: Buffer.from(
          "Tên tệp,Mã nhân viên\nNS015.png,NS015\nthem.png,NS016",
        ),
      });
    await click("Xác nhận ghép 2 ảnh");
    await p.locator(".pc-official [data-portrait]").waitFor();
    await open(mine);
    await p.locator(".pc-official [data-portrait]").waitFor();
    await click("Ảnh đại diện");
    await click("Về mặc định");
    await click("Ảnh đại diện");
    await click("Dùng lại");
    await p.locator(".pc-top [data-portrait]").waitFor();
    const base = "tab=personal&role=VNK01";
    await p.setViewportSize({ width: 1440, height: 960 });
    await open(base);
    await add("Đổi ảnh đại diện", "#346989");
    await click("Ghim vào menu ứng dụng");
    await btn("Bỏ ghim hồ sơ").waitFor();
    const link = p.getByRole("link", {
      name: "Hồ sơ cá nhân · VNK01",
      exact: true,
    });
    for (const app of [
      "people",
      "home",
      "business",
      "chat",
      "hr",
      "payroll",
      "workflow",
      "settings",
      "marketing-v10",
    ]) {
      console.log("Mở menu", app);
      await p.goto(pathToFileURL(app + ".html").href);
      await p
        .getByRole("button", {
          name: app === "marketing-v10" ? "Chuyển khu vực" : "Chuyển ứng dụng",
          exact: true,
        })
        .first()
        .click();
      await link.waitFor();
      assert.equal(await link.count(), 1, app);
      assert.equal(await link.getAttribute("href"), "people.html?" + base, app);
      const face = link.locator("[data-portrait]");
      await face.waitFor();
      assert.ok((await face.boundingBox()).width >= 30, app);
    }
    await link.click();
    await btn("Bỏ ghim hồ sơ").waitFor();
    await open(mine);
    await click("Chuyển ứng dụng");
    assert.equal(await link.count(), 0);
    await open(base);
    await click("Bỏ ghim hồ sơ");
    await click("Chuyển ứng dụng");
    assert.equal(await link.count(), 0);
    assert.deepEqual(issues, []);
  } catch (e) {
    await shot("c3-error");
    console.error(issues, (await p.locator("body").innerText()).slice(-330));
    throw e;
  }
});
