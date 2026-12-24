import test from "node:test";
import assert from "node:assert/strict";
import { demoNow } from "../lib/group/demo";
import { seed } from "../lib/crm/sales-seed";
import { list, type Row } from "../lib/crm/sales-model";
import {
  calendarDays,
  calendarStep,
  clashes,
  isDay,
  monday,
} from "../lib/crm/calendar";

test("weeks run Monday to Sunday and months fill whole weeks", () => {
  assert.equal(monday("2026-12-18"), "2026-12-14");
  assert.equal(monday("2026-12-20"), "2026-12-14");
  assert.deepEqual(calendarDays("2026-12-18", "day"), ["2026-12-18"]);
  const week = calendarDays("2026-12-18", "week");
  assert.deepEqual(
    [week[0], week.at(-1), week.length],
    ["2026-12-14", "2026-12-20", 7],
  );
  for (let i = 0; i < 24; i++) {
    const day = calendarStep("2026-01-15", "month", i),
      grid = calendarDays(day, "month");
    assert.equal(grid.length % 7, 0);
    assert.ok(grid.includes(day) && new Set(grid).size === grid.length);
    assert.equal(
      grid.filter((d) => d.slice(0, 7) === day.slice(0, 7)).length,
      new Date(
        Date.UTC(Number(day.slice(0, 4)), Number(day.slice(5, 7)), 0),
      ).getUTCDate(),
    );
  }
});
test("steps keep to the month even from its last day", () => {
  assert.equal(calendarStep("2026-01-31", "month", 1), "2026-02-01");
  assert.equal(calendarStep("2026-01-31", "month", -1), "2025-12-01");
  assert.equal(calendarStep("2026-12-31", "day", 1), "2027-01-01");
  assert.ok(isDay("2026-12-18"));
  assert.ok(!isDay("2026-02-30") && !isDay("abc") && !isDay(undefined));
});
test("overlap looks at open appointments of the same person only", () => {
  const base = list(seed(demoNow), "activity")[0];
  const row = (x: Partial<Row>): Row => ({
    ...base,
    id: "A",
    group: "Lịch hẹn",
    status: "Cần làm",
    rep: "Hoàng Anh",
    date: "2026-12-18",
    time: "09:30",
    end: undefined,
    allDay: undefined,
    ...x,
  });
  const want = {
    id: "B",
    rep: "Hoàng Anh",
    date: "2026-12-18",
    start: "10:00",
    end: "11:00",
    allDay: false,
  };
  assert.equal(clashes([row({})], want).length, 1);
  assert.equal(clashes([row({ end: "10:00" })], want).length, 0);
  assert.equal(clashes([row({ allDay: true })], want).length, 1);
  assert.equal(clashes([row({ status: "Hoàn thành" })], want).length, 0);
  assert.equal(clashes([row({ rep: "Đức Huy" })], want).length, 0);
  assert.equal(clashes([row({ id: "B" })], want).length, 0);
});
