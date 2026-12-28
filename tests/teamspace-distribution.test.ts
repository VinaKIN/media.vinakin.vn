import assert from "node:assert/strict";
import test from "node:test";
import { byUnit } from "../modules/teamspace/logic/distribution";

test("Biểu đồ bộ phận chỉ đếm các hàng được cung cấp và xếp theo số lượng", () => {
  const rows = [{ org: "CT" }, { org: "VP" }, { org: "CT" }];
  assert.deepEqual(
    byUnit(rows).map(({ id, count }) => [id, count]),
    [
      ["CT", 2],
      ["VP", 1],
      ["KHO", 0],
    ],
  );
  assert.deepEqual(
    byUnit(rows.slice(1, 2)).map((d) => d.count),
    [1, 0, 0],
  );
  assert.deepEqual(
    byUnit([]).map((d) => d.count),
    [0, 0, 0],
  );
});
