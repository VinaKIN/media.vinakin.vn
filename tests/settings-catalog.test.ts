import assert from "node:assert/strict";
import test from "node:test";
import {
  initialRegistry,
  blank,
  submit,
  active,
} from "../modules/settings/logic/registry";
import {
  columnsFor,
  headings,
  mapping,
  previewSheet,
  validateMap,
  tree,
  relations,
  emptySpec,
  saveSpec,
  alertStock,
  type Managed,
} from "../modules/settings/logic/directory";
import type { Row } from "../lib/crm/sales-model";
import { ledger, initialBook } from "../modules/settings/logic/control";
const at = "2026-12-28T03:00:00.000Z",
  reg = initialRegistry(),
  director = "director";
test("Q04 · Vị trí và cơ cấu theo mã, không cho ngừng cha đang dùng", () => {
  const x = submit(
    reg,
    "admin",
    blank("unit", "DV1", "Đội A", { level: "Đội", parent: "VP" }),
    false,
    at,
  );
  const y = submit(
    x,
    "admin",
    blank("unit", "DV2", "Đội B", { level: "Đội", parent: "DV1" }),
    false,
    at,
  );
  assert.equal(tree(y.rows, "unit").find((r) => r.item.id === "DV2")?.depth, 2);
  assert.throws(
    () =>
      submit(
        y,
        "admin",
        blank("unit", "DV1", "Đội A", {
          level: "Đội",
          parent: "VP",
          usage: "Ngừng dùng",
        }),
        true,
        at,
      ),
    /liên kết/,
  );
  assert.throws(
    () =>
      submit(
        y,
        "admin",
        blank("unit", "DV1", "Đội A", { level: "Đội", parent: "DV2" }),
        true,
        at,
      ),
    /vòng/,
  );
});
test("F20 · Chống trùng nhà cung cấp, bảo vệ các phiếu mua", () => {
  const a = {
    ...blank("supplier", "NC1", "Vật tư A", { tax: "0000000000-001" }),
    links: ["PM-01"],
  };
  const x = submit(reg, director, a, false, at);
  assert.throws(
    () =>
      submit(
        x,
        director,
        blank("supplier", "NC2", "Vật tư B", { tax: "0000000000001" }),
        false,
        at,
      ),
    /đã tồn tại/,
  );
  assert.throws(
    () =>
      submit(
        x,
        director,
        { ...a, id: "NC2", name: "Khác", data: {} },
        false,
        at,
      ),
    /Phiếu mua/,
  );
  assert.throws(
    () => submit(x, director, { ...a, removed: true }, true, at),
    /liên kết/,
  );
});
test("F20 · Mẫu Excel đủ bảy danh mục, không ghép đè hay ghi vào cột quyền", async () => {
  for (const k of [
    "unit",
    "position",
    "customerGroup",
    "materialGroup",
    "supplierGroup",
    "supplier",
    "warehouse",
  ] as Managed[]) {
    const fields = columnsFor(k);
    assert.deepEqual(
      mapping(
        fields.map((x) => headings[x]),
        k,
      ),
      fields,
    );
    assert.throws(() => validateMap(k, ["id", "name", "roles"]));
    assert.throws(() => validateMap(k, ["id", "name", "name"]));
  }
  await assert.rejects(
    previewSheet(reg, "sale", "supplier", [], [], false, at),
    /quyền/,
  );
  await assert.rejects(
    previewSheet(reg, "admin", "supplier", [], [], false, at),
    /quyền/,
  );
  await assert.rejects(
    previewSheet(
      reg,
      director,
      "supplier",
      Array(5001).fill(["A", "B"]),
      ["id", "name"],
      false,
      at,
    ),
    /5.000/,
  );
});
test("F20 · Chỉ nhập dòng hợp lệ, giữ nguyên dữ liệu trước xác nhận, có lịch sử và chống nhập lại", async () => {
  const rows = [
    ["gc1", "Cửa mẫu"],
    ["GC2", "Dòng A"],
    ["GC2", "Dòng B"],
    ["GC3", "Cửa   Mẫu"],
    ["", "Thiếu mã"],
    ["GC5", "Đại lý mẫu"],
  ];
  const x = await previewSheet(
    reg,
    director,
    "customerGroup",
    rows,
    ["id", "name"],
    false,
    at,
  );
  assert.deepEqual(
    x.rows.map((r) => r.state),
    ["Trùng", "Trùng", "Trùng", "Trùng", "Lỗi", "Thêm"],
  );
  assert.equal(x.valid, 1);
  assert.equal(reg.version, 0);
  const y = await previewSheet(
    x.next,
    director,
    "customerGroup",
    [["GC5", "Đại lý thử"]],
    ["id", "name"],
    true,
    at,
  );
  assert.equal(y.rows[0].state, "Sửa");
  assert.match(y.rows[0].message, /Đại lý mẫu → Đại lý thử/);
  assert.equal(y.next.history?.[0].before?.name, "Đại lý mẫu");
  assert.equal(
    (
      await previewSheet(
        y.next,
        director,
        "customerGroup",
        rows,
        ["id", "name"],
        false,
        at,
      )
    ).valid,
    0,
  );
});
test("Q04 · Bảng kho chỉ nhận cập nhật hai kho cố định theo mã", async () => {
  const x = await previewSheet(
    reg,
    director,
    "warehouse",
    [
      ["KHO-DN", "Đà Nẵng", "Địa chỉ mẫu"],
      ["KHO-HN", "Kho Hà Nội", "Mẫu A"],
    ],
    ["id", "name", "address"],
    true,
    at,
  );
  assert.deepEqual(
    x.rows.map((r) => r.state),
    ["Lỗi", "Sửa"],
  );
  assert.equal(active(x.next.rows, "warehouse").length, 2);
  assert.equal(x.next.rows.find((v) => v.id === "KHO-HN")?.data.site, "Hà Nội");
});
test("Q63 · Ngưỡng riêng từng kho, không tự thay đổi tồn hoặc giá hàng", () => {
  const product = {
    kind: "product",
    id: "NH-01",
    nature: "Hàng hóa",
    minStock: 11,
  } as Row;
  const spec = {
    ...emptySpec(product.id),
    system: "Hệ A",
    thickness: "1.4",
    hn: { min: "10", max: "20" },
  };
  for (const actor of [
    "admin",
    "manager",
    "sale",
    "warehouse",
    "finance",
  ] as const)
    assert.throws(() => saveSpec([], actor, product, spec, at), /Giám đốc/);
  const history = saveSpec([], director, product, spec, at);
  assert.equal(
    ledger.parse({ ...initialBook(), stockSpecs: history }).stockSpecs?.length,
    1,
  );
  assert.deepEqual(
    [9, 10, 20, 21].map((n) => alertStock(n, spec.hn)),
    ["Dưới tối thiểu", "Trong ngưỡng", "Trong ngưỡng", "Trên tối đa"],
  );
  assert.equal(alertStock(12, spec.hcm), "Chưa cấu hình");
  assert.throws(
    () => saveSpec(history, director, product, spec, at),
    /thay đổi/,
  );
  assert.throws(
    () =>
      saveSpec(
        history,
        director,
        product,
        { ...spec, hn: { min: "10", max: "9" } },
        at,
      ),
    /tối đa/,
  );
  assert.equal(product.minStock, 11);
});
test("F20 · Liên kết phiếu theo kho đi và đến, bỏ bản xóa, một mã hàng một lần mỗi chứng từ", () => {
  const refs = relations([
    {
      kind: "movement",
      id: "MOV1",
      sku: "NH",
      warehouse: "Hà Nội",
      to: "TP.HCM",
    },
    {
      kind: "order",
      id: "O",
      customer: "C",
      lines: [{ sku: "NH" }, { sku: "NH" }],
    },
    { kind: "order", id: "O2", deleted: {}, customer: "C" },
  ] as Row[]);
  assert.deepEqual([...refs.get("NH")!], ["MOV1", "O"]);
  assert.equal(refs.get("C")?.size, 1);
  assert.equal(refs.get("Hà Nội")?.size, 1);
  assert.equal(refs.get("TP.HCM")?.size, 1);
});
