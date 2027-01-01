import test from "node:test";
import assert from "node:assert/strict";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { LauncherMenu } from "../components/crm/Launcher";
import { readPins } from "../components/crm/launcher-behavior";
import {
  actorFor,
  sections,
  goalHref,
} from "../modules/coordination/logic/workspace";

test("Q148 · liên kết Workflow cũ mở Goal riêng, giữ kỳ, bộ lọc, trang và hồ sơ", () => {
  const original = new URLSearchParams(
    "page=tree&actor=2&view=G1&period=2026&owner=4&term=Đội+1",
  );
  for (const portable of [true, false])
    for (const old of ["studio=goals", "tab=goals"]) {
      const dest = goalHref(portable, "?" + old + "&" + original);
      assert.equal(dest, (portable ? "goal.html?" : "/goal?") + original);
    }
  assert.equal(goalHref(true, "?studio=goals"), "goal.html");
  assert.equal(goalHref(false, sections(0).goals), "/goal?actor=0");
});
test("Workflow · không ghép nhân viên khác sổ hoặc cấp quyền tự động hóa", () => {
  assert.equal(actorFor("director"), 2);
  assert.equal(actorFor("manager"), 0);
  assert.equal(actorFor("accounting"), 6);
  assert.equal(sections(actorFor("accounting")).studio, "");
  assert.equal(sections(actorFor("NV000007")).goals, "");
  assert.equal(sections(1).work, "");
  assert.equal(sections(1).linked, "?actor=1");
  assert.equal(sections(1).goals, "?studio=goals&actor=1");
});

test("Q148 · Goal và Workflow có ô riêng, đúng trang đang mở, giữ lịch và dự án", () => {
  for (const portable of [true, false])
    for (const suite of ["goal", "workflow", "people"] as const) {
      const html = renderToStaticMarkup(
        createElement(LauncherMenu, { portable, suite }),
      );
      assert.equal(html.match(/data-app="workflow"/g)?.length, 1);
      assert.equal(html.match(/data-app="goal"/g)?.length, 1);
      assert.ok(html.includes("Mục tiêu") && html.includes("KPI"));
      for (const id of ["goal", "workflow"]) {
        const href = portable ? id + ".html" : "/" + id;
        assert.equal(html.includes('href="' + href + '"'), id !== suite);
        assert.equal(
          new RegExp('<button[^>]*aria-current="true"[^>]*data-app="' + id + '"').test(html),
          id === suite,
        );
      }
      const base = portable ? "workflow.html" : "/workflow";
      for (const tab of ["desk", "projects"])
        assert.ok(html.includes(base + "?tab=" + tab));
    }
});
test("Workflow · chuyển ghim Goal cũ đúng vị trí và tôn trọng danh sách được phép", () => {
  const apps = ["people", "workflow", "payroll"];
  assert.deepEqual(readPins('["goal","workflow","goal"]', [...apps, "goal"]), ["goal","workflow"]);
  assert.deepEqual(readPins('["goal","payroll","workflow","people"]', apps), [
    "workflow",
    "payroll",
    "people",
  ]);
  assert.deepEqual(readPins('["goal"]', apps), ["workflow"]);
  assert.deepEqual(readPins('["goal","payroll"]', ["people", "payroll"]), [
    "payroll",
  ]);
  assert.deepEqual(readPins("[]", apps), []);
});
