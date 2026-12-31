import { test } from "node:test";
import assert from "node:assert/strict";
import { ownerIndex } from "../lib/crm/marketing-owner";
import { seedAll } from "../lib/crm/sales-seed-web";
import { demoNow } from "../lib/group/demo";
import { localDay } from "../lib/crm/sales-calc";
import { empty } from "../lib/crm/sales-model";
import { execute } from "../lib/crm/sales-store";
import { crmRelationsIndex } from "../lib/crm/relations";
import {
  command,
  dispatch,
  initial,
  clockStart,
  empty as place,
} from "../scripts/marketing-v10/operations";
import { guess, inspectRows } from "../scripts/marketing-v10/ui/imports/logic";

test("Tỉnh/thành từ tệp theo từng dòng, không tự gán người khi chưa có tuyến", () => {
  const sheet = [
    ["Tên", "Email", "Loại hàng hóa quan tâm", "Tỉnh / thành"],
    ["Khách A", "a-31@example.test", "Cửa nhôm kính", "Hà Nội"],
    ["Khách B", "b-31@example.test", "Phụ kiện cửa", "Huế"],
  ];
  const keys = guess(sheet[0]);
  assert.equal(keys[3], "region");
  const entries = inspectRows(sheet, keys, new Map()).map(
    ({ name, phone, email, interest, region }) => ({
      name,
      phone,
      email,
      interest,
      region,
      brand: "GERTIO",
      source: "Website",
    }),
  );
  const room = initial();
  dispatch(
    room,
    "Marketing",
    command.parse({ op: "add", entries, place, queue: true }),
    clockStart,
  );
  const [a, b] = room.leads;
  assert.deepEqual(
    [a.region, a.stage, b.region, b.stage],
    ["Hà Nội", 4, "Huế", 3],
  );
});

test("Khách web giữ đúng phân nhóm, chiến dịch và nguồn sau chuyển đổi", () => {
  const base = seedAll(demoNow),
    id = "TN-081";
  const added = execute(
    base,
    empty(),
    "manager",
    { id, action: "convert", data: { customer: "" } },
    demoNow,
  );
  const db = { ...base, ...added.rows },
    customer = db[db[id].customer!];
  assert.equal(customer.group, "Chủ đầu tư");
  assert.equal(db[db[id].deal!].campaign, base[id].web?.campaign);
  assert.ok(
    crmRelationsIndex(db, localDay(demoNow))
      .get(customer.id)
      ?.tags.some((t) => t.label === "Nguồn: " + base[id].source),
  );
});

test("Khách cũ ngoài danh sách Sale Marketing được giữ lại đối chiếu thay vì giao sai người", () => {
  const room = initial();
  dispatch(
    room,
    "Marketing",
    command.parse({
      op: "add",
      entries: [
        {
          name: "Khách cũ",
          phone: "",
          email: "khach8@example.test",
          interest: "Cửa nhôm kính",
          brand: "GERTIO",
          source: "Website",
        },
      ],
      place: { ...place, region: "Hà Nội" },
      queue: true,
    }),
    clockStart,
    () => "Đức Huy",
  );
  assert.equal(room.leads[0].stage, 3);
  assert.equal(room.leads[0].owner, "Chờ phân công");
  assert.match(room.leads[0].basis, /đối chiếu/i);
});

test("Đối chiếu khách cũ trước địa bàn, xung đột điện thoại và email phải dừng", () => {
  const db = seedAll(demoNow);
  const lookup = ownerIndex(db);
  const existing = db["KH-108"];
  assert.equal(lookup({ email: existing.email?.toUpperCase() }), existing.rep);
  assert.equal(
    lookup({ email: existing.email, phone: db["KH-101"].phone }),
    null,
  );
  assert.equal(lookup({ email: "khach-moi-3112@example.test" }), undefined);
});

test("Không ghép mã Marketing và mã tiềm năng trùng số. Không nhập hai lần", () => {
  const base = seedAll(demoNow),
    id = "MKT-V10-TN-081";
  const data = {
    kind: "lead",
    name: "Khách bàn giao",
    email: "thuthach@example.test",
    external: id,
  } as const;
  const first = execute(
    base,
    empty(),
    "sale",
    { id, action: "save", marketingIntake: true, data },
    demoNow,
  );
  assert.ok(first.rows[id] && !first.rows["TN-081"]);
  assert.throws(
    () =>
      execute(
        base,
        first,
        "sale",
        {
          id,
          action: "save",
          marketingIntake: true,
          data: { ...data, name: "Ghi đè" },
        },
        demoNow,
      ),
    /tiếp nhận/,
  );
  assert.throws(
    () =>
      execute(
        base,
        empty(),
        "sale",
        {
          id,
          action: "save",
          marketingIntake: true,
          data: { ...data, email: base["KH-108"].email },
        },
        demoNow,
      ),
    /đối chiếu/,
  );
});
