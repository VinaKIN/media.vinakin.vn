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
test("Các nút trên bảy ứng dụng VinaKIN", { timeout: 180000 }, async (t) => {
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
    for (let i = 0; i < 80; i++) {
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
  const apps = [
    "business",
    "chat",
    "people",
    "payroll",
    "workflow",
    "hr",
    "index",
  ];
  for (const app of apps)
    await t.test(
      app + " · chuyển ứng dụng, tìm kiếm, Esc và màn nhỏ",
      async () => {
        await width(1440);
        await open(app);
        for (const w of [1440, 1280, 768, 390]) {
          await width(w);
          assert.ok(
            await read(
              () => document.documentElement.scrollWidth <= innerWidth,
            ),
          );
          await click(".vk-switch");
          const links = await read(() =>
            [...document.querySelectorAll("#vk-picker a[href]")]
              .filter((e) => e.offsetWidth)
              .map((e) => e.getAttribute("href").split(/[?#]/)[0]),
          );
          // Menu 30/12 chỉ đưa tới CRM Marketing. index vẫn phục vụ đăng nhập.
          assert.ok(!links.includes("index.html"));
          for (const other of apps.filter((x) => x !== app))
            assert.ok(
              links.includes((other === "index" ? "marketing-v10" : other) + ".html"),
              app + " → " + other + " " + w,
            );
          await key("Escape");
          await sleep(200);
        }
        await width(1280);
        await key("k", true);
        await until(() => document.activeElement instanceof HTMLInputElement);
        await key("Escape");
        await sleep(240);
        assert.equal(
          await read(() => !!document.querySelector("dialog[open]")),
          false,
        );
      },
    );
  await t.test(
    "Marketing · 13 mục bằng bàn phím và nhãn lịch sau khi đổi tháng",
    async () => {
      await open("index");
      assert.equal(
        await read(
          () =>
            [...document.querySelectorAll(".sb .ni")].filter(
              (b) => b.tabIndex === 0,
            ).length,
        ),
        13,
      );
      await read(() => document.querySelector("#nav-db").focus());
      await key("Tab");
      assert.equal(await read(() => document.activeElement.id), "nav-new");
      await key("Enter");
      await until(() =>
        document.querySelector("#nav-new").classList.contains("active"),
      );
      await click("#nav-db");
      const month = await read(
        () => document.querySelector(".cm")?.textContent,
      );
      await click('.cn[aria-label="Tháng trước"]');
      await until(
        (old) => document.querySelector(".cm")?.textContent !== old,
        month,
      );
      await click('.cn[aria-label="Tháng sau"]');
      assert.equal(
        await read(() => document.querySelector(".cm")?.textContent),
        month,
      );
    },
  );
  await t.test(
    "Marketing · tìm không dấu, bỏ mục ẩn, không mở khi đang có hộp thoại",
    async () => {
      await open("index");
      await click("button.vn-find");
      await until(() => !!document.querySelector("dialog[open] input:focus"));
      await send("Input.insertText", { text: "danh sach bai viet" });
      await until(() =>
        document
          .querySelector("dialog[open]")
          ?.innerText.includes("Danh sách bài viết"),
      );
      await key("Enter");
      await until(() =>
        document.querySelector("#nav-post").classList.contains("active"),
      );
      await read(() => {
        document.querySelector("#nav-new").hidden = true;
        document.querySelector("#nav-new").style.display = "none";
      });
      await key("k", true);
      await until(() => !!document.querySelector("dialog[open]"));
      assert.equal(
        await read(() =>
          document
            .querySelector("dialog[open]")
            .innerText.includes("Studio nội dung"),
        ),
        false,
      );
      await send("Input.insertText", { text: "zzz---zzz" });
      await until(() =>
        document
          .querySelector("dialog[open]")
          .innerText.includes("Không tìm thấy"),
      );
      await key("Escape");
    },
  );
  await t.test(
    "Marketing · từ điển, tra cứu và trả tiêu điểm cho nút mở",
    async () => {
      await open("index");
      await click('[title="Từ điển thuật ngữ"]');
      await until(() => !!document.querySelector("dialog[open] input:focus"));
      await key("k", true);
      await send("Input.insertText", { text: "CTR" });
      await until(() =>
        /tỷ lệ nhấp/i.test(document.querySelector("dialog[open]")?.innerText),
      );
      await key("Escape");
      await until(() => document.activeElement.title === "Từ điển thuật ngữ");
    },
  );
  await t.test(
    "Marketing · từng dòng trong menu điện thoại đủ chỗ cho nhãn và thao tác",
    async () => {
      await width(390);
      await open("index");
      await click(".vn-more");
      const widths = await read(() =>
        [...document.querySelectorAll(".vn-panel > button")].map(
          (b) => b.offsetWidth,
        ),
      );
      assert.equal(widths.length, 3);
      assert.ok(
        widths.every((w) => w >= 180),
        widths.join(", "),
      );
      await click(".vn-panel .vn-find");
      await until(() => !!document.querySelector("dialog[open] input:focus"));
      await key("Escape");
      await until(() => document.activeElement.classList.contains("vn-more"));
      const theme = await read(() => document.documentElement.dataset.theme);
      await click(".vn-more");
      await click(".vn-panel #themeBtn");
      await until(
        (old) => document.documentElement.dataset.theme !== old,
        theme,
      );
      await click(".vn-more");
      await click(".vn-panel #themeBtn");
      await until(
        (old) => document.documentElement.dataset.theme === old,
        theme,
      );
    },
  );
  await t.test(
    "Nút menu và các tháng có vùng chạm 40 px ở màn 390 px",
    async () => {
      await width(390);
      for (const name of ["business", "hr"]) {
        await open(name);
        const sizes = await read(() =>
          [...document.querySelectorAll("button.vn-nav,.ws-columns button")]
            .filter((e) => e.offsetWidth)
            .map((e) => Math.min(e.offsetWidth, e.offsetHeight)),
        );
        assert.ok(sizes.length >= (name === "business" ? 13 : 1));
        assert.ok(
          sizes.every((n) => n >= 40),
          name + " " + sizes,
        );
        if (name === "business") {
          await until(() => {
            const current = document
              .querySelector(".ws-columns [data-current]")
              ?.getBoundingClientRect();
            const box = document
              .querySelector(".ws-axis-scroll")
              ?.getBoundingClientRect();
            return (
              current &&
              box &&
              current.left >= box.left - 1 &&
              current.right <= box.right + 1
            );
          });
        }
        await click("button.vn-nav");
        await key("Escape");
      }
    },
  );
  await t.test("Tất cả · trang hiện tại và nút mở bảng chọn", async () => {
    await width(1280);
    await open("business", "#crm-all");
    await until(() => document.querySelectorAll(".vx-tag").length === 34);
    assert.match(
      await read(
        () =>
          document.querySelector('.vx-tag [aria-current="page"]')?.innerText ||
          "",
      ),
      /Chi tiết/,
    );
    await click('.vx-tag a[href$="tag=crm-all"]');
    await until(
      () => document.querySelector(".detail code")?.innerText === "crm-all",
    );
    await click('[aria-label="Đóng chi tiết thẻ"]');
    await until(() => !document.querySelector(".detail code"));
    await click('.vx-tag a[href*="tag=action-create"]');
    await until(() => location.hash.includes("op=action-create"));
    await key("Escape");
  });
  await t.test("Kinh doanh · bấm đủ 34 thẻ và kiểm tra đích đến", async () => {
    const routes = {
      "crm-all": "all?tag=crm-all",
      "action-create": "all?op=action-create",
      "action-import": "all?op=action-import",
      "action-from-customer": "all?op=action-from-customer",
      "action-from-deal": "deals",
      "action-convert-lead": "customers",
      "action-filter": "products",
      "action-search": "customers",
      "action-ai-ad-image": "products",
      "action-ai-report": "ai-center",
      "report-pipeline-pool": "deals",
      "report-ecommerce": "all?tag=report-ecommerce",
    };
    const all = async () => {
      await open("business", "#crm-all");
      await until(
        () =>
          location.hash === "#crm-all" &&
          document.querySelectorAll(".vx-tag > a").length === 34 &&
          !document.querySelector("dialog[open]"),
      );
    };
    await all();
    const tags = await read(() =>
      [...document.querySelectorAll(".vx-tag > a")].map(
        (a) => a.hash.split("?tag=")[1],
      ),
    );
    assert.equal(new Set(tags).size, 34);
    for (const slug of tags) {
      const id =
        routes[slug] ??
        (slug.startsWith("activity-")
          ? "activities"
          : slug.startsWith("product-")
            ? "products"
            : slug.startsWith("report-")
              ? "reports"
              : slug.slice(4));
      await click('.vx-tag > a[href$="tag=' + slug + '"]');
      await until(
        (dest) =>
          location.hash === dest ||
          location.hash.startsWith(dest + "?") ||
          location.hash.startsWith(dest + "&"),
        "#crm-" + id,
      );
      if (id.includes("?tag="))
        await until(
          (tag) => document.querySelector(".detail code")?.innerText === tag,
          slug,
        );
      await all();
    }
  });
  assert.deepEqual(errors, []);
});
