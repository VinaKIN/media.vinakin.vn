import assert from "node:assert/strict";
import { createRequire } from "node:module";
import { resolve } from "node:path";
import { pathToFileURL } from "node:url";
import test from "node:test";
const { chromium } = createRequire(import.meta.url)(
  process.env.VK_PLAYWRIGHT || "playwright-core",
);

test(
  "Workflow · giữ liên kết, dữ liệu, vai trò và chuyển khu vực không tải lại",
  { timeout: 120000 },
  async (t) => {
    const browser = await chromium.launch({
      executablePath: process.env.CHROME_BIN,
    });
    t.after(() => browser.close());
    const p = await browser.newPage({
      viewport: { width: 1440, height: 900 },
      reducedMotion: "reduce",
    });
    p.setDefaultTimeout(6500);
    const failures = [];
    p.on("pageerror", (e) => failures.push(e.message));
    const address = (id) =>
      process.env.VK_WORKFLOW_BASE
        ? new URL("/" + id, process.env.VK_WORKFLOW_BASE).href
        : pathToFileURL(resolve(id + ".html")).href;
    const go = async (suffix) => {
      await p.goto(address("workflow") + suffix);
      await p.locator(".gw-sections").waitFor();
    };
    const switchTo = async (id, name) => {
      const nav = p.locator(".gw-sections");
      if (await nav.locator("select").isVisible())
        await nav.locator("select").selectOption(id);
      else await nav.getByText(name, { exact: true }).first().click();
      await p.waitForFunction(
        (v) => document.querySelector(".gw-sections select")?.value === v,
        id,
      );
    };
    await p.goto(address("goal") + "?actor=2&page=tree&period=VINAKIN-Q4");
    await p.waitForURL(
      (u) =>
        u.pathname === new URL(address("workflow")).pathname &&
        u.searchParams.get("studio") === "goals",
    );
    await p.locator(".kg-goals .kg-rail [aria-current]").waitFor();
    assert.equal(new URL(p.url()).searchParams.get("period"), "VINAKIN-Q4");
    assert.equal(new URL(p.url()).searchParams.get("actor"), "2");
    assert.equal(
      await p.locator(".kg-rail [aria-current]").innerText(),
      "Cây mục tiêu",
    );
    await go("");
    await p.locator(".aw .hero").waitFor();
    await p.evaluate(() => {
      window.workflowSession = 1;
    });
    await switchTo("goals", "Mục tiêu & KPI");
    assert.equal(await p.locator(".kg-nav").count(), 13);
    for (const area of ["goals", "linked"]) {
      if (area === "linked") await switchTo(area, "Việc gắn KPI");
      const links = p.locator(".kg-nav");
      const n = area === "linked" ? 15 : 13;
      assert.equal(await links.count(), n);
      for (let i = 0; i < n; i++) {
        await links.nth(i).click();
        await p.waitForFunction(
          (j) =>
            document
              .querySelectorAll(".kg-nav")
              [j]?.getAttribute("aria-current") === "page",
          i,
        );
        assert.equal(
          await p.locator(".kg-title h1").textContent(),
          await links.nth(i).textContent(),
        );
      }
    }
    await switchTo("goals", "Mục tiêu & KPI");
    assert.equal(new URL(p.url()).searchParams.get("page"), "settings");
    await p.goBack();
    await p.locator(".kg-unified:not(.kg-goals)").waitFor();
    await switchTo("work", "Công việc");
    await p.locator(".w3-nav").waitFor();
    await p
      .locator(".ts-side")
      .getByText("Chỉ tiêu nhóm", { exact: true })
      .click();
    await p.waitForFunction(
      () => new URL(location.href).searchParams.get("tab") === "goals",
    );
    await switchTo("studio", "Tự động hóa");
    await p.locator(".aw .hero").waitFor();
    assert.equal(await p.evaluate(() => window.workflowSession), 1);
    await switchTo("goals", "Mục tiêu & KPI");
    await p.locator(".kg-header .vk-switch").click();
    const menu = p.locator("#vk-picker");
    assert.equal(
      await menu.locator(".vk-directory [data-app=workflow]").count(),
      1,
    );
    assert.equal(
      await menu.locator(".vk-directory [data-app=goal]").count(),
      0,
    );
    for (const text of ["Goal", "KPI", "nhiem vu", "quy trinh"]) {
      await menu.getByRole("searchbox").fill(text);
      await menu.locator(".vk-directory [data-app=workflow]:visible").waitFor();
    }
    await menu.getByRole("searchbox").fill("");
    await menu.locator(".vk-today").click();
    await p.locator(".w3-nav").waitFor();
    assert.equal(new URL(p.url()).searchParams.get("tab"), "desk");
    await go("?studio=goals&actor=1&page=settings");
    await p.getByText("Ngoài phạm vi", { exact: true }).waitFor();
    assert.equal(await p.locator(".gw-sections option").count(), 2);
    await switchTo("linked", "Việc gắn KPI");
    assert.equal(new URL(p.url()).searchParams.get("actor"), "1");
    await go("?tab=goals&role=director");
    await p.locator(".kg-goals").waitFor();
    await p.setViewportSize({ width: 390, height: 850 });
    for (const [id, name] of [
      ["work", "Công việc"],
      ["studio", "Tự động hóa"],
      ["goals", "Mục tiêu & KPI"],
      ["linked", "Việc gắn KPI"],
    ]) {
      await switchTo(id, name);
      assert.ok(
        await p.evaluate(
          () => document.documentElement.scrollWidth <= innerWidth,
        ),
      );
      const q = new URL(p.url()).searchParams;
      assert.equal(
        q.get("role") || q.get("actor"),
        id === "work" || id === "studio" ? "director" : "2",
      );
    }
    assert.deepEqual(failures, []);
  },
);
