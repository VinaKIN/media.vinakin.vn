import test from "node:test";
import assert from "node:assert/strict";
import { spawn } from "node:child_process";
import { once } from "node:events";
import { existsSync } from "node:fs";
import { mkdtemp, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";
import { pathToFileURL } from "node:url";
import { setTimeout as sleep } from "node:timers/promises";

test(
  "Q96, Q98 · Chat nhanh, trao đổi nội bộ, nháp hai chiều, bình chọn và khách chờ",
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
    const dir = await mkdtemp(join(tmpdir(), "vk-chat-check-"));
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

    await width(1366);
    const home = pathToFileURL(resolve("home.html")).href;
    await send("Page.navigate", { url: home });
    await until(() => !!document.querySelector(".vh-head"));
    const type = (text) => send("Input.insertText", { text });

    const head = '.vh-head[data-room="nhom-kinh-doanh"]';
    const compose = ".vh-compose textarea";
    const textIn = async (s, text) => {
      await press(s);
      await type(text);
      await sleep(100);
    };
    const sendMessage = ".vh-compose .vh-primary";
    const goChat = 'a[aria-label="Mở VINAKIN CHAT đầy đủ"]';
    const privacy = () =>
      read(() => document.querySelector(".vh-messages")?.innerText);
    const action = async (label, area = ".vh-window") => {
      const sel = await read(
        (title, where) => {
          const el = [...document.querySelectorAll(where + " button")].find(
            (x) => x.offsetWidth && x.innerText.trim() === title,
          );
          return el ? [...document.querySelectorAll("button")].indexOf(el) : -1;
        },
        label,
        area,
      );
      assert.ok(sel >= 0, "Không thấy " + label);
      await read((i) => {
        document.querySelectorAll("button")[i].dataset.qa = "q" + i;
      }, sel);
      await press("[data-qa=q" + sel + "]");
    };
    await press(head);
    await until(() => !!document.querySelector(".vh-compose textarea"));
    await textIn(compose, "@CSKH Hẹn showroom");
    await press(sendMessage);
    await until(() => !!document.querySelector(".vq-answer"));
    await action("Chèn nháp · Chưa gửi");
    assert.ok(!(await privacy()).includes("showroom"));
    assert.ok(
      await read(() =>
        document
          .querySelector(".vh-compose textarea")
          .value.includes("showroom"),
      ),
    );
    await press(goChat);
    await until(
      () => !!document.querySelector('.vc-app textarea[aria-label="Tin nhắn"]'),
    );
    assert.ok(
      await read(() =>
        document
          .querySelector('textarea[aria-label="Tin nhắn"]')
          .value.includes("showroom"),
      ),
    );
    await read(() => {
      const el = document.querySelector('textarea[aria-label="Tin nhắn"]');
      el.focus();
      el.setSelectionRange(el.value.length, el.value.length);
    });
    await type(" @AI");
    await until(() => !!document.querySelector(".vc-pop button"));
    await action("✦ @AI · AI riêng", ".vc-compose");
    await until(() => !!document.querySelector(".vq-full .vq-answer"));
    await send("Page.navigate", { url: home });
    await until(() => !!document.querySelector(".vh-compose textarea"));
    await press('[aria-label="Bình chọn"]');
    await textIn(".vq-guide input", "Mẫu thử nào?");
    await textIn(".vq-guide textarea", "Trắng\nNâu");
    await action("Tạo bình chọn");
    await until(() => !!document.querySelector(".vq-poll"));
    await press(".vq-poll button");
    assert.equal(
      await read(() =>
        document.querySelector(".vq-poll button").getAttribute("aria-pressed"),
      ),
      "true",
    );
    await press('[aria-label="Về hộp thư"]');
    await action("Phân loại");
    await action("Công trình");
    await action("Cần trả lời");
    const waiting = await read(
      () => document.querySelectorAll(".vh-thread").length,
    );
    assert.ok(waiting > 0);
    await press(".vh-thread>button:first-child");
    await textIn(compose, "Nội bộ mẫu");
    await press(sendMessage);
    assert.equal(
      await read(() => document.querySelectorAll(".vh-thread").length),
      waiting,
    );
    await press(".vh-scope button:first-of-type");
    assert.ok(!(await privacy()).includes("Nội bộ mẫu"));
    await textIn(compose, "Đã nhận yêu cầu mẫu");
    await press(sendMessage);
    await until(() =>
      document
        .querySelector(".vh-compose")
        .innerText.includes("Xác nhận gửi thử"),
    );
    assert.equal(
      await read(() => document.querySelectorAll(".vh-thread").length),
      waiting,
    );
    await action("Xác nhận gửi thử");
    await until(() =>
      document
        .querySelector(".vh-messages")
        ?.innerText.includes("Đã nhận yêu cầu mẫu"),
    );
    assert.equal(
      await read(() => document.querySelectorAll(".vh-thread").length),
      waiting - 1,
    );
    await width(390);
    await press('[aria-label="Về hộp thư"]');
    assert.equal(
      await read(() => document.querySelectorAll(".vh-thread").length),
      waiting - 1,
    );
    await press(".vq-priority");
    await until(() => !!document.querySelector(".vh-follow"));
    assert.equal(
      await read(() => document.documentElement.scrollWidth <= innerWidth),
      true,
    );

    assert.deepEqual(errors, []);
  },
);
