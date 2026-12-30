import test from "node:test";
import assert from "node:assert/strict";
import {
  applyChange,
  presentation,
  scoped,
  type Change,
} from "../modules/teamspace/logic/directory";
import { intakeFields } from "../modules/teamspace/logic/intake";
import { schema } from "../modules/teamspace/logic/model";
const today = "2026-12-29",
  now = today + "T01:00:00Z",
  book = presentation(today);
const write = (c: Change, b = book, id = "NS015", role = "hr") =>
  applyChange(b, role, id, c, now, b.rev);
const row = {
  id: "TEST-08",
  name: "Hồ sơ mẫu",
  joined: today,
  title: "Chuyên viên",
  org: "VP",
  phone: "0900000102",
};
test("Q80 nhập chung, giữ ô trống và không thay đổi đơn vị của hồ sơ cũ", () => {
  const b = write({ kind: "import", rows: [row] });
  const mixed = write(
    {
      kind: "import",
      mode: "both",
      rows: [
        { ...row, org: "CT", phone: "", source: "Hội chợ" },
        { ...row, id: "TEST-09" },
      ],
    },
    b,
  );
  assert.equal(mixed.staff.length, 250);
  const p = mixed.directory!.profiles[row.id];
  assert.equal(p.base.org, "VP");
  assert.equal(p.details?.phone, "0900000102");
  assert.equal(p.details?.source, "Hội chợ");
  assert.throws(() =>
    write(
      { kind: "import", mode: "both", rows: [row, { ...row, id: "test-08" }] },
      b,
    ),
  );
});
test("Trường thêm theo quyền, kiểm kiểu dữ liệu và không làm mất hồ sơ cũ", () => {
  const c: Change = {
    kind: "field",
    field: {
      label: "Số năm đào tạo",
      type: "number",
      required: true,
      self: false,
    },
  };
  assert.throws(() => write(c, book, "", "NS015"));
  const b = write(c);
  assert.throws(() => write(c, b));
  assert.throws(() =>
    write({ ...c, field: { ...c.field, label: "Số CCCD" } }, b),
  );
  const f = intakeFields(b, today).at(-1)!;
  assert.equal(f.label, "Số năm đào tạo");
  assert.throws(() => write({ kind: "import", rows: [row] }, b));
  assert.throws(() =>
    write({ kind: "import", rows: [{ ...row, [f.key]: "abc" }] }, b),
  );
  const result = write({ kind: "import", rows: [{ ...row, [f.key]: "4" }] }, b);
  assert.equal(
    schema.parse(result).directory!.profiles[row.id].extra?.[f.key],
    "4",
  );
  const changed = write(
    { kind: "import", mode: "update", rows: [{ id: "NS015", [f.key]: "3" }] },
    result,
  );
  assert.equal(
    scoped(changed, "NS015", today)[0].info.extra?.[f.key],
    undefined,
  );
});
test("Tài sản lưu nháp trước, không áp dụng hai lần hoặc ngoài quyền", () => {
  const c: Change = {
    kind: "stageBatch",
    topic: "assets",
    rows: [{ id: "NS015", item: "Máy thử", qty: "2", date: today }],
  };
  const b = write(c);
  assert.equal(
    b.directory!.profiles.NS015.gear.length,
    book.directory!.profiles.NS015.gear.length,
  );
  const accept: Change = { kind: "applyBatch", batch: b.rev };
  assert.throws(() => write(accept, b, "", "NS015"));
  assert.throws(() => write(c, b));
  const saved = write(accept, b);
  assert.equal(saved.directory!.profiles.NS015.gear.at(-1)?.qty, 2);
  assert.throws(() => write(accept, saved));
  assert.throws(() => write(c, saved));
  assert.throws(() =>
    write({ ...c, rows: [...c.rows, { ...c.rows[0], id: "NONE" }] }),
  );
});

import { isTopic } from "../modules/teamspace/logic/operations";
test("Tin đã đọc không đóng hồ sơ · trả lại, nộp lại và lưu biên nhận đúng một lần", () => {
  const target = "NS015",
    item = "Hồ sơ tiếp nhận";
  const b = write({ kind: "request", item, due: today });
  assert.throws(() => write({ kind: "request", item, due: "" }, b));
  const r = write(
    { kind: "reply", text: "Đã nhận", index: 0 },
    b,
    target,
    target,
  );
  assert.equal(r.directory!.profiles[target].requests![0].state, "Chờ bổ sung");
  const upload: Change = {
    kind: "upload",
    files: [
      {
        id: target,
        item,
        file: {
          key: "061a3eec-8f1f-466e-9b8a-cc6bc0d57c01",
          ext: "pdf",
          size: 28,
          digest: "a".repeat(64),
        },
      },
    ],
  };
  assert.throws(() => write(upload, r, target, "NS020"));
  assert.throws(() => write(upload, r, "NS020", "NS020"));
  const c = write(upload, r, target, target);
  assert.throws(() => write(upload, c));
  const verify: Change = { kind: "verify", text: "Đã kiểm", index: 0 };
  assert.throws(() => write(verify, c, target, target));
  const back = write({ kind: "returnFile", text: "Nộp lại", index: 0 }, c);
  assert.throws(() => write(upload, back));
  assert.throws(() => write(verify, back));
  const file = {
    ...upload.files[0].file,
    digest: "b".repeat(64),
    key: "3386cd27-9374-453e-beab-2976bd5f7a12",
  };
  const again = write(
    { kind: "upload", files: [{ id: target, item, file }] },
    back,
  );
  const saved = write(verify, again);
  assert.equal(
    saved.directory!.profiles[target].requests![0].versions.length,
    2,
  );
  assert.equal(
    saved.directory!.profiles[target].requests![0].state,
    "Đã xác minh",
  );
  const code = saved.directory!.packets![0].code;
  const lost = write({ kind: "deliver", code, result: "lost" }, saved);
  const accepted = write({ kind: "deliver", code, result: "accepted" }, lost);
  assert.equal(
    accepted.directory!.packets![0].receipt,
    lost.directory!.packets![0].receipt,
  );
  assert.equal(accepted.directory!.packets![0].tries, 1);
  assert.throws(() =>
    write({ kind: "deliver", code, result: "accepted" }, accepted),
  );
});
test("Q80 · Từng mẫu nghiệp vụ lập nháp theo đúng mã, không ghi vào sổ khác", () => {
  const b = write({ kind: "import", rows: [row] });
  for (const [topic, values] of Object.entries<Record<string, string>>({
    contracts: {
      number: "HD-01",
      kind: "Không xác định thời hạn",
      on: today,
      signer: "Người thử",
      terms: "Theo mẫu",
    },
    changes: {
      kind: "Điều chuyển",
      signed: today,
      number: "QD-01",
      on: today,
      signer: "Người thử",
      title: "Tổ trưởng",
      department: "Kỹ thuật",
    },
    exit: { number: "QD-02", signed: today, on: today, signer: "Người thử" },
    courses: { name: "Thiết kế", issued: today, percent: "80" },
    papers: { item: "Hồ sơ tiếp nhận", note: "GT01" },
    equipment: { kind: "Bảo hộ", date: today, qty: "1", item: "Mũ mẫu" },
  })) {
    if (!isTopic(topic)) throw Error();
    const draft = write(
      { kind: "stageBatch", topic, rows: [{ id: row.id, ...values }] },
      b,
    );
    const after = write({ kind: "applyBatch", batch: draft.rev }, draft);
    assert.notDeepEqual(
      after.directory?.profiles[row.id],
      b.directory?.profiles[row.id],
    );
    assert.equal(after.directory?.batches?.[0].status, "Đã áp dụng");
    assert.equal(after.rev, b.rev + 2);
  }
});
