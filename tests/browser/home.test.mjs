import assert from "node:assert/strict";
import { spawn } from "node:child_process";
import { once } from "node:events";
import { existsSync, mkdtempSync, readFileSync } from "node:fs";
import { createServer } from "node:http";
import { rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { resolve, join } from "node:path";
import { setTimeout as sleep } from "node:timers/promises";
import test from "node:test";
import { pathToFileURL } from "node:url";

// Hồ sơ tạm, trang tĩnh, không truy cập dịch vụ ngoài. Node 24+ có sẵn WebSocket.
test("Bàn Làm Việc, hồ sơ, Lương và Chat", { timeout: 360000 }, async (t) => {
  const program =
    process.env.CHROME_BIN ||
    [
      "C:/Program Files/Google/Chrome/Application/chrome.exe",
      "/usr/bin/google-chrome",
      "/usr/bin/chromium",
      "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome",
    ].find((p) => existsSync(p));
  assert.ok(program, "Cần cài Chrome hoặc đặt CHROME_BIN");
  const dir = mkdtempSync(join(tmpdir(), "vk-buttons-"));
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
        40000,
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
      50000,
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
    for (let i = 0; i < 220; i++) {
      if (await read(fn, ...args)) return;
      await sleep(80);
    }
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
  async function key(key, ctrl = false) {
    for (const type of ["keyDown", "keyUp"])
      await send("Input.dispatchKeyEvent", {
        type,
        key,
        code: key === "k" ? "KeyK" : key,
        windowsVirtualKeyCode: { k: 75, Escape: 27, Enter: 13, Tab: 9 }[key],
        modifiers: ctrl ? 2 : 0,
      });
  }
  async function click(selector) {
    const pt = await read((sel) => {
      const el = [...document.querySelectorAll(sel)].find(
        (n) => n.offsetWidth && n.offsetHeight,
      );
      if (!el) return null;
      el.scrollIntoView({
        block: "center",
        inline: "center",
        behavior: "instant",
      });
      const rect = el.getBoundingClientRect(),
        x = rect.left + rect.width / 2,
        y = rect.top + rect.height / 2;
      return el.contains(document.elementFromPoint(x, y)) ? { x, y } : null;
    }, selector);
    assert.ok(pt, "Nút bị che hoặc thiếu " + selector);
    for (const type of ["mousePressed", "mouseReleased"])
      await send("Input.dispatchMouseEvent", {
        ...pt,
        type,
        button: "left",
        clickCount: 1,
      });
    await sleep(120);
  }
  async function open(app, hash = "") {
    await send("Page.navigate", {
      url: pathToFileURL(resolve(app + ".html")).href + hash,
    });
    await until(
      (name) =>
        location.pathname.endsWith(name + ".html") &&
        document.readyState === "complete" &&
        !!document.querySelector(".vk-switch")?.offsetWidth,
      app,
    );
    if (app === "index") {
      await sleep(1300);
      if (
        await read(() =>
          [...document.querySelectorAll(".welx")].some((x) => x.offsetWidth),
        )
      )
        await click(".welx");
      await sleep(300);
    }
  }
  async function snap(file) {
    if (!process.env.VK_HUB_SHOTS) return;
    const { writeFileSync } = await import("node:fs");
    const img = await send("Page.captureScreenshot", { format: "png" });
    writeFileSync(
      join(process.env.VK_HUB_SHOTS, file + ".png"),
      Buffer.from(img.data, "base64"),
    );
  }
  async function ready(sel) {
    await until((s) => document.querySelector(s)?.offsetWidth > 0, sel);
  }
  async function fits() {
    assert.ok(
      await read(() => document.documentElement.scrollWidth <= innerWidth),
    );
  }
  // Web bookmarks must never mount the offline sign-in simulator, even
  // briefly. Keep the file: tour below as an independent regression check.
  const site = createServer((req, res) => {
    const path = new URL(req.url, "http://localhost").pathname;
    if (path === "/index.html" || path === "/vinakin-id.html") {
      res.setHeader("Content-Type", "text/html; charset=utf-8");
      res.end(readFileSync(resolve(path.slice(1)), "utf8"));
    } else {
      res.writeHead(204).end();
    }
  });
  site.listen(0, "127.0.0.1");
  await once(site, "listening");
  try {
    await send("Network.setBlockedURLs", {
      urls: ["https://*", "ws://*", "wss://*"],
    });
    const base = "http://127.0.0.1:" + site.address().port;
    await width(390);
    await send("Page.navigate", { url: base + "/vinakin-id.html?old=1#old" });
    await ready("#loginMod.open.vi-ready #loginUser");
    assert.equal(await read(() => location.href), base + "/index.html");
    assert.equal(await read(() => document.querySelectorAll("#loginPin").length), 1);
    assert.equal(await read(() => !!document.querySelector(".lgx, #vi-mail")), false);
    await fits();
    await click(".vi-marketing-fields .lgfg");
    await ready(".vi-dialog .vi-primary");
    await click(".vi-dialog .vi-primary");
    await click("#loginMod .lgb2");
    await ready("#connMod.open #rqName");
    await click("#connMod #connBody .lfr button:last-child");
    await until(() => !document.querySelector("#connMod.open"));
    await click("#loginMod .lgb1");
    await ready("#loginErr:not(:empty)");
    await ready("#loginMod.open #loginUser");
  } finally {
    site.close();
    await send("Network.setBlockedURLs", {
      urls: ["https://*", "http://*", "ws://*", "wss://*"],
    });
  }
  const minimize = '.vh-window button[aria-label="Thu nhỏ chat"]';
  await width(1440);
  await send("Page.navigate", {
    url: pathToFileURL(resolve("vinakin-id.html")).href,
  });
  await ready(".vi-phone .vi-scan");
  assert.equal(
    await read(() => document.querySelectorAll(".vh-dock").length),
    0,
  );
  await click(".vi-phone .vi-scan");
  await ready(".vi-dialog .vi-primary");
  await click(".vi-dialog .vi-primary");
  await click('.vi-primary[href="home.html"]');
  await ready(".vh-ball");
  await fits();
  await snap("01-HOME");
  await click('.vh-top button[aria-label="Thiết lập"]');
  await ready('.vh-modal a[href="settings.html"]');
  await click('.vh-modal [aria-label="Đóng"]');
  assert.equal(
    await read(() => document.querySelectorAll(".vh-apps a").length),
    7,
  );
  await click(".vh-hero .vh-gold");
  await ready(".vh-tools form");
  await snap("02-AI");
  await click(minimize);
  await click(".vh-nav button:nth-child(2)");
  await ready(".vh-wrap");
  await click(".vh-nav button:nth-child(3)");
  await click(".vh-scroll button");
  await ready(".vh-columns a.vh-primary");
  await click(".vh-nav button:nth-child(4)");
  await click(".vh-process button:nth-child(2)");
  await ready(".vh-scroll .vh-line");
  await click(".vh-nav button:first-child");
  await click(".vh-top .vh-user");
  await ready("dialog[open]");
  await click('.vh-modal [aria-label="Đóng"]');
  await key("k", true);
  await ready(".vh-modal input[type=search]");
  await key("Escape");
  await click(".vh-ball");
  await ready(".vh-window nav button:first-child");
  await click(".vh-window nav button:first-child");
  await ready(".vh-thread");
  await snap("03-Hop-thu");
  await click('.vh-thread [aria-label="Ghim Phòng Kinh doanh"]');
  await click(".vh-thread > button:first-child");
  await ready(".vh-compose textarea");
  await read(() => document.querySelector(".vh-compose textarea").focus());
  await send("Input.insertText", { text: "Kiểm tra hồ sơ mẫu" });
  await click(".vh-compose .vh-primary");
  await until(() =>
    document
      .querySelector(".vh-messages")
      .textContent.includes("Kiểm tra hồ sơ mẫu"),
  );
  await snap("04-Trao-doi");
  await click(".vh-messages article:last-child footer button:nth-child(2)");
  await click(".vh-compose .vh-primary");
  await click(".vh-window nav button:nth-child(3)");
  await until(() =>
    document
      .querySelector(".vh-tools")
      .textContent.includes("Kiểm tra hồ sơ mẫu"),
  );
  await click(".vh-window nav button:nth-child(4)");
  await ready(".vh-tools article button");
  await click(".vh-tools article button");
  await snap("05-Duyet");
  await click(".vh-tools article button.vh-primary");
  await until(() =>
    document.querySelector(".vh-tools").textContent.includes("Đã duyệt."),
  );
  await click(".vh-window nav button:nth-child(5)");
  await click(".vh-tags button:nth-child(2)");
  await ready(".vh-tools article");
  await click(".vh-tags button:nth-child(4)");
  await ready(".vh-tools textarea");
  await read(() => document.querySelector(".vh-tools textarea").focus());
  await send("Input.insertText", { text: "Mẫu thử ngoại tuyến" });
  await click(".vh-tools form button");
  await until(() =>
    document
      .querySelector(".vh-tools article")
      .textContent.includes("Mẫu thử ngoại tuyến"),
  );
  await click(minimize);
  await click(".vh-pin");
  await ready(".vh-compose textarea");
  await read(() => document.querySelector(".vh-compose textarea").focus());
  await send("Input.insertText", { text: "Nội dung đang soạn" });
  await open("business", "#crm-customers?view=KH-108&full=1");
  await ready(".vh-window");
  assert.equal(
    await read(() => document.querySelector(".vh-compose textarea")?.value),
    "Nội dung đang soạn",
  );
  await click(".vh-window nav button:first-child");
  await until(() =>
    document.querySelector(".vh-context")?.textContent.includes("KH-108"),
  );
  await snap("06-Ho-so");
  await click(".vh-context + button.vh-line");
  await ready('[aria-label="Người cùng trao đổi"]');
  await read(() => {
    const s = document.querySelector('[aria-label="Người cùng trao đổi"]');
    s.selectedIndex = 1;
    s.dispatchEvent(new Event("change", { bubbles: true }));
  });
  await click(".vh-compose button.vh-primary");
  await ready(".vh-compose textarea");
  await click(".vh-compose button[title]");
  await click(".vh-compose .vh-primary");
  await ready(".vh-messages article a");
  await click(minimize);
  for (const name of [
    "index",
    "hr",
    "people",
    "workflow",
    "payroll",
    "settings",
    "business",
    "chat",
  ]) {
    await open(name);
    console.log(
      "Đang kiểm tra",
      name,
      await read(() => ({
        bubble: !!document.querySelector(".vh-ball"),
        login: !!document.querySelector("#loginMod.open"),
        modal: !!document.querySelector("dialog[open],.mb.open"),
      })),
    );
    await fits();
    if (name === "payroll") {
      await ready(".rk-main .rk-title h1");
      assert.equal(
        await read(() =>
          document.querySelector(".rk-title h1").innerText.trim(),
        ),
        "Kỳ lương",
      );
      assert.equal(
        await read(() => !!document.querySelector(".vk-pay-surface")),
        false,
      );
    }
    if (name === "chat" || name === "payroll") {
      assert.equal(
        await read(() => document.querySelectorAll(".vh-ball").length),
        0,
      );
    } else {
      await ready(".vh-ball");
      await click(".vh-ball");
      await ready(".vh-window");
      await click(minimize);
    }
    console.log("Đạt", name);
  }
  // The separate payroll tour remains accessible without a floating chat.
  await open("payroll", "?tour=76");
  await ready(".vk-pay-surface");
  assert.equal(
    await read(() => document.querySelectorAll(".rk-main, .vh-ball").length),
    0,
  );
  await fits();
  await width(390);
  await open("payroll");
  await ready(".rk-main .rk-title h1");
  await fits();
  await click(".vk-switch");
  const chatLink = '#vk-picker a[data-app="chat"]';
  await ready(chatLink);
  await click(chatLink);
  await ready(".vc-app");
  await fits();
  await open("index");
  await click(".vn-more");
  const gear = '.vn-panel a[href="settings.html"]';
  await ready(gear);
  assert.ok(
    await read((selector) => {
      const link = document.querySelector(selector);
      return link.innerText.trim() === "Thiết lập hệ thống" &&
        link.offsetWidth >= 180 && link.offsetHeight >= 40;
    }, gear),
  );
  await click(gear);
  await until(() => location.pathname.endsWith("/settings.html"));
  await ready(".vk-switch");
  await ready(".sc-main");
  const floatingChat = () => !!document.querySelector(".vh-ball")?.offsetWidth;
  assert.equal(await read(floatingChat), false);
  await fits();
  await open("home");
  await fits();
  await snap("07-Mobile");
  await click(".vh-top [aria-label='Đổi giao diện']");
  assert.equal(await read(floatingChat), false);
  await click(".vh-apps a[href='chat.html']");
  await ready(".vc-app");
  await fits();
  await snap("08-Mobile-chat");
  await click(".vk-switch");
  await ready(".vh-home-link");
  await click(".vh-home-link");
  await ready(".vh-apps");
  await snap("09-Toi");
  await width(768);
  await ready(".vh-ball");
  await click(".vh-ball");
  await ready(".vh-window");
  await fits();
  await click(minimize);
  await width(1280);
  await fits();
  await snap("10-Desktop-toi");
  assert.deepEqual(errors, []);
});
