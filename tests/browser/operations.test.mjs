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
import { sampleAccount } from "./sample-account.mjs";

// Hồ sơ tạm, trang tĩnh, không truy cập dịch vụ ngoài. Node 24+ có sẵn WebSocket.
test(
  "Điều hành 69 · các vai trò và quy trình nhận khách",
  { timeout: 360000 },
  async (t) => {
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
    for (const api of ["Page", "Runtime", "Network"])
      await send(api + ".enable");
    await send("Network.setBlockedURLs", {
      urls: ["https://*", "http://*", "ws://*", "wss://*"],
    });
    await send("Browser.setDownloadBehavior", { behavior: "deny" }, true);

    async function read(fn, ...args) {
      const r = await send("Runtime.evaluate", {
        expression: "(" + String(fn) + ")(..." + JSON.stringify(args) + ")",
        returnByValue: true,
      });
      assert.ok(
        !r.exceptionDetails,
        r.exceptionDetails?.exception?.description,
      );
      return r.result.value;
    }
    async function until(fn, ...args) {
      for (let i = 0; i < 220; i++) {
        if (await read(fn, ...args)) return;
        await sleep(80);
      }
      assert.fail(
        "Không thấy trạng thái mong đợi " +
          String(fn).slice(0, 120) +
          " " +
          args,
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
    async function fill(selector, value) {
      await read(
        (s, v) => {
          const field = document.querySelector(s);
          Object.getOwnPropertyDescriptor(
            HTMLInputElement.prototype,
            "value",
          ).set.call(field, v);
          field.dispatchEvent(new Event("input", { bubbles: true }));
        },
        selector,
        value,
      );
    }
    async function nav(hash) {
      await read((h) => {
        location.hash = h;
      }, hash);
      await sleep(180);
      await fits();
    }
    const who = async (role) => {
      assert.equal(await read(() => !!document.querySelector('select[aria-label="Vai trò thử"]')), false);
      await read(sampleAccount, role);
      const before = await read(() => performance.timeOrigin);
      await send("Page.reload");
      await until((old) => performance.timeOrigin !== old && document.readyState === "complete", before);
      await ready(".sc-content");
    };
    await width(1440);
    await open("settings", "#links");
    await ready(".op-cards");
    await snap("Kenh");
    assert.equal(
      await read(() => document.querySelectorAll(".op-cards article").length),
      11,
    );
    await who("admin");
    await click(".op-hero button");
    await ready(".op-form");
    await fill(".op-form input[placeholder]", "web-01");
    await click(".op-form input[type=checkbox]");
    await click(".op-primary");
    await ready(".op-cards");
    await nav("desk/leads");
    await ready("input[name=event]");
    await fill("input[name=event]", "lead-01");
    await read(() => {
      const f = document.querySelector("select[name=city]");
      f.value = "Hà Nội";
      f.dispatchEvent(new Event("change", { bubbles: true }));
    });
    for (const name of ["contact", "consent", "need"])
      await click('input[name="' + name + '"]');
    await click(".op-primary");
    await until(() => document.body.innerText.includes("Chờ tiếp nhận"));
    await until(() => document.body.innerText.includes("Mã tiềm năng"));
    await who("sale");
    await click(".op-box button");
    await until(() => document.body.innerText.includes("Đã tiếp nhận"));
    await nav("desk/finance");
    await until(() => document.body.innerText.includes("chưa được cấp quyền"));
    await who("finance");
    await nav("desk/finance");
    await ready(".op-stock");
    await snap("Ke-toan");
    await click(".op-stock summary");
    await fill(".op-stock input", "Đề nghị kiểm đếm");
    await click('.op-stock details[open] form button:not([type="button"])');
    await until(() => document.body.innerText.includes("Đang chờ Kho"));
    await who("warehouse");
    await click(".op-box button");
    await until(() => document.body.innerText.includes("Đã kiểm tra"));
    await who("admin");
    await nav("desk/grants");
    await fill('[name="end"]', "2027-01-01");
    await click('.op-form button:not([type="button"])');
    await ready(".op-impact");
    await click(".op-primary");
    await until(() => document.body.innerText.includes("CẤP QUYỀN"));
    await who("director");
    await click(".op-primary");
    await until(() =>
      document.body.innerText.includes("Không có đề nghị đang chờ"),
    );
    await who("deputy");
    await nav("desk/clients");
    await ready(".op-list button");
    await click(".op-list button");
    assert.ok(
      !(await read(() => document.body.innerText.includes("Tài chính"))),
    );
    await who("director");
    for (const w of [390, 768, 1280, 1440]) {
      await width(w);
      for (const page of [
        "links",
        "desk",
        "desk/clients",
        "desk/map",
        "desk/grants",
        "desk/alerts",
        "desk/finance",
        "desk/log",
      ]) {
        await nav(page);
        await ready(".sc-content article");
        if (w === 390 && page === "links") await snap("Mobile");
      }
    }
    await read(() => {
      sessionStorage.setItem("vk.group.position", "dealer");
      window.dispatchEvent(new Event("vk-group"));
    });
    await until(() =>
      document.body.innerText.includes("Đại lý không có quyền"),
    );
    await nav("desk/clients");
    assert.equal(
      await read(
        () =>
          document.querySelector(
            ".op-list, .op-cards, .op-stock, select[aria-label='Vai trò thử']",
          ) === null,
      ),
      true,
    );
    assert.deepEqual(errors, []);
  },
);
