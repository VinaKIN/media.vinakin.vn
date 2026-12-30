import test from "node:test";
import assert from "node:assert/strict";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { LauncherMenu } from "../components/crm/Launcher";
import { readPins } from "../components/crm/launcher-behavior";
import {
  actorFor,
  sections,
  oldGoalQuery,
} from "../modules/coordination/logic/workspace";

test("Workflow · liên kết cũ giữ kỳ, bộ lọc, trang và hồ sơ", () => {
  const original = new URLSearchParams(
    "page=tree&actor=2&view=G1&period=2026&owner=4&term=Đội+1",
  );
  const q = new URLSearchParams(oldGoalQuery("?" + original));
  assert.equal(q.get("studio"), "goals");
  for (const [k, v] of original) assert.equal(q.get(k), v);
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

test("Workflow · một ô chung cả khi đang mở mục tiêu, giữ lịch và dự án", () => {
  for (const portable of [true, false])
    for (const suite of ["goal", "workflow", "people"] as const) {
      const html = renderToStaticMarkup(
        createElement(LauncherMenu, { portable, suite }),
      );
      assert.equal(html.match(/data-app="workflow"/g)?.length, 1);
      assert.equal(html.includes('data-app="goal"'), false);
      assert.equal(
        html.includes('href="goal.html"') || html.includes('href="/goal"'),
        false,
      );
      assert.ok(html.includes("mục tiêu") && html.includes("KPI"));
      const base = portable ? "workflow.html" : "/workflow";
      for (const tab of ["desk", "projects"])
        assert.ok(html.includes(base + "?tab=" + tab));
      if (suite !== "people")
        assert.match(
          html,
          /<button[^>]*aria-current="true"[^>]*data-app="workflow"/,
        );
    }
});
test("Workflow · chuyển ghim Goal cũ đúng vị trí và tôn trọng danh sách được phép", () => {
  const apps = ["people", "workflow", "payroll"];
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
