import test from "node:test";
import assert from "node:assert/strict";
import {
  blank,
  calculate,
  layout,
  methods,
  project,
  range,
  reduce,
  score,
  validate,
  weighted,
  year,
  type Goal,
} from "../modules/goals/logic/model";
import { seed } from "../modules/goals/logic/seed";
import { local } from "../modules/goals/server/store";

const sample = (id: string): Goal => ({
  ...blank("MBO", "ct"),
  ...range("Năm", year()),
  name: id,
  code: id,
  id,
  min: 100,
  actual: 50,
});
test("Mục tiêu · phép đo tối thiểu, tối đa, khoảng và mẫu số 0", () => {
  const g = sample("a");
  assert.equal(score(g, 130), 130);
  assert.equal(score({ ...g, min: 0 }, 100), null);
  assert.equal(score(g, null), null);
  assert.equal(score({ ...g, measure: "Tối đa", max: 5 }, 5), 100);
  assert.equal(score({ ...g, measure: "Tối đa", max: 5 }, 6), 0);
  for (const n of [99, 100, 125, 150, 151])
    assert.equal(
      score({ ...g, measure: "Trong khoảng", max: 150 }, n),
      n >= 100 && n <= 150 ? 100 : 0,
    );
  assert.equal(
    weighted([
      { progress: 40, weight: null },
      { progress: 80, weight: null },
    ]),
    60,
  );
  assert.equal(
    weighted([
      { progress: 40, weight: 25 },
      { progress: 80, weight: 75 },
    ]),
    70,
  );
});
test("Mục tiêu · tính lại từ con, tổng và trung bình liên kết", () => {
  const g = sample("p"),
    a = { ...sample("a"), parent: g.id, actual: 80, weight: 70 },
    b = { ...sample("b"), parent: g.id, actual: 20, weight: 30 };
  const result = () => calculate([g, a, b]).get(g.id)!;
  for (const i of [1, 2, 3, 4]) {
    g.method = methods[i];
    g.links = i > 2 ? ["a", "b"] : [];
    assert.equal(result().value, i % 2 ? 100 : 50);
  }
  g.measure = "Không đo";
  g.links = [];
  g.method = methods[0];
  assert.equal(result().progress, 62);
  b.actual = 100;
  assert.equal(result().progress, 86);
  assert.equal(calculate(seed().goals).get("o1")?.progress, 70);
});
test("Mục tiêu · chặn vòng lặp nhiều cấp và vòng do công thức liên kết", () => {
  const a = sample("a"),
    b = { ...sample("b"), parent: "a" },
    c = { ...sample("c"), parent: "b" };
  a.parent = c.id;
  assert.throws(() => calculate([a, b, c]), /vòng lặp/);
  a.parent = "";
  c.method = methods[3];
  c.links = ["a"];
  assert.throws(
    () => reduce(seed(), { op: "save", goals: [a, b, c] }, "NV01"),
    /vòng lặp/,
  );
});
test("Mục tiêu · tuần trong tháng, quý, năm và ngày tùy chọn", () => {
  assert.equal(range("Tuần", 2024, 1, 5).start, "2024-02-29");
  assert.equal(range("Tuần", 2024, 1, 5).end, "2024-02-29");
  assert.throws(() => range("Tuần", 2025, 1, 5));
  assert.equal(range("Tuần", 2026, 11, 4).end, "2026-12-28");
  assert.equal(range("Tuần", 2026, 11, 5).end, "2026-12-31");
  assert.equal(range("Tháng", 2025, 1).end, "2025-02-28");
  assert.deepEqual(range("Quý", 2026, 4), {
    period: "Quý",
    start: "2026-04-01",
    end: "2026-06-30",
  });
  assert.equal(range("Năm", 2027).start, "2027-01-01");
  const g: Goal = {
    ...sample("a"),
    period: "Tùy chọn",
    start: "2024-02-29",
    end: "2024-03-01",
  };
  assert.deepEqual(validate(g, [g], []), {});
  assert.ok(validate({ ...g, end: "2024-02-27" }, [g], []).period);
  assert.ok(validate({ ...g, start: "2025-02-29" }, [g], []).period);
});
test("Mục tiêu · thêm sửa xóa bốn loại, không ghi đè kết quả và chặn dữ liệu sai", () => {
  const s = seed();
  assert.ok(s.goals.filter((g) => !g.metric).length >= 12);
  for (const type of ["MBO", "KPI", "OKR", "BSC"] as const) {
    const g = {
      ...sample("test"),
      ...blank(type, "ct"),
      ...range("Năm", 2026),
      code: "MT-TEST",
      name: "Kiểm tra",
      min: 1,
      actual: 65,
    };
    const insert = reduce(s, { op: "save", goals: [g] }, "NV02");
    assert.equal(insert.goals.at(-1)?.actual, null);
    assert.equal(insert.goals.at(-1)?.creator, "NV02");
    const update = reduce(
      insert,
      { op: "save", goals: [{ ...g, name: "Đã sửa" }] },
      "NV01",
    );
    assert.equal(update.goals.at(-1)?.name, "Đã sửa");
    assert.equal(
      reduce(update, { op: "remove", ids: [g.id] }, "NV01").goals.length,
      s.goals.length,
    );
  }
  for (const v of [
    { code: "bsc-01" },
    { weight: 101 },
    { owner: "no" },
    { min: null },
    { name: "  " },
    { start: "2026-02-32" },
  ])
    assert.throws(() =>
      reduce(s, { op: "save", goals: [{ ...sample("a"), ...v }] }, "NV01"),
    );
  assert.throws(
    () => reduce(s, { op: "remove", ids: ["m1"] }, "NV01"),
    /mục tiêu con/,
  );
  assert.throws(() => reduce(s, { op: "units", items: [] }, "NV01"));
});
test("Mục tiêu · tùy chỉnh từng người, khóa quản trị, bảo vệ cột tên và giới hạn bản thử", () => {
  const state = seed(),
    cols = layout().reverse(),
    card = layout(true).reverse();
  const s = reduce(
    state,
    { op: "display", card: false, layout: cols, lock: false },
    "NV02",
  );
  assert.deepEqual(project(s, "NV02").pref.cols, cols);
  assert.deepEqual(project(s, "NV01").pref.cols, layout());
  const locked = reduce(
    s,
    { op: "display", card: true, layout: card, lock: true },
    "NV01",
  );
  assert.throws(() =>
    reduce(
      locked,
      { op: "display", card: true, layout: card, lock: false },
      "NV02",
    ),
  );
  assert.throws(() =>
    reduce(
      s,
      {
        op: "display",
        card: false,
        layout: cols.map((x) => ({ ...x, on: false })),
        lock: false,
      },
      "NV01",
    ),
  );
  assert.equal(
    local(
      new Request("https://example.test", {
        headers: { host: "example.test" },
      }),
    ),
    false,
  );
});
