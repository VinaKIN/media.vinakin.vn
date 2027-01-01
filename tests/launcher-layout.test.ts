import assert from "node:assert/strict";
import test from "node:test";
import { createElement, type ComponentProps } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { LauncherMenu } from "../components/crm/Launcher";

function menu(props: ComponentProps<typeof LauncherMenu>) {
  return renderToStaticMarkup(createElement(LauncherMenu, props));
}

test("Q148 · HOME ở hàng tìm kiếm, lưới hai nhóm ứng dụng có cả Goal và Workflow", () => {
  for (const portable of [false, true]) {
    const html = menu({ portable, suite: "people" });
    const header = html.slice(html.indexOf('class="vk-find-row"'), html.indexOf('class="vk-favorite"'));
    const grid = html.slice(html.indexOf('class="vk-directory"'), html.indexOf('class="vk-desk-links"'));
    assert.ok(!grid.includes("vh-home-link"), "HOME đang chiếm một ô trong lưới ứng dụng");
    assert.ok(header.includes(`href="${portable ? "home.html" : "/home"}"`));
    assert.equal(html.match(/class="vh-home-link"/g)?.length, 1);
    assert.equal(grid.match(/class="vk-app-group"/g)?.length, 2);
    assert.equal(grid.match(/class="vk-app"/g)?.length, 9);
    assert.equal(grid.match(/data-app="goal"/g)?.length, 1);
    assert.equal(grid.match(/data-app="workflow"/g)?.length, 1);
    assert.ok(grid.includes('aria-current="true"'));
    assert.ok(html.includes("?tab=desk") && html.includes("?tab=projects"));
  }
});

test("Menu chín ô · giữ phạm vi bản thật, không lặp HOME và không thêm lối tắt Workflow vào Chat", () => {
  const restricted = menu({ previews: false });
  assert.doesNotMatch(restricted, /vh-home-link|vk-desk-links|data-app="people"|data-app="goal"/);
  assert.doesNotMatch(menu({ portable: true, home: true }), /vh-home-link/);
  const chat = menu({ portable: true, chat: true });
  assert.match(chat, /href="home.html"/);
  assert.doesNotMatch(chat, /vk-desk-links/);
});
