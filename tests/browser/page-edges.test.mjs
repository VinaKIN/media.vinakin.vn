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
test(
  "Cạnh trang và vùng thao tác Chat của các ứng dụng",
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
    const dir = mkdtempSync(join(tmpdir(), "vk-layout-"));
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
    const issues = [];
    const reserved = ["home", "hr", "people", "settings", "workflow"];
    for (const page of [
      "home",
      "business",
      "hr",
      "people",
      "workflow",
      "payroll",
      "settings",
      "chat",
      "mail",
      "index",
      "marketing",
      "marketing-v10",
      "vinakin-id",
      "crm-7-moc",
    ]) {
      const url = pathToFileURL(resolve(page + ".html")).href;
      const seen = new Set();
      for (const theme of ["dark", "light"]) {
        await width(1521);
        const setup = await send("Page.addScriptToEvaluateOnNewDocument", {
          source: `localStorage.setItem("vk-cc-theme","${theme}");localStorage.setItem("vh.bubble.edge","${theme === "dark" ? "r" : "l"},0");`,
        });
        await send("Page.navigate", { url });
        await until(
          (name) =>
            location.pathname.endsWith("/" + name + ".html") &&
            document.readyState === "complete" &&
            document.body.innerText.trim().length > 20,
          page,
        );
        await send("Page.removeScriptToEvaluateOnNewDocument", setup);
        await sleep(350);
        const widths = [1521, 1280, 1200, 1199, 768, 390, 320];
        if (page === "home") widths.push(1051, 901, 641, 360, 346);
        for (const w of widths) {
          if (w !== 1521) await width(w);
          const m = await read(() => {
            const html = document.documentElement;
            const hero = document.querySelector(".vh-home .vh-hero");
            const mascot = hero?.querySelector(".vh-greeter img");
            const rect = mascot?.getBoundingClientRect();
            const banner = hero?.getBoundingClientRect();
            const title = document.querySelector(".vh-top .vh-brand b");
            const search = document.querySelector(".vh-top .vh-find");
            const badTitle =
              !!hero &&
              (title?.textContent !== "Bàn Làm Việc" ||
                !title.offsetWidth ||
                !search ||
                title.getBoundingClientRect().right >
                  search.getBoundingClientRect().left ||
                !document.title.includes("Bàn Làm Việc"));
            const badMascot =
              !!hero &&
              (!mascot?.naturalWidth ||
                !rect.width ||
                !rect.height ||
                rect.top < banner.top ||
                rect.right > banner.right ||
                rect.bottom > banner.bottom ||
                rect.left < banner.left ||
                [...hero.querySelectorAll("h1, .vh-kicker, p, button, a")].some(
                  (el) => {
                    const other = el.getBoundingClientRect();
                    return (
                      rect.left < other.right &&
                      rect.right > other.left &&
                      rect.top < other.bottom &&
                      rect.bottom > other.top
                    );
                  },
                ));
            const body = getComputedStyle(document.body);
            const header = document.querySelector(".vh-top, .vn-head, header");
            const ball = document.querySelector(".vh-float .vh-ball");
            const box = ball?.getBoundingClientRect();
            const visible = box && box.width && box.height;
            const edges = [
              parseFloat(body.paddingLeft),
              parseFloat(body.paddingRight),
            ];
            const hit = visible
              ? document.elementFromPoint(
                  box.x + box.width / 2,
                  box.y + box.height / 2,
                )
              : null;
            const top = header?.getBoundingClientRect();
            const main = document
              .querySelector(".vh-home main")
              ?.getBoundingClientRect();
            const overlaps =
              main && visible && box.left < main.right && box.right > main.left;
            const wrongTheme =
              document.querySelector(".vh-home") &&
              !document.querySelector(
                localStorage.getItem("vk-cc-theme") === "dark"
                  ? ".vh-night.vh-home"
                  : ".vh-day.vh-home",
              );
            return {
              hero: !!hero,
              badMascot,
              badTitle,
              overlaps: !!overlaps,
              wrongTheme: !!wrongTheme,
              pad: Math.max(...edges),
              overflow: html.scrollWidth - html.clientWidth,
              dock: !!ball,
              covered: !!visible && !ball.contains(hit),
              edge:
                top && top.width
                  ? Math.round(html.clientWidth - top.width)
                  : null,
              blank: !document.body.innerText.trim(),
            };
          });
          if (m.pad) seen.add("lề " + m.pad);
          const badFrame =
            reserved.includes(page) &&
            (m.edge !== 0 || m.pad || !m.dock || (w >= 1200 && m.overlaps));
          if (
            m.overflow > 1 ||
            m.blank ||
            m.covered ||
            m.wrongTheme ||
            badFrame ||
            m.badMascot ||
            m.badTitle ||
            (page === "home" && !m.hero)
          )
            issues.push([page, theme, w, m]);
        }
      }
      console.log(
        page,
        [...seen].join(", "),
        issues.filter(([app]) => app === page).length,
      );
    }
    if (issues.length) console.log(JSON.stringify(issues));
    assert.deepEqual(errors, []);
    assert.equal(issues.length, 0);
  },
);
