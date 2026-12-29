import assert from "node:assert/strict";
import { spawn } from "node:child_process";
import { once } from "node:events";
import { existsSync, mkdtempSync } from "node:fs";
import { rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { resolve, join } from "node:path";
import { setTimeout as sleep } from "node:timers/promises";
import test from "node:test";
import { pathToFileURL } from "node:url";

// Hồ sơ tạm, trang tĩnh, không truy cập dịch vụ ngoài. Node 24+ có sẵn WebSocket.
test("Trung tâm Email · V10 và V10B", { timeout: 240000 }, async (t) => {
  const program =
    process.env.CHROME_BIN ||
    [
      "C:/Program Files/Google/Chrome/Application/chrome.exe",
      "/usr/bin/google-chrome",
      "/usr/bin/chromium",
      "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome",
    ].find((p) => existsSync(p));
  assert.ok(program, "Cần cài Chrome hoặc đặt CHROME_BIN");
  const dir = mkdtempSync(join(tmpdir(), "vk-email-check-"));
  const browser = spawn(
    program,
    [
      "--headless=new",
      "--no-first-run",
      "--no-default-browser-check",
      "--disable-extensions",
      "--disable-background-networking",
      "--disable-sync",
      "--disable-gpu",
      "--disable-component-update",
      "--user-data-dir=" + dir,
      "--remote-debugging-port=0",
      "about:blank",
    ],
    { windowsHide: true, stdio: ["ignore", "ignore", "pipe"] },
  );
  let socket,
    session,
    next = 0;
  const pending = new Map(),
    errors = [];
  function send(method, params = {}, root = false) {
    const id = ++next;
    return new Promise((resolve, reject) => {
      const timer = setTimeout(
        () => reject(Error("Hết thời gian " + method)),
        15000,
      );
      pending.set(id, (msg) => {
        clearTimeout(timer);
        pending.delete(id);
        if (msg.error) reject(Error(msg.error.message));
        else resolve(msg.result);
      });
      socket.send(
        JSON.stringify({
          id,
          method,
          params,
          sessionId: root ? undefined : session,
        }),
      );
    });
  }
  t.after(async () => {
    if (socket?.readyState === 1) {
      socket.send(JSON.stringify({ id: ++next, method: "Browser.close" }));
    }
    if (browser.exitCode === null)
      await Promise.race([
        once(browser, "exit"),
        sleep(10000, null, { ref: false }),
      ]);
    if (browser.exitCode === null) {
      browser.kill();
      await once(browser, "exit");
    }
    socket?.close();
    assert.ok(resolve(dir).startsWith(resolve(tmpdir(), "vk-email-check-")));
    await rm(dir, {
      recursive: true,
      force: true,
      maxRetries: 10,
      retryDelay: 250,
    });
  });
  const addr = await new Promise((resolve, reject) => {
    const timeout = setTimeout(
      () => reject(Error("Chrome không sẵn sàng")),
      20000,
    );
    browser.once("error", reject);
    browser.stderr.on("data", (chunk) => {
      const addr = String(chunk).match(
        /DevTools listening on (ws:\/\/127\.0\.0\.1:\d+\/devtools\/browser\/[\w-]+)/,
      )?.[1];
      if (addr) {
        clearTimeout(timeout);
        resolve(addr);
      }
    });
  });
  socket = new WebSocket(addr);
  socket.onmessage = (e) => {
    const msg = JSON.parse(e.data);
    pending.get(msg.id)?.(msg);
    if (msg.method === "Runtime.exceptionThrown")
      errors.push(msg.params.exceptionDetails.text);
  };
  await once(socket, "open");
  const { targetId } = await send("Target.createTarget", {
    url: "about:blank",
  });
  session = (await send("Target.attachToTarget", { targetId, flatten: true }))
    .sessionId;
  for (const api of ["Page", "Runtime", "Network"]) await send(api + ".enable");
  await send("Network.setBlockedURLs", {
    urls: ["https://*", "http://*", "ws://*", "wss://*"],
  });
  await send("Browser.setDownloadBehavior", { behavior: "deny" }, true);

  async function read(fn, ...args) {
    const r = await send("Runtime.evaluate", {
      expression: "(" + String(fn) + ")(..." + JSON.stringify(args) + ")",
      returnByValue: true,
    });
    assert.ok(!r.exceptionDetails, r.exceptionDetails?.exception?.description);
    return r.result.value;
  }
  async function until(fn, ...args) {
    for (let i = 0; i < 160; i++) {
      if (await read(fn, ...args)) return;
      await sleep(80);
    }
    console.log(await read(() => document.body.innerText.slice(-1600)));
    assert.fail(
      "Không thấy trạng thái mong đợi " + String(fn).slice(0, 120) + " " + args,
    );
  }
  async function width(w) {
    await send("Emulation.setDeviceMetricsOverride", {
      width: w,
      height: 844,
      deviceScaleFactor: 1,
      mobile: false,
    });
    await sleep(180);
  }

  async function tap(text, selector = ".em-hub button") {
    await until(
      (s, v) =>
        [...document.querySelectorAll(s)].some(
          (x) => x.innerText.trim() === v && !x.disabled,
        ),
      selector,
      text,
    );
    await read(
      (s, v) =>
        [...document.querySelectorAll(s)]
          .find((x) => x.innerText.trim() === v && !x.disabled)
          .click(),
      selector,
      text,
    );
    await sleep(180);
  }
  async function has(text) {
    await until((t) => document.body?.innerText.includes(t), text);
  }
  async function fits() {
    for (const w of [1440, 768, 390, 320]) {
      await width(w);
      const sw = await read(() => document.documentElement.scrollWidth);
      assert.ok(sw <= w + 1, "Tràn ngang " + sw + " / " + w);
    }
    await width(1440);
  }
  for (const name of ["marketing-v10", "marketing"]) {
    await width(1440);
    await send("Page.navigate", {
      url: pathToFileURL(resolve(name + ".html")).href + "#email",
    });
    await until(
      (n) =>
        location.pathname.endsWith(n + ".html") &&
        !!document.querySelector(".em-hero"),
      name,
    );
    await has("Trung tâm Email Marketing");
    await fits();
    await tap("Chạy thử 5 khách");
    await tap("Xác nhận chạy thử");
    await has("Hộp thư chung · thử phản hồi");
    await tap("Hỏi báo giá");
    await has("Đã kiểm tra sự kiện");
    await tap("Hỏi báo giá");
    await tap("Việc Sale");
    await has("Phản hồi Email · 1 nhu cầu");
    await tap("Workflow", "button.navitem");
    await has("Tạo phiên bản mới");
    await tap("Tạo phiên bản mới");
    await has("Lưu nháp");
    await fits();
    await tap("Thiết kế kéo thả");
    await has("Áp dụng vào thư");
    await tap("Áp dụng vào thư", ".workbench button");
    await tap("Lưu nháp");
    await has("Đã lưu bản nháp");
    await tap("Mở hộp thư nội bộ", ".em-hub a");
    await until(
      () =>
        location.pathname.endsWith("mail.html") &&
        !!document.querySelector('a[href$="#email"]'),
    );
    await read(() => document.querySelector('a[href$="#email"]').click());
    await has("Lưu nháp");
    await until(
      () =>
        document.querySelector('select[aria-label="Hành trình"]')?.value ===
        "E2",
    );
    await tap("Trình duyệt toàn bộ");
    await has("Phiếu duyệt");
    await tap("Huy");
    await tap("Duyệt phiên bản");
    await has("Bật chạy thử");
    await tap("Bật chạy thử");
    await has("Chuyển nhóm sang v2");
    await tap("Báo cáo");
    await has("Nhật ký theo phiên bản");
    for (const [entry, title] of [
      ["email-groups", "Phân nhóm nhu cầu"],
      ["email-inbox", "Hộp thư chung · thử phản hồi"],
    ]) {
      await send("Page.navigate", { url: "about:blank" });
      await until(() => location.href === "about:blank");
      await send("Page.navigate", {
        url: pathToFileURL(resolve(name + ".html")).href + "#" + entry,
      });
      if (entry === "email-inbox") {
        await has("Chưa có người vào chuỗi này.");
        await tap("Xem phản hồi · Catalogue và tư vấn · v1");
      }
      await has(title);
    }
    console.log(
      name +
        " · 4 kích thước, chạy thử, phản hồi lặp, việc Sale, Workflow, soạn, Mail, duyệt và báo cáo đạt",
    );
  }
  await send("Page.navigate", {
    url: pathToFileURL(resolve("business.html")).href + "#crm-customers?view=KH-101",
  });
  await until(() =>
    [...document.querySelectorAll("button")].some(
      (b) => b.textContent.trim() === "Mở Mail nội bộ",
    ),
  );
  await read(() =>
    [...document.querySelectorAll("button")]
      .find((b) => b.textContent.trim() === "Mở Mail nội bộ")
      .closest("details")?.querySelector("summary")?.click(),
  );
  await has("Nhóm nhận và thẻ Email");
  assert.deepEqual(errors, []);
});
