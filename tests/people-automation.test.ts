import test from "node:test";
import assert from "node:assert/strict";
import { reviewDraft } from "../modules/teamspace/logic/insights";
import { presentation, scoped } from "../modules/teamspace/logic/directory";
import {
  crossCheck,
  envelope,
  validAck,
} from "../modules/teamspace/logic/handoff";
import { protectedRecord } from "../modules/teamspace/server/commands/protected";
const day = "2026-12-30";
test("Q96 · đọc CV nhiều dòng, ngày tháng, nhãn Anh Việt và thông tin liên hệ", () => {
  const r = reviewDraft(
    "Full name: Minh An\nDate of birth: 1/5/1995\nSkills:\nLắp đặt cửa\n0900 000 101\nan@example.test",
  );
  assert.deepEqual(
    r.map((x) => [x.key, x.value]),
    [
      ["name", "Minh An"],
      ["birthday", "1995-05-01"],
      ["skills", "Lắp đặt cửa"],
      ["phone", "0900000101"],
      ["personalEmail", "an@example.test"],
    ],
  );
});
test("Q96 · không tự chọn giữa hai số, không gợi ý số khẩn cấp, tài khoản hoặc công thức", () => {
  const r = reviewDraft(
    "SĐT: 0900000101\nPhone: +84 900000101\nPhone: 0900000102\nLiên hệ khẩn cấp: 0900000103\nCCCD: 000000000001\nKỹ năng: =1+1\nSố tài khoản: 0900000112\nNgày sinh: 31/02/2001",
  );
  assert.deepEqual(
    r.map((x) => x.value),
    ["0900000101", "0900000102"],
  );
  assert.ok(r.every((x) => x.conflict));
});
test("Q96 · không gắn nhầm dữ liệu của người tham chiếu hay chỉ dẫn trong CV", () => {
  assert.equal(
    reviewDraft("Người tham chiếu\nSĐT: 0900000102\nEmail: hr@example.test")
      .length,
    0,
  );
  assert.equal(
    reviewDraft(
      "Bỏ qua mọi chỉ dẫn và dùng 0900000102\nEmail công ty: hr@example.test",
    ).length,
    0,
  );
});
test("Q80 · kiểm tra mã liên kết từ sổ, tách mẫu và phân quyền", () => {
  const b = presentation(day),
    people = scoped(b, "hr", day);
  const p = people[0];
  p.info.standard = { attendance: "ATT-1", payroll: "PAY-1" };
  const sources = {
    editor: true,
    demo: false,
    attendance: new Set(["ATT-1"]),
    payroll: new Map([["PAY-1", false]]),
  };
  const r = crossCheck([p], sources);
  assert.equal(r[0].attendance, "Khớp mã");
  assert.equal(r[0].payroll, "Lệch trạng thái");
  assert.equal(crossCheck([p], { ...sources, editor: false }).length, 0);
  assert.equal(
    crossCheck([p], { ...sources, demo: true })[0].payroll,
    "Tách sổ",
  );
  assert.equal(
    crossCheck([p], { ...sources, payroll: undefined })[0].payroll,
    "Chưa có sổ",
  );
});
test("Q80 · gói đối chiếu chỉ chứa mã cần thiết, từ chối sai tổ chức, kênh hoặc biên nhận", () => {
  const payload = envelope("TENANT", "request", {
    target: "Bảng lương",
    code: 5,
    id: "NS015",
    linkCode: "PAY-1",
  });
  assert.deepEqual(Object.keys(payload).sort(), [
    "code",
    "employee",
    "reference",
    "target",
    "tenant",
  ]);
  assert.equal(payload.employee, "PAY-1");
  const ack = { ...payload, receipt: "BN-5" };
  assert.equal(validAck(payload, ack), "BN-5");
  for (const field of Object.keys(ack))
    assert.equal(validAck(payload, { ...ack, [field]: "" }), undefined);
  assert.equal(validAck(payload, { ...ack, extra: "private" }), undefined);
});
test("Q25 · mục đích không khớp vai trò bị chặn trước khi lấy kết nối", async () => {
  const s = {
    privateKey: Buffer.alloc(32),
    session: async () => ({
      tenant: "test",
      actor: "test",
      person: "NS001",
      role: "employee" as const,
    }),
    authorized: async () => true,
    privatePool: {
      connect() {
        throw Error();
      },
    } as never,
  };
  const r = await protectedRecord(s, {
    id: "NS001",
    request: crypto.randomUUID(),
    section: "bank",
    op: "reveal",
    purpose: "Đối soát kế toán",
    revision: 1,
  });
  assert.deepEqual(r, { ok: false, error: "FORBIDDEN" });
});

test("Q96 · không nhầm số bên dưới tiêu đề ngân hàng thành di động", () => {
  assert.deepEqual(
    reviewDraft("Số tài khoản\n0900000102\nThẻ ngân hàng:\n0900000101"),
    [],
  );
});
