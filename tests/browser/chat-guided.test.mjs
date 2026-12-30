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
  "Chat nhanh · người mới, riêng tư, hồ sơ, nhắc hẹn và hàng chờ",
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
      if (!process.env.VK_GUIDE_SHOTS) return;
      const img = await send("Page.captureScreenshot", { format: "png" });
      await writeFile(
        join(process.env.VK_GUIDE_SHOTS, name + ".png"),
        Buffer.from(img.data, "base64"),
      );
    }

    const home = pathToFileURL(resolve("home.html")).href;
    const input = async (s, text) => {
      await press(s);
      await send("Input.insertText", { text });
      await sleep(130);
    };
    const key = async (key, code) => {
      for (const type of ["keyDown", "keyUp"])
        await send("Input.dispatchKeyEvent", {
          type,
          key,
          code: key,
          windowsVirtualKeyCode: code,
        });
      await sleep(180);
    };
    const issues = [];
    const check = async (label, fn) => {
      if (!(await read(fn))) issues.push(label);
    };
    const compose = ".vh-compose textarea",
      submit = ".vh-compose .vh-primary";
    // Open with a visible launcher, then exercise the existing window on a phone.
    const openCompactChat = async () => {
      await width(768);
      await press(".vh-ball");
      await width(390);
    };
    await width(1280);
    await send("Page.navigate", { url: home });
    await until(() => !!document.querySelector(".vh-head"));
    await press('.vh-head[data-room="nhom-kinh-doanh"]');
    await width(390);
    assert.equal(await read(() => document.querySelector(".vh-ball")?.offsetWidth), 0);
    await press(".vq-ask");
    await press(".vq-guide .vh-line");
    await check(
      "01 Chỉ một ô nhập riêng, tự đặt con trỏ",
      () =>
        !document.querySelector(".vh-compose textarea") &&
        document.activeElement === document.querySelector(".vq-guide input"),
    );
    await send("Emulation.setDeviceMetricsOverride", {
      width: 390,
      height: 450,
      deviceScaleFactor: 1,
      mobile: false,
    });
    await sleep(250);
    await check("08 Ô hỏi phải bấm được khi vùng hiển thị thấp", () => {
      const n = document.querySelector(".vq-guide input"),
        r = n.getBoundingClientRect();
      return document.elementFromPoint(r.x + 10, r.y + 15) === n;
    });
    await shot("M10-Rieng");
    await width(390);
    await key("Escape", 27);
    await check(
      "07 Esc trở lại phòng",
      () =>
        !!document.querySelector(".vh-compose textarea") &&
        !document.querySelector(".vq-guide"),
    );
    if (!(await read(() => !!document.querySelector(".vh-window"))))
      await openCompactChat();
    await input(compose, "Giữ câu này. @AI Tóm tắt");
    await press(submit);
    await press('[aria-label="Đóng trợ lý"]');
    await check(
      "03 Giữ nháp trước lệnh",
      () =>
        document.querySelector(".vh-compose textarea").value === "Giữ câu này.",
    );
    await press(".vh-scope button:last-child");
    await press('[aria-label="Về hộp thư"]');
    await press(".vq-sections button:nth-child(2)");
    await check(
      "06 Đọc hết không còn số trên Chat",
      () =>
        !document.querySelector(".vh-window nav button:first-child em") &&
        document.querySelector(".vq-list").innerText.includes("đọc hết"),
    );
    await press(".vq-sections button:first-child");
    await input('[aria-label="Tìm hội thoại"]', "KH-108");
    await check(
      "05 Tìm tiếp KH-108 từ Chat",
      () => !!document.querySelector(".vq-list a[href*='KH-108']"),
    );
    await press(".vq-priority");
    await press(".vh-follow button.vh-line");
    await check(
      "02 Phân biệt nút nội bộ và phản hồi khách",
      () =>
        document
          .querySelector(".vh-compose .vh-primary")
          ?.innerText.includes("nội bộ") &&
        document.querySelector(".vh-scope").innerText.includes("Trả lời"),
    );
    await check("08 Nút công cụ tối thiểu 40px", () =>
      [
        ...document.querySelectorAll(
          ".vh-messages footer button,.vq-composebar button",
        ),
      ]
        .filter((n) => n.offsetWidth)
        .every((n) => n.offsetWidth >= 40 && n.offsetHeight >= 40),
    );
    await press('[aria-label="Về hộp thư"]');
    await check("07 Về hàng chờ", () => !!document.querySelector(".vh-follow"));
    if (!(await read(() => !!document.querySelector(".vh-follow"))))
      await press(".vq-priority");
    await press(".vh-follow a.vh-line");
    await until(
      () =>
        location.hash.includes("TN-001") &&
        !!document.querySelector(".vh-ball"),
    );
    await sleep(360);
    await check(
      "04 TN-001 không bị che",
      () => !document.querySelector(".vh-window"),
    );
    assert.deepEqual(issues, []);
    const clickText = async (selector, text) => {
      const index = await read(
        (s, t) =>
          Array.from(document.querySelectorAll(s)).findIndex(
            (n) => n.offsetWidth && n.innerText.includes(t),
          ),
        selector,
        text,
      );
      assert.ok(index >= 0, "Thiếu nút " + text);
      await read(
        (s, i) => document.querySelectorAll(s)[i].setAttribute("data-ux", "go"),
        selector,
        index,
      );
      await press('[data-ux="go"]');
      await read(() =>
        document
          .querySelectorAll("[data-ux]")
          .forEach((n) => n.removeAttribute("data-ux")),
      );
    };

    await shot("M11-TN001");
    await press(".vg-return");
    await until(() => !!document.querySelector(".vh-follow"));
    await press(".vh-follow .vq-line button");
    await press(".vh-window nav button:last-child");
    await input(".vh-records input", "KH-108");
    await press(".vh-records a[href*='KH-108']");
    await until(
      () =>
        location.hash.includes("KH-108") &&
        !document.querySelector(".vh-window"),
    );
    await openCompactChat();
    await press(".vh-window nav button:last-child");
    await press(".vg-history details:nth-of-type(2)>summary");
    await shot("M11-Khach");
    assert.ok(
      await read(() =>
        document.querySelector(".vg-history").textContent.includes("CH-249"),
      ),
    );
    await press('[aria-label="Thu nhỏ chat"]');
    await send("Page.navigate", { url: home });
    await until(
      () =>
        location.pathname.endsWith("home.html") &&
        !!document.querySelector(".vh-head"),
    );
    await openCompactChat();
    await shot("M9-Hop-thu");
    await press(".vg-help");
    await shot("M9-Huong-dan");
    await press(".vg-tips button");
    await shot("M15-Cho");
    await clickText(".vh-follow .vh-line", "Showroom Tây Hồ");
    await shot("M10-Phong");
    await press(".vg-wait button");
    assert.ok(
      await read(() =>
        document
          .querySelector(".vg-recipient")
          .innerText.includes("Đại lý An Phát"),
      ),
    );
    await press(".vh-compose textarea");
    await send("Input.insertText", {
      text: "Chiều em gửi báo giá. Nội bộ KH-105.",
    });
    await sleep(120);
    await press(".vh-compose .vh-primary");
    await shot("M14-Kiem-tra");
    assert.equal(
      await read(
        () => document.querySelector(".vh-compose .vh-primary").disabled,
      ),
      true,
    );
    await press(".vg-review input");
    await press(".vh-compose .vh-row button:first-child");
    await read(() => document.querySelector(".vh-compose textarea").select());
    await send("Input.insertText", { text: "Chiều em gửi báo giá." });
    await sleep(200);
    await press(".vh-compose .vh-primary");
    assert.equal(
      await read(() => !!document.querySelector(".vg-review")),
      false,
    );
    await press(".vh-compose .vh-primary");
    await until(() => !!document.querySelector(".vg-promise"));
    assert.ok(await read(() => !!document.querySelector(".vg-next")));
    await shot("M12-Hen");
    await press(".vg-promise button");
    await read(() => {
      const n = document.querySelector(".vg-promise input");
      Object.getOwnPropertyDescriptor(
        HTMLInputElement.prototype,
        "value",
      ).set.call(n, "2099-12-20T16:00");
      n.dispatchEvent(new Event("input", { bubbles: true }));
    });
    await press(".vg-promise .vh-primary");
    await sleep(200);
    assert.ok(
      await read(() =>
        document.querySelector(".vg-saved")?.innerText.includes("16:00"),
      ),
    );
    await press('[aria-label="Về hộp thư"]');
    await clickText(".vh-follow .vq-chips button", "Cuối ngày");
    await shot("M16-Cuoi-ngay");
    await clickText(".vg-shift button", "Lời hẹn");
    await press(".vh-follow article button.vh-line");
    await shot("M12-Nguon");
    assert.ok(
      await read(() =>
        document
          .querySelector("article.vg-mark")
          ?.innerText.includes("Chiều em gửi báo giá."),
      ),
    );
    await press('[aria-label="Thu nhỏ chat"]');
    assert.equal(await read(() => !!document.querySelector('[aria-label="Vai trò bản thử"]')), false);
    await read(() => {
      sessionStorage.setItem("vk.group.position", "sale");
      window.dispatchEvent(new Event("vk-group"));
    });
    await sleep(300);
    await openCompactChat();
    await press(".vq-priority");
    await clickText(".vh-follow .vq-chips button", "Bàn giao");
    await shot("M13-Cho-nhan");
    await press(".vg-receipt button");
    await sleep(280);
    await shot("M13-Da-nhan");
    assert.ok(
      await read(() =>
        document.querySelector(".vg-shift").innerText.includes("1 đã nhận"),
      ),
    );
    assert.ok(
      await read(() =>
        [...document.querySelectorAll(".vg-receipt")].every((n) =>
          n.innerText.includes("Hoàng Anh"),
        ),
      ),
    );
    await send("Page.reload");
    await until(() => !!document.querySelector(".vq-priority"));
    await press(".vq-priority");
    await clickText(".vh-follow .vq-chips button", "Bàn giao");
    assert.ok(
      await read(() =>
        document.querySelector(".vg-shift").innerText.includes("1 đã nhận"),
      ),
    );
    await width(1280);
    await press('.vh-top button[aria-label="Đổi giao diện"]');
    await until(() => !!document.querySelector(".vh-dock.vh-night"));
    await width(768);
    await until(() => document.documentElement.scrollWidth <= innerWidth);
    await width(1280);
    await shot("M13-Ban-giao");

    assert.deepEqual(errors, []);
  },
);
