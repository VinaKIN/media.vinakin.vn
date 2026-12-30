import test from "node:test";
import assert from "node:assert/strict";
import {
  applyChange,
  presentation,
  scoped,
  type Change,
} from "../modules/teamspace/logic/directory";
import { fields, checkRows } from "../modules/teamspace/logic/inputs";
import { schema } from "../modules/teamspace/logic/model";
import {
  intakeFields,
  missingApplication,
} from "../modules/teamspace/logic/intake";

const day = "2026-12-29",
  now = day + "T05:30:00Z",
  book = presentation(day);
const record = {
  id: "UV-21",
  name: "Người thử",
  org: "VP",
  title: "Chuyên viên",
  position: "Thiết kế",
  shift: "HC",
  joined: "2026-12-01",
  birthday: "19/05/1998",
  phone: "+84 900 000 101",
  workEmail: "Mau@example.test",
  personalEmail: "uv@example.test",
  candidateCode: "UV-017",
  source: "Ngày hội việc làm",
  appliedPosition: "Thiết kế",
  appliedOn: "2026-11-01",
  contractType: "Thử việc",
};
function write(cmd: Change, b = book, role = "hr") {
  return applyChange(b, role, record.id, cmd, now, b.rev);
}
const create = () => write({ kind: "import", rows: [record] });
test("Q80: đối chiếu đủ trường, phát hiện thiếu ứng tuyển và cách ly dữ liệu tuyển dụng", () => {
  const b = create();
  const fields = intakeFields(b, day);
  assert.equal(new Set(fields.map((f) => f.key)).size, 31);
  assert.equal(intakeFields(b, day, true).length, 21);
  const info = b.directory!.profiles[record.id];
  assert.equal(missingApplication(info.details).length, 0);
  assert.deepEqual(missingApplication({ ...info.details, source: "" }), [
    "Nguồn tuyển dụng",
  ]);
  assert.equal(missingApplication().length, 4);
  b.staff[0].phase = 2;
  const own = scoped(b, record.id, day);
  assert.equal(own.length, 1);
  assert.equal(own[0].info.details?.phone, "0900000101");
  assert.equal(own[0].info.details?.candidateCode, undefined);
  assert.equal(own[0].info.details?.source, undefined);
  info.details!.unknown = "Không được nhập";
  assert.equal(schema.safeParse(b).success, false);
});
test("Q80: đủ 31 trường khi mở lại và không trộn thông tin ứng tuyển với công việc", () => {
  const full = {
    ...record,
    branch: "Hà Nội",
    department: "Thiết kế",
    team: "Tổ thiết kế",
    manager: "NS001",
    emailStatus: "Đã cấp",
    extension: "104",
    permanentAddress: "Nơi thường trú mẫu",
    address: "Địa chỉ mẫu",
    emergencyName: "Liên hệ mẫu",
    relationship: "Anh",
    emergencyPhone: "0900000123",
    appliedPosition: "Kiến trúc",
    major: "Kiến trúc",
    experience: "3 năm",
    skills: "Bản vẽ",
    education: "Đại học",
  };
  const b = schema.parse(write({ kind: "import", rows: [full] }));
  const r = scoped(b, "hr", day)[0];
  const actual: Record<string, unknown> = {
    ...r,
    ...r.info.details,
    birthday: r.info.birthday,
  };
  assert.equal(Object.keys(full).length, 31);
  for (const [k, v] of Object.entries({
    ...full,
    phone: "0900000101",
    workEmail: "mau@example.test",
    birthday: "1998-05-19",
  }))
    assert.equal(actual[k], v, k);
  assert.deepEqual(r.info.contracts, []);
  assert.ok(check({ emergencyPhone: "0900000111" }).emergencyPhone);
  assert.ok(check({ emergencyName: "Mẫu" }).emergencyName);
  assert.throws(() =>
    write(
      {
        kind: "import",
        rows: [
          {
            ...record,
            id: "UV-23",
            candidateCode: "uv-017",
            workEmail: "k@example.test",
          },
        ],
      },
      b,
    ),
  );
});
function check(row: Record<string, string>) {
  return checkRows("people", book, fields("people", book, "2026-12", day), [
    { ...record, ...row },
  ]).issues[0];
}
test("Q80: nhập và mở lại thông tin liên hệ, ứng tuyển, hợp đồng dự kiến", () => {
  const b = schema.parse(create()),
    r = scoped(b, "hr", day)[0];
  assert.equal(r.info.details?.phone, "0900000101");
  assert.equal(r.info.details?.workEmail, "mau@example.test");
  assert.equal(r.info.details?.candidateCode, "UV-017");
  assert.equal(r.info.details?.contractType, "Thử việc");
  assert.equal(r.info.birthday, "1998-05-19");
  assert.equal(r.position, "Thiết kế");
  assert.equal(r.title, "Chuyên viên");
  assert.equal(r.branch, "Chưa xác định");
  assert.equal(r.contract, undefined);
  assert.equal(r.active, false);
  assert.equal(b.staff.length, 249);
  assert.ok(!JSON.stringify(b.directory?.events).includes("@example.test"));
  assert.ok(!JSON.stringify(scoped(b, "NS001", day)).includes("UV-017"));
});
test("Q80: từ chối định dạng sai, ngày ứng tuyển sau nhận việc và cột ngoài mẫu", () => {
  for (const [field, value] of Object.entries({
    phone: "123",
    workEmail: "khong-co-at",
    personalEmail: "abc@",
    birthday: "31/02/1999",
    appliedOn: "2026-12-04",
    candidateCode: "=2+2",
    source: "=A1",
    contractType: "Sai",
    unknown: "khác",
  })) {
    assert.ok(check({ [field]: value })[field], field);
  }
  assert.throws(() =>
    write({
      kind: "import",
      rows: [record, { ...record, id: "UV-22", workEmail: "MAU@example.test" }],
    }),
  );
  assert.equal(book.staff.length, 248);
});
test("Q80: hồ sơ thiếu ca vào hàng chờ, vị trí khác chức danh", () => {
  const b = write({
    kind: "import",
    rows: [{ ...record, shift: "", title: "" }],
  });
  const r = scoped(b, "hr", day)[0];
  assert.equal(r.shift, "");
  assert.equal(r.position, record.position);
  assert.equal(r.active, false);
  const c = write(
    {
      kind: "edit",
      name: r.name,
      birthday: r.info.birthday,
      owner: "Nhân sự",
      files: [],
      due: "",
      benefits: "",
      details: { phone: "0900000102" },
      shift: "CA_CT",
    },
    b,
  );
  assert.equal(c.staff[0].shift, "CA_CT");
  assert.equal(c.directory?.profiles[record.id].details?.phone, "0900000102");
  assert.equal(c.directory?.profiles[record.id].details?.source, record.source);
});
test("Q80: cập nhật Excel chỉ theo mã, giữ ô trống, chặn trùng, sai quyền và phiên cũ", () => {
  const b = create(),
    change: Change = {
      kind: "import",
      mode: "update",
      rows: [{ id: record.id, phone: "0900000102", workEmail: "" }],
    };
  const c = write(change, b);
  assert.equal(c.staff.length, b.staff.length);
  assert.equal(c.directory?.profiles[record.id].details?.phone, "0900000102");
  assert.equal(
    c.directory?.profiles[record.id].details?.workEmail,
    "mau@example.test",
  );
  assert.throws(() => write(change, b, "NS001"), /quyền/);
  assert.throws(() => applyChange(c, "hr", "", change, now, b.rev), /thay đổi/);
  assert.throws(() =>
    write({ ...change, rows: [...change.rows, ...change.rows] }, b),
  );
  assert.throws(() =>
    write(
      { ...change, rows: [{ id: "ABC", workEmail: "uv@example.test" }] },
      b,
    ),
  );
  assert.throws(() =>
    write({ ...change, rows: [{ id: record.id, org: "CT" }] }, b),
  );
  assert.throws(() => write({ kind: "import", rows: [record] }, b));
});

test("Q80: tình trạng email, tổng đài và quản lý trực tiếp", () => {
  assert.ok(check({ emailStatus: "Chờ cấp" }).emailStatus);
  assert.ok(check({ workEmail: "", emailStatus: "Đã cấp" }).workEmail);
  assert.ok(check({ extension: "abc" }).extension);
  assert.ok(check({ manager: "UV-21" }).manager);
  assert.ok(check({ manager: "NS244" }).manager);
  assert.equal(
    create().directory!.profiles[record.id].details?.emailStatus,
    "Đã cấp",
  );
  const old = write({ kind: "import", rows: [{ ...record, workEmail: "" }] });
  assert.equal(
    old.directory!.profiles[record.id].details?.emailStatus,
    "Chờ cấp",
  );
  const updated = write(
    {
      kind: "import",
      mode: "update",
      rows: [{ id: record.id, workEmail: "new@example.test" }],
    },
    old,
  );
  assert.equal(
    updated.directory!.profiles[record.id].details?.emailStatus,
    "Đã cấp",
  );
});
