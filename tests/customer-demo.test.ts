import test from "node:test";
import assert from "node:assert/strict";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import Catalog from "../components/crm/Catalog";
import { customers, tables } from "../lib/crm/presentation";
import {
  customerKey,
  decodeDirectory,
  directoryTable,
  duplicateCodes,
  parseCustomer,
  parseSheet,
  saveEntries,
  searchKey,
  writeDirectory,
  type CustomerInput,
} from "../lib/crm/customer-demo";

function entry(value: Partial<CustomerInput>) {
  const parsed = parseCustomer(value);
  assert.ok(parsed.success);
  return parsed.data;
}
function empty() {
  const data = decodeDirectory(null);
  assert.ok(data);
  return data;
}

test("entry points, Vietnamese form fields and actions exist on both demo builds", () => {
  for (const portable of [true, false]) {
    const home = renderToStaticMarkup(
      createElement(Catalog, {
        slug: "crm-workspace",
        path: "/crm/workspace",
        portable,
      }),
    );
    assert.ok(
      home.includes(
        portable ? "#crm-customers?view=new" : "/crm/customers?view=new",
      ),
    );
    const page = renderToStaticMarkup(
      createElement(Catalog, {
        slug: "crm-customers",
        path: "/crm/customers",
        view: "new",
        portable,
      }),
    );
    for (const label of [
      "Thêm khách hàng",
      "Dán từ Excel",
      "Người liên hệ",
      "Số điện thoại",
      "Email",
      "Nhân viên phụ trách",
      "Lưu khách hàng",
      "Lưu và thêm tiếp",
    ])
      assert.ok(page.includes(label), label);
    assert.ok(page.includes('method="dialog"'));
  }
});

test("validate required name and optional phone and email before saving", () => {
  for (const input of [
    null,
    {},
    { name: "   " },
    { name: "A", phone: "abc" },
    { name: "A", phone: "1" },
    { name: "A", email: "a@" },
  ])
    assert.equal(parseCustomer(input).success, false);
  assert.equal(entry({ name: "  Dự án B  " }).name, "Dự án B");
  assert.equal(searchKey("  ĐiỆn  MÁY ĐÔNG Á "), "dien may dong a");
});

test("add, persist, reload, edit and remove without touching initial rows or reusing the code", () => {
  const store = new Map<string, string>();
  const local = {
    getItem: (key: string) => store.get(key) ?? null,
    setItem: (key: string, value: string) => {
      store.set(key, value);
    },
  };
  const base = tables["crm-customers"],
    contacts = tables["crm-contacts"];
  assert.ok(base && contacts);
  const saved = saveEntries(empty(), [
    entry({
      name: "Hồ sơ thử",
      contact: "Hà Anh",
      phone: "0900 000 001",
      email: "demo@example.test",
    }),
    entry({ name: "Chưa có liên hệ" }),
  ]);
  writeDirectory(local, null, saved);
  const after = decodeDirectory(local.getItem(customerKey));
  assert.deepEqual(after, saved);
  assert.ok(after);
  assert.equal(
    directoryTable(base, after, false).rows.length,
    customers.length + 2,
  );
  const linked = directoryTable(contacts, after, true).rows;
  assert.equal(linked.length, customers.length + 1);
  assert.equal(linked[0].cells[0], "Hà Anh");
  assert.ok(linked[0].search?.includes("0900000001"));
  const code = after.rows[0].code;
  const edited = saveEntries(
    after,
    [entry({ ...after.rows[0], contact: "An Hà" })],
    code,
  );
  assert.equal(edited.rows[0].code, code);
  assert.equal(
    directoryTable(contacts, edited, true).rows[0].cells[0],
    "An Hà",
  );
  const removed = { ...edited, rows: edited.rows.slice(1) };
  assert.equal(
    directoryTable(contacts, removed, true).rows.length,
    customers.length,
  );
  assert.notEqual(
    saveEntries(removed, [entry({ name: "Lần sau" })]).rows[0].code,
    code,
  );
  assert.equal(base.rows.length, 12);
  assert.throws(() =>
    saveEntries(empty(), saved.rows.slice(0, 1), customers[0].code),
  );
  assert.throws(() => writeDirectory(local, null, removed), /changed/);
  assert.throws(
    () =>
      writeDirectory(
        {
          ...local,
          setItem: () => {
            throw Error("quota");
          },
        },
        local.getItem(customerKey),
        removed,
      ),
    /quota/,
  );
  assert.deepEqual(decodeDirectory(local.getItem(customerKey)), saved);
  assert.equal(decodeDirectory("not json"), undefined);
  assert.equal(
    decodeDirectory(
      JSON.stringify({ ...saved, rows: [saved.rows[0], saved.rows[0]] }),
    ),
    undefined,
  );
});

test("paste validates row numbers, preserves empty cells and leading zeros, limits batches", () => {
  const rows = parseSheet(
    "Công ty M\t0900000000\t\tban@example.test\tHà Nội\tZalo\r\nKhách B\t\tNam\n",
  );
  assert.deepEqual(rows.errors, []);
  assert.equal(rows.entries[0].phone, "0900000000");
  assert.equal(rows.entries[0].email, "ban@example.test");
  assert.equal(rows.entries[1].contact, "Nam");
  assert.equal(
    parseSheet("Một\n\t123\nBa\tsai\nA\t\t\t\t\t\tDư cột").errors.length,
    3,
  );
  assert.match(parseSheet("Một\n\t123").errors[0], /Dòng 2/);
  assert.match(parseSheet("A\n".repeat(101)).errors[0], /100/);
});

test("duplicate detection warns without merging and ignores the current record", () => {
  const first = entry({
    name: "Khách thử",
    phone: "0900.000.002",
    email: "check@example.test",
    taxId: "1234-56",
  });
  const data = saveEntries(empty(), [first]);
  assert.deepEqual(duplicateCodes(data, [first], data.rows[0].code), []);
  for (const field of [
    { name: "khach thu" },
    { phone: "+84 900 000 002" },
    { email: "CHECK@example.test" },
    { taxId: "123456" },
  ]) {
    assert.deepEqual(
      duplicateCodes(data, [entry({ name: "Khác", ...field })]),
      [data.rows[0].code],
    );
  }
  assert.equal(duplicateCodes(empty(), [first, first]).length, 1);
  assert.deepEqual(duplicateCodes(empty(), [entry({ name: "An Lâm" })]), [
    "KH-101",
  ]);
  assert.equal(saveEntries(data, [first]).rows.length, 2);
});
