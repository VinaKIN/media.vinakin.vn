// Run from the repository root with the optional external browser test runner.
import { createRequire } from "node:module";
import assert from "node:assert/strict";
import path from "node:path";
import { mkdtemp, unlink, rmdir } from "node:fs/promises";
import { tmpdir } from "node:os";
import { pathToFileURL } from "node:url";
const { chromium } = createRequire(import.meta.url)("playwright");
const scratch = await mkdtemp(path.join(tmpdir(), "vk-flow-review-"));
const sample = path.join(scratch, "sample.xlsx");
const mode = "file";
(async () => {
  let b = await chromium.launch({
      channel: "chrome",
      headless: true,
      args: ["--disable-background-networking"],
    }),
    p = await b.newPage({ viewport: { width: 1366, height: 920 } });
  let errors = [],
    u = pathToFileURL(path.resolve("workflow.html")).href;
  p.setDefaultTimeout(35000);
  p.on("pageerror", (e) => {
    console.log("error", e.message.slice(0, 160));
    errors.push(e.message);
  });
  p.on("console", (m) => {
    if (m.type() === "error") console.log("Console:", m.text().slice(0, 150));
  });
  p.on("requestfailed", (req) => {
    console.log(
      "Failed resource",
      req.url().split("/").slice(-4).join("/").slice(0, 120),
      req.failure()?.errorText,
    );
    errors.push(req.url().slice(-85));
  });
  p.on("request", (req) => {
    if (!req.url().startsWith("blob:null/") && !req.url().startsWith("file:"))
      errors.push(req.url().slice(0, 100));
  });
  const c = async (s) =>
      p
        .locator('[data-c="' + s + '"]:visible')
        .last()
        .click(),
    check = async (str, txt) =>
      assert.ok(
        (await p.locator(str).last().innerText()).includes(txt),
        str + " " + txt,
      ),
    go = async (k) => {
      if (p.viewportSize().width < 981) await c("menu");
      await c("go:" + k);
    },
    sizes = async (label) => {
      let a = await p.evaluate(() => [
        document.documentElement.scrollWidth - innerWidth,
        ...Array.from(
          document
            .querySelector(".wa-surface")
            ?.shadowRoot.querySelectorAll(
              ".aw .board,.aw .canvas,.aw .config",
            ) || [],
        ).map((el) => el.scrollWidth - el.clientWidth),
      ]);
      if (a.some((x) => x > 2)) throw Error("width " + label + a);
    };
  try {
    await p.route(/^https?:/, (route) => route.abort());
    await p.goto(u, { timeout: 40000 });
    await p.waitForSelector(".aw .hero");
    await p.locator(".vh-ball").click();
    await p.locator('.vh-window button[aria-label="Thu nhỏ chat"]').click();
    await p.locator(".vk-switch").click();
    await p.locator('#vk-picker a[data-app="business"]').first().click();
    await p.waitForURL(/\/business\.html(?:[?#].*)?$/);
    await p.locator(".vk-switch").click();
    await p.locator('#vk-picker a[data-app="workflow"]').first().click();
    await p.waitForSelector(".aw .hero");
    await c("go:history:pending");
    await check(".aw main", "DH-052");
    await p.keyboard.press("Control+k");
    await p.waitForSelector("#searchQ");
    assert(await p.evaluate(() => document.activeElement.id === "searchQ"));
    await p.fill("#searchQ", "DH-052");
    await p.keyboard.press("Escape");
    await p
      .locator(".aw tr")
      .filter({ hasText: "DH-052" })
      .getByText("Xử lý", { exact: true })
      .click();
    await check("#pop", "Mở phiếu");
    await p.getByText("Thử lại bước lỗi", { exact: true }).click();
    await p.locator("#pop [data-c^='orderOK']").click();
    await p.waitForSelector("#pop", { state: "hidden" });
    assert.equal(
      await p.locator(".aw tr").filter({ hasText: "DH-052" }).count(),
      0,
    );
    await go("flows");
    await c("flow:0");
    await c("edit:0");
    await p.locator('[data-index="1"]').dragTo(p.locator('[data-index="0"]'));
    await check('[data-index="0"]', "Nhắn Chat");
    await c("shift:1");
    await c("node:-2");
    await c("checkForm");
    await c("plusCheck");
    await c("applyChecks");
    await c("node:1");
    await c("st:1");
    await c("insert:0");
    await c("test");
    await check("#config", "thành công");
    await p.selectOption("#scenario", "1");
    await c("test");
    await check("#config", "Dừng đúng");
    await p.selectOption("#scenario", "2");
    await c("test");
    await check("#config", "Chưa có người nhận");
    await p.selectOption("#scenario", "0");
    await c("test");
    await c("publish");
    await c("publishOK");
    await check("#pop", "V4");
    await c("emit:0");
    await p.selectOption("#mode", "1");
    await c("emitOK:0");
    await check("#pop", "Đang chờ");
    await p.locator('#pop [data-c^="finish:"]').click();
    await check("#pop", "Thành công");
    await c("close");
    await go("flows");
    await c("flow:0");
    await c("emit:0");
    await p.selectOption("#mode", "1");
    await c("emitOK:0");
    await p.locator('#pop [data-c^="stop:"]').click();
    await p.locator('#pop [data-c^="stopOK:"]').click();
    await check("#pop", "Đã dừng");
    await c("close");
    await go("flows");
    await c("flow:0");
    await c("restore:0:3");
    await c("restoreOK:0:3");
    await check("main", "V4 vẫn");
    await go("library");
    await c("sample:7");
    await c("use:7");
    await c("test");
    await check("#config", "HTTP mô phỏng");
    await c("publish");
    await c("publishOK");
    await p.locator('#pop [data-c^="emit:"]').click();
    await p.locator('#pop [data-c^="emitOK:"]').click();
    await check("#pop", "HTTP mô phỏng");
    await c("close");
    await go("history");
    await c("summary:1");
    await check("main", "Sổ đặt hàng");
    await go("flows");
    await c("cols");
    await p.locator("[data-column='4']").check();
    await c("colsOK");
    await p.reload();
    await p.waitForSelector(".aw .rail");
    await check(".rail .table", "Thư mục");
    await c("import");
    let down = p.waitForEvent("download");
    await c("exampleFile");
    const file = await down;
    await file.saveAs(sample);
    await p.setInputFiles("#batch", sample);
    await check("#reviewTotal", "Sẽ nhập 1/1");
    await c("importOK");
    await check(".aw .rail", "Báo nghỉ cho phụ trách");
    const imported = () =>
      p.evaluate(() =>
        JSON.parse(localStorage.getItem("vk.workflow.studio.preview.2")).flows
          .filter((item) => item.draft?.name === "Báo nghỉ cho phụ trách")
          .map(({ id, on, live, draft }) => ({ id, on, live, draft })),
      );
    const original = await imported();
    assert.equal(original.length, 1);
    await c("import");
    await p.setInputFiles("#batch", sample);
    await check("#reviewTotal", "Sẽ nhập 0/1");
    assert(await p.isDisabled('[data-c="importOK"]'));
    await c("close");
    assert.deepEqual(await imported(), original);
    await c("import");
    await p.setInputFiles("#batch", sample);
    await p.locator("[data-duplicate]").check();
    await check("#reviewTotal", "Sẽ nhập 1/1");
    await c("importOK");
    const copies = await imported();
    assert.equal(copies.length, 2);
    assert.deepEqual(copies[1], original[0]);
    assert.notEqual(copies[0].id, original[0].id);
    assert.equal(copies[0].on, false);
    assert.equal(copies[0].live, null);
    await c("folderNew");
    await p.fill("#fn", "Tổ Điều phối");
    await c("folderSave:0");
    await c("folderEdit");
    await c("removeFolder");
    await c("removeFolderOK");
    await go("map");
    await c("mapmove:0:1");
    await c("pickMap");
    await c("mapSave");
    await go("settings");
    await c("remove:0");
    await check("#pop", "cuối cùng");
    await c("close");
    await c("addUser");
    await p.locator("[name=member]").first().click();
    await c("nextUser");
    await c("saveUser:-1");
    await c("adminTab:1");
    await p.selectOption("#extra", { index: 2 });
    await p.selectOption("#fixes", "3");
    await check("#points", "7 điểm");
    await c("policy");
    await go("connect");
    await c("integration");
    await p.fill("#intname", "Ứng dụng thử");
    await p.fill("#intcode", "CRM");
    await c("saveInt");
    await check("#warn", "mã");
    await p.fill("#intcode", "APP_TEST");
    await p.fill("#intEvent", "Tiếp nhận");
    await p.fill("#intAction", "Chuyển xử lý");
    await p.setInputFiles("#intLogo", "assets/logo/vinakin-logo.svg");
    await p.waitForSelector("#logoInfo img");
    await c("saveInt");
    await check("main", "Chờ duyệt");
    await p.goto(u + "?role=director&studio=connect");
    await c("int:0");
    await c("approve:0");
    await c("decide:0:approve");
    await check("main", "Đã duyệt");
    await go("flows");
    assert.equal(await p.locator("[data-c=new]").count(), 0);
    console.log("Flows passed", mode);
    // The site shell attaches the logo after navigation. Finish loading it
    // before a second navigation can cancel the pending file request.
    const waitForShell = async () => {
      await p.waitForLoadState("networkidle");
      await p.locator('img[src*="vinakin-logo.svg"]').evaluateAll((logos) =>
        Promise.all(logos.map((logo) => logo.decode())),
      );
    };
    await p.goto(u);
    await waitForShell();
    await go("orders");
    await p.waitForSelector(".wf-title");
    await waitForShell();
    await p
      .getByText("Tự động hóa", { exact: true })
      .filter({ visible: true })
      .first()
      .click();
    await p.waitForSelector(".aw .hero");
    await waitForShell();
    await p.goto(u + "?tab=automation&classic=1");
    await p.waitForSelector(".wf-title");
    await waitForShell();
    await p.goto(u + "?tab=goals");
    await p.waitForSelector(".wf-title");
    await waitForShell();
    await p.goto(u);
    await waitForShell();
    for (let width of [1140, 1280, 768, 390, 1440]) {
      await p.setViewportSize({ width, height: width === 390 ? 844 : 880 });
      await p.reload();
      for (let k of [
        "home",
        "flows",
        "history",
        "library",
        "map",
        "settings",
        "connect",
      ]) {
        await go(k);
        await sizes(width + " " + k);
      }
      await go("home");
      await c("new");
      assert.equal(await p.getByText("V3 vẫn đang chạy").count(), 0);
      await sizes(width + " Editor");
      await p.fill("#flowName", "Thử mới");
      await c("test");
      await check("#config", "thành công");
      await p.fill("#flowName", "Thử mới 2");
      assert.equal(await p.isDisabled("#publish"), true);
      await c("test");
      await c("publish");
      await c("publishOK");
      await check("#pop", "Thử mới");
      await c("close");
      console.log(width, "passed");
    }
    assert.deepEqual(errors, []);
    console.log("OK");
  } catch (err) {
    console.log(err.message.slice(0, 550), err.stack.slice(-230));
    process.exitCode = 1;
  } finally {
    await b.close();
    await unlink(sample).catch((e) => {
      if (e.code !== "ENOENT") throw e;
    });
    await rmdir(scratch);
  }
})();
