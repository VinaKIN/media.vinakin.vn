import { test } from "node:test";
import assert from "node:assert/strict";
import { createRequire } from "node:module";
import { execFileSync } from "node:child_process";
import { mkdtempSync } from "node:fs";
import { tmpdir } from "node:os";
import { resolve } from "node:path";
import { pathToFileURL } from "node:url";
import { createHash } from "node:crypto";
import { mkdirSync, writeFileSync, readFileSync } from "node:fs";
const { chromium } = createRequire(import.meta.url)(
  process.env.VK_PLAYWRIGHT || "playwright-core",
);
const output = process.env.VK_MKT_ROOM;

const legacy = process.env.VK_MKT_BASE === "1";
const roles = ["Giám đốc", "Marketing", "Sale", "QLKD", "Quản trị"];
const sections = ["knowledge", "connect", "chatbot", "settings"];
test("Mốc Hệ thống và hành trình Marketing", { timeout: 360000 }, async (t) => {
  const preview =
    process.env.VK_MKT_FILE ||
    (legacy
      ? "marketing-v10.html"
      : resolve(
          mkdtempSync(resolve(tmpdir(), "vk-mkt-")),
          "marketing-pheu.html",
        ));
  if (!legacy && !process.env.VK_MKT_FILE)
    execFileSync(process.execPath, [
      "--import",
      "tsx",
      "scripts/marketing-v10/preview-b.ts",
      preview,
    ]);
  const file = pathToFileURL(resolve(preview)).href;
  const b = await chromium.launch({ executablePath: process.env.CHROME_BIN });
  t.after(() => b.close());
  const errors = [];
  const p = await b.newPage({ locale: "vi-VN", reducedMotion: "reduce" });
  p.on("pageerror", (e) => errors.push(e.message));
  p.setDefaultTimeout(14000);
  await p.route(/^https?:/, (r) => {
    errors.push("outside");
    return r.abort();
  });
  if (output) {
    mkdirSync(output, { recursive: true });
    for (const [i, seat] of roles.entries()) {
      await p.goto(file);
      await p.evaluate(
        ([key, s]) => sessionStorage.setItem(key, s),
        [
          legacy ? "vk.mkt.seat.v10.director" : "vk.mkt.seat.previewB.director",
          seat,
        ],
      );
      for (const dark of [true, false]) {
        await p.evaluate(
          (d) => localStorage.setItem("vk-cc-theme", d ? "dark" : "light"),
          dark,
        );
        await p.reload();
        for (const width of [1440, 390]) {
          await p.setViewportSize({ width, height: 900 });
          for (const section of sections) {
            await p.goto(file + "#" + section);
            await p.locator("main > footer").waitFor({ state: "attached" });
            await p.waitForTimeout(140);
            const el = p.locator("main");
            const active = await el
              .locator(".botCenter,.vkit,.opTools,.vstack")
              .count();
            const state = await p.evaluate(() => ({
              dark: !!document.querySelector(".shell.dark"),
              title: document.querySelector("header strong")?.textContent,
              seat: document.querySelector("header .avatar")?.title,
            }));
            assert.equal(state.dark, dark);
            const key = resolve(output, [i, section, width, dark].join("-"));
            const allowed =
              i < 2 ||
              (section === "connect" && state.title === "Trung tâm kết nối");
            if (allowed) {
              await p.addStyleTag({
                content:
                  "main footer{display:none!important}header,.vk-phone-bar,.botBrain .botPortrait{visibility:hidden!important}",
              });
              const shot = await el.screenshot({ animations: "disabled" });
              const report = {
                state,
                active,
                hash: createHash("sha256").update(shot).digest("hex"),
                content: await el.evaluate((node) => [
                  node.innerText
                    .split("Dữ liệu giả định · VinaKIN Marketing")[0]
                    .replace(/\d\d:\d\d:\d\d/g, "time"),
                  ...[
                    ...node.querySelectorAll("button,input,textarea,select"),
                  ].map((e) => [
                    e.tagName,
                    e.ariaLabel,
                    e.title,
                    e.placeholder ?? null,
                    e.innerText.replace(/\d\d:\d\d:\d\d/g, "time"),
                    e.disabled,
                  ]),
                ]),
              };
              if (legacy) {
                writeFileSync(key + ".png", shot);
                writeFileSync(key + ".json", JSON.stringify(report));
              } else {
                const orig = JSON.parse(readFileSync(key + ".json", "utf8"));
                assert.deepEqual(state, orig.state);
                assert.deepEqual(
                  report.content,
                  JSON.parse(
                    JSON.stringify(orig.content).replace(
                      /\d\d:\d\d:\d\d/g,
                      "time",
                    ),
                  ),
                );
                if (report.hash !== orig.hash) {
                  writeFileSync(key + "-after.png", shot);
                  assert.fail(
                    "Khác giao diện " + [i, section, width, dark].join("/"),
                  );
                }
              }
            } else {
              assert.ok(
                !["Tri thức AI", "Cài đặt", "Trung tâm Chatbot"].includes(
                  state.title,
                ),
              );
            }
          }
        }
      }
    }
  }
  if (!legacy) {
    await p.goto(file);
    await p.evaluate(() =>
      sessionStorage.setItem("vk.mkt.seat.previewB.director", "Giám đốc"),
    );
    await p.reload();
    await p.setViewportSize({ width: 1440, height: 950 });
    await p.locator("main > footer").waitFor({ state: "attached" });
    assert.equal(await p.locator("#marketing-nav nav .navitem").count(), 20);
    await p.goto(file + "#funnel");
    await p.getByRole("heading", { name: "Phễu vận hành" }).waitFor();
  }
  if (!legacy) await testPreview(p, file);
  assert.deepEqual(errors, []);
});

async function testPreview(p, file) {
  const button = (name) => p.getByRole("button", { name, exact: true }).first();
  const seat = async (name, route) => {
    await p.evaluate(
      (v) => sessionStorage.setItem("vk.mkt.seat.previewB.director", v),
      name,
    );
    await p.goto(file + "#" + route);
    await p.reload();
    await p.locator("main > footer").waitFor({ state: "attached" });
  };
  await seat("Giám đốc", "dashboard");
  await button("Xem Lead quá hạn").click();
  await p.getByRole("heading", { name: /Lead quá hạn · 18/ }).waitFor();
  await p.getByLabel("Phạm vi chiến dịch").selectOption("C1");
  await p.getByLabel("Kỳ thống kê").selectOption("7");
  const [dl] = await Promise.all([
    p.waitForEvent("download"),
    button("Xuất Excel").click(),
  ]);
  assert.ok(dl.suggestedFilename().endsWith(".xlsx"));
  await p.locator(".bkpis button").nth(3).click();
  assert.equal(await p.getByLabel("Lọc chiến dịch").inputValue(), "C1");
  assert.equal(
    await p
      .locator("main .vbar label")
      .filter({ hasText: "Từ ngày" })
      .locator("select")
      .first()
      .inputValue(),
    "22",
  );
  await seat("Marketing", "knowledge");
  await button("Duyệt kho trả lời").click();
  for (const [n, value] of Object.entries({
    question: "Mẫu thử 01",
    answer: "Nội dung thử đã kiểm tra",
    source: "Phiếu thử 01",
    expires: "2027-11-01",
  }))
    await p
      .locator('[name="' + n + '"]')
      .first()
      .fill(value);
  await p.locator("input[name=public]").check();
  await button("Trình Giám đốc duyệt").click();
  await p.getByText("Mẫu thử 01", { exact: false }).first().waitFor();
  await seat("Giám đốc", "knowledge");
  await button("Duyệt kho trả lời").click();
  await button("Duyệt").click();
  await p
    .getByText(/Đã duyệt/)
    .first()
    .waitFor();
  await seat("Marketing", "ai-write");
  await p.getByLabel("Chủ đề", { exact: true }).fill("GERTIO thử");
  await button("Trình duyệt 7 bản").click();
  await p.getByText(/GERTIO thử · ngày/).waitFor();
  assert.equal(await button("Duyệt 7 bản và lên lịch 4 kênh").count(), 0);
  await seat("Giám đốc", "publish");
  await button("Duyệt 7 bản và lên lịch 4 kênh").click();
  await button("Đã duyệt · 3").waitFor();
  await button("Nhóm Zalo").click();
  await button("Ghi nhận đã đăng").click();
  await button("Xác nhận đã tự đăng").click();
  await p.getByText("Đã ghi nhận thao tác thủ công").first().waitFor();
  await button("Nhật ký").click();
  await p
    .getByText(/xác nhận thủ công/)
    .first()
    .waitFor();
  await seat("Marketing", "work");
  await p.getByLabel("Tên việc").fill("Rà lead thử");
  await p.locator("main .bmain").click();
  await button("Nhận việc").click();
  await p.getByLabel("Kết quả hoặc lý do trả lại").fill("Đã kiểm tra");
  await button("Hoàn tất").click();
  await p
    .getByText(/Marketing · Hoàn tất/)
    .first()
    .waitFor();
  await p.goto(file + "#workflow");
  await p.getByLabel("Đã cho phép kênh này").check();
  assert.ok(await button("Lưu hai bước chạy thử").isEnabled());
  await p.getByLabel("Khách trả lời", { exact: true }).check();
  assert.ok(await button("Lưu hai bước chạy thử").isDisabled());
  await p.goto(file + "#qualify/script");
  await p.getByText(/Dừng bot/).waitFor();
  await button("Chuyển thử vào Hộp thư").click();
  await p.waitForURL("**#social-media");
  await p.goto(file + "#ai-image");
  await p
    .locator(".bpanel input[type=file]")
    .setInputFiles({
      name: "file.png",
      mimeType: "image/png",
      buffer: await p.locator("header").screenshot(),
    });
  await p.getByLabel("Nguồn và quyền sử dụng").fill("Tệp thử");
  await p.getByLabel("Quyền dùng đến hết ngày").fill("2099-01-02");
  await button("Lưu phiên bản").click();
  await p.getByText(/Đã lưu phiên bản/).waitFor();
  await button("Thư viện").click();
  await button("Mở phiên bản").click();
  await p.locator("img[alt='Xem trước toàn bộ sản phẩm']").waitFor();
  const [img] = await Promise.all([
    p.waitForEvent("download"),
    button("Xuất ảnh PNG · 1080 × 1080").click(),
  ]);
  assert.ok(img.suggestedFilename().endsWith(".png"));
  for (const r of [
    "audit",
    "ai-write",
    "publish",
    "qualify/script",
    "work",
    "workflow",
  ]) {
    await seat("Sale", r);
    assert.equal(
      await p
        .locator(
          ".bpanel .bmain,.bpath,.bmonth,.bnav button:has-text('Tổ chức việc')",
        )
        .count(),
      0,
    );
  }
  assert.ok(
    (await p.evaluate(() => indexedDB.databases())).every(
      (db) => !db.name.endsWith("preview.v10"),
    ),
  );
}
