import test from "node:test";
import assert from "node:assert/strict";
import { spawn } from "node:child_process";
import { once } from "node:events";
import { existsSync } from "node:fs";
import { mkdtemp, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";
import { pathToFileURL } from "node:url";
import { setTimeout as sleep } from "node:timers/promises";

test(
  "Chat theo cỡ màn hình, đổi hội thoại, giữ nháp và tra hồ sơ",
  { timeout: 180000 },
  async (t) => {
    const bin =
      process.env.CHROME_BIN ||
      [
        "C:/Program Files/Google/Chrome/Application/chrome.exe",
        "/usr/bin/google-chrome",
        "/usr/bin/chromium",
        "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome",
      ].find(existsSync);
    assert.ok(bin, "Cần Chrome hoặc CHROME_BIN");
    const dir = await mkdtemp(join(tmpdir(), "vk-avatars-"));
    const app = spawn(
      bin,
      [
        "--headless=new",
        "--disable-background-networking",
        "--disable-gpu",
        "--disable-extensions",
        "--no-first-run",
        "--user-data-dir=" + dir,
        "--remote-debugging-port=0",
        "about:blank",
      ],
      { windowsHide: true, stdio: ["ignore", "ignore", "pipe"] },
    );
    let ws;
    t.after(async () => {
      ws?.close();
      if (app.exitCode === null) {
        const closed = once(app, "exit");
        app.kill();
        await closed;
      }
      await rm(dir, {
        recursive: true,
        force: true,
        maxRetries: 10,
        retryDelay: 200,
      });
    });
    const address = await new Promise((ok, fail) => {
      const timeout = setTimeout(
        () => fail(Error("Không khởi động được Chrome")),
        30000,
      );
      app.stderr.on("data", (chunk) => {
        const found = String(chunk).match(
          /DevTools listening on (ws:\/\/127\.0\.0\.1:\d+\/[^\s]+)/,
        );
        if (found) {
          clearTimeout(timeout);
          ok(found[1]);
        }
      });
    });
    ws = new WebSocket(address);
    await once(ws, "open");
    let seq = 0,
      sessionId;
    const calls = new Map(),
      errors = [];
    ws.onmessage = ({ data }) => {
      const event = JSON.parse(data);
      if (event.method === "Runtime.exceptionThrown")
        errors.push(event.params.exceptionDetails.text);
      calls.get(event.id)?.(event);
    };
    const send = (method, params = {}) =>
      new Promise((resolve, reject) => {
        const id = ++seq;
        const timer = setTimeout(() => reject(Error(method)), 20000);
        calls.set(id, (reply) => {
          clearTimeout(timer);
          calls.delete(id);
          if (reply.error) reject(Error(reply.error.message));
          else resolve(reply.result);
        });
        ws.send(JSON.stringify({ id, method, params, sessionId }));
      });
    const { targetId } = await send("Target.createTarget", {
      url: "about:blank",
    });
    sessionId = (
      await send("Target.attachToTarget", { targetId, flatten: true })
    ).sessionId;
    for (const api of ["Page", "Runtime", "Network"])
      await send(api + ".enable");
    await send("Network.setBlockedURLs", {
      urls: ["http://*", "https://*", "ws://*", "wss://*"],
    });
    async function read(fn, ...args) {
      const answer = await send("Runtime.evaluate", {
        expression: "(" + fn + ")(..." + JSON.stringify(args) + ")",
        returnByValue: true,
      });
      assert.ifError(answer.exceptionDetails?.exception?.description);
      return answer.result.value;
    }
    async function until(fn, ...args) {
      for (let i = 0; i < 70; i++) {
        if (await read(fn, ...args)) return;
        await sleep(90);
      }
      assert.fail(String(fn) + " " + args);
    }
    async function press(s) {
      const p = await read((selector) => {
        const el = [...document.querySelectorAll(selector)].find(
          (e) => e.offsetWidth && e.offsetHeight,
        );
        if (!el) return null;
        el.scrollIntoView({ block: "nearest", behavior: "instant" });
        const r = el.getBoundingClientRect(),
          x = r.x + r.width / 2,
          y = r.y + r.height / 2;
        return el.contains(document.elementFromPoint(x, y)) ? { x, y } : null;
      }, s);
      assert.ok(p, "Không bấm được " + s);
      for (const type of ["mousePressed", "mouseReleased"])
        await send("Input.dispatchMouseEvent", {
          type,
          ...p,
          button: "left",
          clickCount: 1,
        });
      await sleep(190);
    }
    async function width(width) {
      await send("Emulation.setDeviceMetricsOverride", {
        width,
        height: 844,
        mobile: false,
        deviceScaleFactor: 1,
      });
      await sleep(170);
    }
    async function shot(name) {
      if (!process.env.VK_HEAD_SHOTS) return;
      const img = await send("Page.captureScreenshot", { format: "png" });
      await writeFile(
        join(process.env.VK_HEAD_SHOTS, name + ".png"),
        Buffer.from(img.data, "base64"),
      );
    }
    const open = async (file, suffix = "") => {
      await send("Page.navigate", {
        url: pathToFileURL(resolve(file + ".html")).href + suffix,
      });
      await until(
        (name) =>
          location.pathname.endsWith(name + ".html") &&
          document.readyState === "complete" &&
          !!document.querySelector(".vk-switch")?.offsetWidth,
        file,
      );
      await sleep(280);
    };
    await width(1440);
    await open("home");
    await shot("11-Avatar");
    assert.equal(
      await read(() => document.querySelectorAll(".vh-ball").length),
      1,
    );
    assert.equal(
      await read(
        () =>
          getComputedStyle(document.querySelector(".vh-hero"), "::after")
            .backgroundImage,
      ),
      "none",
    );
    const visible = () =>
      [...document.querySelectorAll(".vh-head")]
        .filter((e) => e.offsetWidth && e.offsetHeight)
        .map((e) => e.dataset.room);
    const ids = await read(visible);
    assert.equal(new Set(ids).size, 3);
    const head = (id) => '.vh-head[data-room="' + id + '"]';
    const minimize = 'button[aria-label="Thu nhỏ chat"]';
    await press(head(ids[0]));
    await until(() => !!document.querySelector(".vh-compose textarea"));
    await press(".vh-compose textarea");
    await send("Input.insertText", { text: "Nháp riêng của nhóm" });
    await press(head(ids[1]));
    await until(
      () => document.querySelector(".vh-compose textarea")?.value === "",
    );
    assert.deepEqual(
      await read(visible),
      ids,
      "Đổi phòng không làm nhảy vị trí avatar",
    );
    await press(head(ids[0]));
    await until(
      () =>
        document.querySelector(".vh-compose textarea")?.value ===
        "Nháp riêng của nhóm",
    );
    await shot("12-Chuyen-nhom");
    await press(minimize);
    await press(".vh-fold");
    assert.deepEqual(await read(visible), []);
    await press(".vh-fold");
    await width(1280);
    await open("business", "#crm-customers?view=KH-108&full=1");
    await press(".vh-ball");
    await press('.vh-window nav button[aria-label="Hồ sơ"]');
    await until(
      () => !!document.querySelector('.vh-records a[href*="KH-108"]'),
    );
    await shot("13-Ho-so-chat");
    await press('.vh-records input[type="search"]');
    await send("Input.insertText", { text: "KH-104" });
    await until(
      () => !!document.querySelector('.vh-records a[href*="KH-104"]'),
    );
    await press(minimize);
    await width(1200);
    const desktop = await read(visible);
    assert.ok(desktop.length >= 2);
    await press(head(desktop[0]));
    await until(() => !!document.querySelector(".vh-compose textarea"));
    await press(head(desktop[1]));
    const fits = () => document.documentElement.scrollWidth <= innerWidth;
    assert.ok(await read(fits));
    await press(minimize);
    // Tablet keeps one compact launcher. Phone uses the app picker instead.
    const buttons = () =>
      [...document.querySelectorAll(".vh-ball")]
        .filter((el) => el.offsetWidth && el.offsetHeight)
        .map((el) => [el.offsetWidth, el.offsetHeight]);
    for (const w of [1199, 768]) {
      await width(w);
      assert.deepEqual(await read(visible), [], String(w));
      assert.deepEqual(await read(buttons), [[44, 44]], String(w));
      assert.ok(await read(fits));
    }
    await shot("14-Chat-tablet");
    await press(".vh-ball");
    await press('.vh-window nav button[aria-label="Hồ sơ"]');
    await until(
      () => !!document.querySelector('.vh-records a[href*="KH-108"]')?.offsetWidth,
    );
    // A window opened deliberately stays usable when the viewport narrows.
    for (const w of [767, 390]) {
      await width(w);
      assert.deepEqual(await read(visible), [], String(w));
      assert.deepEqual(await read(buttons), [], String(w));
      assert.ok(await read(() => !!document.querySelector(".vh-window")?.offsetWidth));
      assert.ok(await read(fits));
    }
    await press('.vh-records a[href*="KH-108"]');
    await until(
      () =>
        location.hash.includes("view=KH-108") &&
        !document.querySelector(".vh-window"),
    );
    assert.deepEqual(await read(buttons), []);
    await press(".vk-switch");
    const chat = '#vk-picker a[data-app="chat"]';
    await until((s) => !!document.querySelector(s)?.offsetWidth, chat);
    await press(chat);
    await until(
      () =>
        location.pathname.endsWith("/chat.html") &&
        !!document.querySelector(".vc-app")?.offsetWidth,
    );
    assert.ok(await read(fits));
    await shot("15-Chat-mobile");
    await width(1280);
    for (const file of [
      "business",
      "hr",
      "people",
      "workflow",
      "payroll",
      "settings",
      "index",
    ]) {
      await open(file);
      if (file === "index") {
        await sleep(1300);
        if (
          await read(() =>
            [...document.querySelectorAll(".welx")].some((n) => n.offsetWidth),
          )
        ) {
          await press(".welx");
        }
      }
      if (file === "payroll") {
        await until(() => !!document.querySelector(".rk-main")?.offsetWidth);
        assert.equal(
          await read(() => !!document.querySelector(".vh-ball")),
          false,
        );
      } else {
        await until(() => !!document.querySelector(".vh-ball")?.offsetWidth);
      }
      const mascots = await read(() =>
        [
          ...document.querySelectorAll(
            ".vh-ball, .advfab, .vk-character, .hero > .mascot, #greetZ img.gm",
          ),
        ]
          .filter((el) => el.offsetWidth && el.offsetHeight)
          .map((el) => el.className),
      );
      assert.deepEqual(mascots, file === "payroll" ? [] : ["vh-ball"], file);
    }
    assert.deepEqual(errors, []);
  },
);
