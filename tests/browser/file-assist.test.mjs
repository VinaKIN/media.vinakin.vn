import { test } from "node:test";
import assert from "node:assert/strict";
import { pathToFileURL } from "node:url";
import { createRequire } from "node:module";

const { chromium } = createRequire(import.meta.url)(
  process.env.VK_PLAYWRIGHT || "playwright-core",
);

test("Nhập tệp vào biểu mẫu cục bộ", { timeout: 150000 }, async (t) => {
  const browser = await chromium.launch({
    headless: true,
    executablePath: process.env.CHROME_BIN,
  });
  t.after(() => browser.close());
  const page = await browser.newPage({
    locale: "vi-VN",
    serviceWorkers: "block",
  });
  await page.route(/^https?:/, (r) => r.abort());
  page.setDefaultTimeout(18000);
  const errors = [];
  page.on("pageerror", (e) => errors.push(e.message));
  const button = (name) =>
    page.getByRole("button", { name, exact: true }).last();
  const modal = page.locator("dialog.vk-local-modal[open]");
  async function upload(csv) {
    await button("Nhập từ tệp").click();
    await modal.locator("input[type=file]").setInputFiles({
      name: "thong-tin.csv",
      mimeType: "text/csv",
      buffer: Buffer.from(csv),
    });
    await modal.locator(".vk-match").first().waitFor();
  }
  async function fill(count) {
    await modal
      .getByRole("button", { name: "Điền " + count + " trường", exact: true })
      .click();
    await modal.waitFor({ state: "detached" });
  }
  await t.test(
    "Marketing giữ cả bốn trường sau khi giao diện cập nhật lại",
    async () => {
      await page.goto(pathToFileURL("marketing-v10.html").href + "#lead");
      await button("Tạo Lead").click();
      const form = page.locator("form:has(.vk-file-bar)").first();
      const expected = [
        "Nguyễn Minh An",
        "Xưởng Mẫu",
        "contact@example.test",
        "0900000009",
      ];
      await upload("Họ và tên,Công ty,Email,SĐT\n" + expected.join(","));
      await fill(4);
      const rows = form.locator("label.field input");
      await rows.first().waitFor();
      assert.deepEqual(
        await rows.evaluateAll((nodes) =>
          nodes.slice(0, 4).map((x) => x.value),
        ),
        expected,
      );
      await rows.first().fill("Thay tên");
      assert.deepEqual(
        await rows.evaluateAll((nodes) =>
          nodes.slice(1, 4).map((x) => x.value),
        ),
        expected.slice(1),
      );
      await upload("Họ và tên,Công ty,Email,SĐT\n" + expected.join(","));
      assert.equal(await modal.locator(".vk-accept").isDisabled(), true);
      await modal.getByRole("button", { name: "Hủy", exact: true }).click();
      assert.equal(await rows.first().inputValue(), "Thay tên");
    },
  );
  await t.test(
    "Kinh doanh giữ dữ liệu đã gõ và không nhập hạn mức hoặc công thức",
    async () => {
      await page.goto(
        pathToFileURL("business.html").href + "#crm-customers?view=new",
      );
      const form = page.locator(".sx-dialog");
      await form.locator('input[name="name"]').fill("Tên đã nhập");
      await upload(
        "Tên khách hàng,SĐT,Email,Địa chỉ,Hạn mức nợ,Ghi chú,Tỉnh\nTên khác,0900000004,hotro@example.test,12 đường Mẫu,999999,=2+2,Hà Nội",
      );
      assert.equal(
        await modal.locator("option").filter({ hasText: "Hạn mức nợ" }).count(),
        0,
      );
      await fill(4);
      assert.equal(await form.locator(".ui-combo-list:visible").count(), 0);
      for (const [field, value] of Object.entries({
        name: "Tên đã nhập",
        city: "Hà Nội",
        phone: "0900000004",
        email: "hotro@example.test",
        address: "12 đường Mẫu",
      })) {
        assert.equal(
          await form
            .locator('[name="' + field + '"]')
            .first()
            .inputValue(),
          value,
          field,
        );
      }
      assert.ok(
        !(await form
          .locator("input,textarea")
          .evaluateAll((nodes) =>
            nodes.some((x) => x.value === "999999" || x.value === "=2+2"),
          )),
      );
    },
  );
  await t.test(
    "Chat ghép cột nội dung công việc từ tệp, không gửi hoặc lưu",
    async () => {
      await page.goto(pathToFileURL("chat.html").href);
      await button("Thêm việc").click();
      await upload("Nội dung công việc\nKiểm tra bản vẽ");
      await fill(1);
      assert.equal(
        await page
          .locator("input,textarea")
          .evaluateAll(
            (nodes) =>
              nodes.filter((x) => x.value === "Kiểm tra bản vẽ").length,
          ),
        1,
      );
    },
  );
  assert.deepEqual(errors, []);
});
