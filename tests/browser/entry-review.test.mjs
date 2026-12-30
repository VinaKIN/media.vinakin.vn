import assert from "node:assert/strict";
import { test } from "node:test";
import { createRequire } from "node:module";
import { pathToFileURL } from "node:url";
import { readFile } from "node:fs/promises";
const { chromium } = createRequire(import.meta.url)(
  process.env.VK_PLAYWRIGHT || "playwright-core",
);
const header =
  "Mã nhân viên\tHọ và tên\tBộ phận\tChức danh\tNgày vào làm\tCa làm việc";
const row = "KT-MAU\tNgười kiểm thử\tVP\tKỹ thuật\t2026-01-01\tHC";
test(
  "Kiểm tra thao tác của người nhập liệu",
  { timeout: 150000 },
  async (t) => {
    const browser = await chromium.launch({
      executablePath: process.env.CHROME_BIN,
    });
    t.after(() => browser.close());
    async function trial(name, url, fn) {
      await t.test(name, async (s) => {
        const p = await browser.newPage({
          viewport: { width: 1440, height: 920 },
          serviceWorkers: "block",
        });
        s.after(() => p.close());
        const errors = [];
        p.on("pageerror", (e) => errors.push(e.message));
        p.setDefaultTimeout(6500);
        await p.route(/^https?:/, (route) => route.abort());
        const button = (name) =>
          p.getByRole("button", { name, exact: true }).last();
        const click = async (name) => button(name).click();
        const path = new URL(url, pathToFileURL(process.cwd() + "/"));
        await p.goto(path.href);
        await fn(p, button, click);
        assert.deepEqual(errors, []);
      });
    }
    const base = "people.html?sample=248&tab=import";
    const paste = async (p, click, text) => {
      await p.getByText("Dán bảng từ Excel").click();
      await p.getByLabel("Bảng từ Excel").fill(text);
      await click("Đọc bảng");
    };
    await trial(
      "Nhân sự tải mẫu có đúng một đuôi Excel",
      base,
      async (p, button, click) => {
        const [file] = await Promise.all([
          p.waitForEvent("download"),
          click("Tải mẫu Excel"),
        ]);
        assert.equal(file.suggestedFilename(), "Mau-ho-so.xlsx");
      },
    );
    await trial(
      "Tên cột trùng cần người nhập quyết định",
      base,
      async (p, button, click) => {
        await paste(p, click, header + "\tHọ tên\n" + row + "\tTên khác");
        await button("Kiểm tra dữ liệu").waitFor();
        assert.equal(await button("Kiểm tra dữ liệu").isDisabled(), true);
        await p
          .locator(".pp-importing select[aria-label='Họ và tên']")
          .selectOption("1");
        await click("Kiểm tra dữ liệu");
        await button("Xác nhận nhập 1 dòng").waitFor();
      },
    );
    await trial(
      "Bỏ dòng trống vẫn chỉ đúng dòng nguồn, sửa lỗi và tra cứu sau nhập",
      base,
      async (p, button, click) => {
        await paste(
          p,
          click,
          header +
            "\n" +
            row +
            "\n\n" +
            row.replace("KT-MAU", "KT-MAU2").replace("VP", "LỖI"),
        );
        await click("Kiểm tra dữ liệu");
        const invalid = p
          .locator(".pp-importing input[aria-invalid=true]")
          .first();
        await invalid.waitFor();
        const shift = p.getByLabel("Ca làm việc dòng 2", { exact: true });
        assert.ok((await shift.boundingBox()).width >= 82);
        assert.equal(
          await invalid.getAttribute("aria-label"),
          "Bộ phận dòng 4",
        );
        await click("Chỉ xem dòng lỗi");
        assert.equal(await p.locator(".pp-importing tbody tr").count(), 1);
        await invalid.fill("KHO");
        await p.getByLabel("Bộ phận dòng 4", { exact: true }).blur();
        assert.equal(await invalid.count(), 0);
        await click("Xác nhận nhập 2 dòng");
        await p.locator(".pp-list tbody tr").first().waitFor();
        await p.reload();
        await p
          .getByLabel("Tìm nhân viên", { exact: true })
          .first()
          .fill("KT-MAU2");
        await p
          .locator(".pp-list tbody tr")
          .filter({ hasText: "KT-MAU2" })
          .first()
          .waitFor();
      },
    );
    await trial(
      "Trường ghi chú vừa điền phải nhìn thấy và sửa được",
      "business.html#crm-customers?view=new",
      async (p, button, click) => {
        await click("Nhập từ tệp");
        await p
          .locator("dialog.vk-local-modal[open] input[type=file]")
          .setInputFiles({
            name: "mau.csv",
            mimeType: "text/csv",
            buffer: Buffer.from("Ghi chú,Email\nHẹn khảo sát,qa@example.test"),
          });
        await click("Điền 2 trường");
        const field = p.locator(".sx-dialog [name=note]").first();
        assert.equal(await field.inputValue(), "Hẹn khảo sát");
        assert.ok(await field.evaluate((n) => n.checkVisibility()));
        await click("Xem ô vừa điền");
        assert.equal(
          await p.evaluate(() => document.activeElement?.getAttribute("name")),
          "email",
        );
        await click("Xem ô vừa điền");
        assert.ok(await field.evaluate((n) => document.activeElement === n));
      },
    );
    await trial(
      "Hoàn tác nhập giữ phần người dùng vừa sửa",
      "business.html#crm-customers?view=new",
      async (p, button, click) => {
        await click("Nhập từ tệp");
        await p
          .locator("dialog.vk-local-modal[open] input[type=file]")
          .setInputFiles({
            name: "ghi-chu.csv",
            mimeType: "text/csv",
            buffer: Buffer.from("Ghi chú,Email\nHẹn khảo sát,qa@example.test"),
          });
        await click("Điền 2 trường");
        const note = p.locator(".sx-dialog [name=note]").first();
        await note.fill("Đã gọi lại");
        await click("Hoàn tác nhập");
        assert.equal(await note.inputValue(), "Đã gọi lại");
        assert.equal(
          await p.locator(".sx-dialog [name=email]").first().inputValue(),
          "",
        );
        assert.equal(await button("Hoàn tác nhập").count(), 0);
      },
    );
    await trial(
      "Tìm tới ngày sai ở cuối bảng trên điện thoại và sửa tại chỗ",
      base,
      async (p, button, click) => {
        await p.setViewportSize({ width: 390, height: 844 });
        await paste(
          p,
          click,
          header + "\n" + row.replace("2026-01-01", "31/02/2026"),
        );
        await click("Kiểm tra dữ liệu");
        await click("Đến ô lỗi");
        const bad = p.getByLabel("Ngày vào làm dòng 2", { exact: true });
        assert.ok(
          await bad.evaluate(
            (n) =>
              document.activeElement === n &&
              n.getBoundingClientRect().right <= innerWidth,
          ),
        );
        await bad.fill("05/01/2026");
        await button("Xác nhận nhập 1 dòng").waitFor();
      },
    );
    await trial(
      "Dashboard bỏ thanh phụ và vẫn giữ trọn ảnh bìa đã lưu",
      "business.html#crm-workspace",
      async (p) => {
        await p.locator(".sheet .hero").first().waitFor();
        assert.equal(await p.locator(".vx-toolbar,.vk-photo-prefs,.at-desk").count(), 0);
        await p.locator('.toolbar button[popovertarget="vk-more"]:visible').first().click();
        assert.doesNotMatch(
          await p.locator("#vk-more").innerText(),
          /Nhập Excel|Vai trò|Tiện ích kinh doanh|Thử giao diện Luxury|Tùy chỉnh Dashboard/i,
        );
        const image = await readFile("assets/crm/atelier/c-bietthu.webp", "base64");
        await p.evaluate((src) => new Promise((resolve, reject) => {
          const req = indexedDB.open("vk.local.project-images.v1", 1);
          req.onupgradeneeded = () => req.result.createObjectStore("albums");
          req.onerror = () => reject(req.error);
          req.onsuccess = () => {
            const db = req.result, tx = db.transaction("albums", "readwrite");
            const blob = new Blob([Uint8Array.from(atob(src), c => c.charCodeAt(0))], {type:"image/webp"});
            const photos = [{id:"c", blob, caption:"Ảnh mẫu", fit:"contain", x:50, y:50}];
            tx.objectStore("albums").put({rev:1, cover:"c", photos},
              JSON.stringify(["vk.local.photos.v1", "sales", "director", "local", "dashboard"]));
            tx.oncomplete = () => { db.close(); resolve(); };
            tx.onabort = () => reject(tx.error);
          };
        }), image);
        await p.reload();
        const img = p.locator(".vk-photo-cover img");
        await img.waitFor();
        assert.equal(
          await img.evaluate((n) => getComputedStyle(n).objectFit),
          "contain",
        );
        assert.ok((await img.boundingBox()).width < 700);
        assert.doesNotMatch(
          await p.locator("body").innerText(),
          /ghim lên bàn làm việc/i,
        );
      },
    );
    await trial(
      "Chia sẻ trực tiếp yêu cầu chọn phòng nội bộ và người dùng xác nhận",
      "business.html#crm-customers?view=KH-108&full=1",
      async (p, button, click) => {
        await click("Thao tác khác");
        await click("Chia sẻ qua VINAKIN CHAT");
        await p.getByLabel("Liên kết hồ sơ").waitFor();
        assert.ok(
          await p.getByText("Hội thoại nội bộ", { exact: true }).isVisible(),
        );
        assert.ok(await button("Chia sẻ vào hội thoại").isDisabled());
        assert.equal(
          await p
            .locator(".vk-share-room button")
            .filter({ hasText: /Mở chat với/ })
            .count(),
          0,
        );
      },
    );
    await trial(
      "Chỉ gửi một thẻ khách hàng trong phòng đủ quyền sau xác nhận",
      "business.html#crm-customers?view=KH-101&full=1",
      async (p, button, click) => {
        await click("Thao tác khác");
        await click("Chia sẻ qua VINAKIN CHAT");
        await click("Mở chat với Hoàng Anh");
        await p
          .locator(".vk-share-room")
          .getByText(/Chỉ gửi thẻ KH-101/)
          .waitFor();
        assert.equal(
          await p
            .locator(".vh-messages")
            .getByText(/KH-101/)
            .count(),
          0,
        );
        await click("Chia sẻ vào hội thoại");
        const card = p.locator(".vh-messages").getByText(/KH-101 · An Lâm/);
        await card.first().waitFor();
        assert.equal(await card.count(), 1);
      },
    );
  },
);
