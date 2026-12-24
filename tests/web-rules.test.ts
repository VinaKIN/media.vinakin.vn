import assert from "node:assert/strict";
import test from "node:test";
import {
  applyDossier,
  assignLead,
  dueForDeletion,
  hasConsent,
  mapStage,
  matchContacts,
  responseDeadline,
  responseRemaining,
  stageMismatch,
} from "../lib/web/rules";

const vn = (s: string) => new Date(s + "+07:00");

test("L1 thời hạn qua cuối ngày và Chủ nhật", () => {
  // 26/12/2026 là thứ Bảy, nghỉ từ 12:00 (Q70).
  assert.deepEqual(responseDeadline(vn("2026-12-22T09:00:00")), vn("2026-12-22T09:30:00"));
  assert.deepEqual(responseDeadline(vn("2026-12-22T17:20:00")), vn("2026-12-23T08:20:00"));
  assert.deepEqual(responseDeadline(vn("2026-12-26T11:45:00")), vn("2026-12-28T08:15:00"));
  assert.deepEqual(responseDeadline(vn("2026-12-27T10:00:00")), vn("2026-12-28T08:30:00"));
  const due = vn("2026-12-28T08:15:00");
  assert.equal(responseRemaining(due, vn("2026-12-26T11:45:00")), 30);
  assert.equal(responseRemaining(due, vn("2026-12-28T09:15:00")), -60);
});

test("giai đoạn chuẩn, ánh xạ và cảnh báo lệch", () => {
  assert.equal(mapStage("05"), "supply_check");
  assert.equal(mapStage("done"), "done");
  assert.equal(mapStage("cho_duyet"), null);
  assert.equal(mapStage(""), null);
  assert.equal(mapStage("toString"), null);
  assert.equal(mapStage("bao_gia", { bao_gia: "quoting" }), "quoting");
  const now = vn("2026-12-22T00:00:00");
  assert.equal(stageMismatch("quoting", 2, "2026-12-01T00:00:00Z", "2026-12-01T00:00:00Z", now), true);
  assert.equal(stageMismatch("quoting", 5, "2026-12-01T00:00:00Z", "2026-12-01T00:00:00Z", now), false);
  assert.equal(stageMismatch("quoting", 2, "2026-12-20T00:00:00Z", "2026-12-01T00:00:00Z", now), false);
});

test("W3 revision cũ là đến muộn", () => {
  assert.equal(applyDossier(undefined, { revision: 3 }), "apply");
  assert.equal(applyDossier({ revision: 3 }, { revision: 2 }), "late");
  assert.equal(applyDossier({ revision: 3 }, { revision: 3 }), "late");
});

test("C1 đồng ý theo từng mục đích, rút có hiệu lực ngay", () => {
  const history = [
    { purpose: "contact" as const, granted: true, at: "2026-12-01T00:00:00Z" },
    { purpose: "marketing" as const, granted: false, at: "2026-12-03T00:00:00Z" },
    // Bản cấp cũ đến sau không được đè bản rút mới hơn.
    { purpose: "marketing" as const, granted: true, at: "2026-12-02T00:00:00Z" },
  ];
  assert.equal(hasConsent(history, "contact"), true);
  assert.equal(hasConsent(history, "dealer_notice"), false);
  assert.equal(hasConsent(history, "marketing"), false);
  assert.equal(history.length, 3);
});

test("chia khách, khớp trùng, lưu giữ", () => {
  const staff = [
    { id: "b", provinces: ["Hà Nội"], newLeads: 1 },
    { id: "a", provinces: ["Hà Nội"], newLeads: 2 },
  ];
  assert.equal(assignLead("Hà Nội", staff), "b");
  assert.equal(assignLead("Huế", staff), null);
  assert.deepEqual(
    matchContacts({ phone: "+84900000001" }, [
      { id: "1", phone: "0900 000 001" },
      { id: "2", email: "x@example.test" },
    ]).map((c) => c.id),
    ["1"],
  );
  const people = [
    { id: "old", lastContact: "2025-12-01T00:00:00Z", hasOrders: false, hasDebt: false },
    { id: "buyer", lastContact: "2025-01-01T00:00:00Z", hasOrders: true, hasDebt: false },
    { id: "new", lastContact: "2026-12-01T00:00:00Z", hasOrders: false, hasDebt: false },
  ];
  assert.deepEqual(dueForDeletion(people, new Date("2026-12-22T00:00:00Z")), ["old"]);
});
