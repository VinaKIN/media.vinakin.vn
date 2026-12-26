import assert from "node:assert/strict";
import test from "node:test";
import { createElement, type ReactElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { Context, type Model } from "../modules/hr/ui";
import { sample } from "../modules/hr/logic/sample";
import { dateAt, names, roleOf, visible, workday } from "../modules/hr/logic/calendar";
import { ShiftOverview } from "../modules/hr/ShiftOverview";
import { MyWeek } from "../modules/hr/MyWeek";
import { DayLedger } from "../modules/hr/DayLedger";
import { filterDay } from "../modules/hr/TimesheetSummaryTable";

function scenario(user: string, today = "2026-12-26") {
  const db = sample(today),
    selected = visible(db, user);
  const me = selected.find((p) => p.id === user)!;
  const rows = selected.map((p) => workday(db, p, today, today));
  const model = {
    db,
    me,
    role: roleOf(user),
    today,
    rows,
    selected,
    forms: db.forms.filter((f) => selected.some((p) => p.id === f.employee)),
    filter: { status: "", org: "", shift: "" },
    from: today,
    to: today,
  } as unknown as Model;
  const render = (el: ReactElement) =>
    renderToStaticMarkup(createElement(Context.Provider, { value: model }, el));
  return { model, render };
}

test("Tổng quan dùng mốc đã duyệt, nghỉ cả ca và bộ lọc giống bảng đối chiếu", () => {
  const { model, render } = scenario(names.hr);
  const html = render(createElement(ShiftOverview, { holiday: "Chưa xác nhận" }));
  assert.match(html, /6 trong 11 người đã vào ca/);
  assert.match(html, /55<span>%/);
  assert.match(html, /2 trường hợp đi muộn/);
  assert.match(html, /Kiểm tra lịch lễ/);
  for (const [status, count] of [
    ["Chưa có mốc", 5],
    ["Nghỉ cả ca", 1],
    ["Có mốc vào", 6],
    ["Đi muộn", 2],
  ] as const) {
    const data = model.rows.filter((r) => filterDay(r, status));
    assert.equal(data.length, count);
    model.filter.status = status;
    const ledger = render(createElement(DayLedger, { data, compare: true }));
    assert.match(ledger, new RegExp(status + " · " + count));
    assert.equal(ledger.match(/<button class="cc-record"/g)?.length, Math.min(count, 4));
  }
});

test("Không hiện lại nhân viên ngoài phạm vi và không chọn nhầm dòng khi rỗng", () => {
  const { model, render } = scenario(names.employee);
  assert.equal(model.rows.length, 1);
  const html = render(createElement(ShiftOverview, { holiday: "Thiếu lịch" }));
  assert.doesNotMatch(html, /Kiểm tra lịch lễ/);
  assert.ok(!html.includes(model.db.employees.find((p) => p.id === names.hr)!.name));
  const empty = render(createElement(DayLedger, { data: [], compare: true }));
  assert.match(empty, /Không có ngày công phù hợp/);
  assert.doesNotMatch(empty, /Mở đối chiếu/);
  model.rows = [];
  assert.match(render(createElement(ShiftOverview, { holiday: "" })), /Không có ca cần chấm/);
});

test("Lịch cá nhân qua giao năm chỉ hiện tuần của nhân viên và tôn trọng mục ẩn", () => {
  const { model, render } = scenario(names.employee, dateAt("2026-12-31", 1));
  const html = render(createElement(MyWeek));
  assert.match(html, /28\/12\/2026/);
  assert.match(html, /03\/01\/2027/);
  assert.equal(html.match(/data-work=/g)?.length, 7);
  assert.equal(html.match(/aria-current="date"/g)?.length, 1);
  assert.match(html, /Đơn của tôi/);
  model.db.system = { ...model.db.system!, hidden: ["requests"] };
  assert.doesNotMatch(render(createElement(MyWeek)), /Đơn của tôi/);
});
