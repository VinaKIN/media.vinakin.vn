import assert from "node:assert/strict";
import test from "node:test";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { LauncherMenu } from "../components/crm/Launcher";

for (const portable of [true, false]) {
  test(`Bàn làm việc mở HOME, giữ Hôm nay và Hồ sơ công trình trên ${portable ? "web tĩnh" : "Next"}`, () => {
    const home = portable ? "home.html" : "/home";
    const workflow = portable ? "workflow.html" : "/workflow";
    for (const app of [{ suite: "workflow" as const }, { marketing: true }, { home: true }, { hr: true }]) {
      const menu = renderToStaticMarkup(createElement(LauncherMenu, { ...app, portable, previews: true }));
      const footer = menu.match(/<section class="vk-desk-links"[^>]*>(.*?)<\/section>/s)?.[1] ?? "";
      const links = Array.from(footer.matchAll(/<a [^>]*href="([^"]+)"[^>]*>(.*?)<\/a>/gs),
        ([, href, content]) => [content.replace(/<[^>]*>/g, "").trim(), href]);
      assert.deepEqual(links, [
        ["Bàn làm việc", home],
        ["Hồ sơ công trình", workflow + "?tab=projects"],
      ]);
      assert.ok(menu.includes(`href="${workflow}?tab=desk"`));
      if (!("suite" in app)) assert.ok(menu.includes(`href="${workflow}"`));
    }
  });
}
