import { test } from "node:test";
import { randomUUID } from "node:crypto";
import assert from "node:assert/strict";
import {
  attemptDelivery,
  checkDelivery,
} from "../modules/marketing/logic/delivery-policy";

test("Chặn gửi khi thiếu quyền, sai phạm vi, mất đồng ý hoặc chưa có nhà cung cấp", async () => {
  const scope = {
    tenant: randomUUID(),
    recipient: randomUUID(),
    brand: randomUUID(),
    channel: "email",
    purpose: "marketing",
    template: randomUUID(),
    revision: 1,
  };
  const job = { ...scope, key: randomUUID(), due: 10, expires: 30 };
  const facts = {
    ...scope,
    proof: randomUUID(),
    approved: true,
    validUntil: 40,
    revoked: false,
    enabled: true,
    stopped: false,
    verifiedSender: true,
    memberActive: true,
    canSend: true,
    templateUntil: 50,
  };
  assert.equal(checkDelivery(job, facts, 9), "scheduled");
  assert.equal(checkDelivery(job, facts, 10), "eligible");
  assert.equal(checkDelivery(job, facts, 30), "expired");
  for (const patch of [
    { tenant: randomUUID() },
    { recipient: randomUUID() },
    { brand: randomUUID() },
    { memberActive: false },
    { canSend: false },
    { channel: "sms" },
    { purpose: "dealer_notice" },
    { revision: 2 },
    { validUntil: 10 },
    { templateUntil: 10 },
    { revoked: true },
    { enabled: false },
    { verifiedSender: false },
    { stopped: true },
  ])
    assert.notEqual(checkDelivery(job, { ...facts, ...patch }, 10), "eligible");
  assert.equal(
    checkDelivery({ ...job, address: "not allowed" }, facts, 10),
    "missing",
  );
  assert.equal(await attemptDelivery(job, undefined, () => 10), "disabled");
  let calls = 0;
  const port = {
    evidence: async () => facts,
    deliver: async () => {
      calls++;
      throw Error("timeout");
    },
  };
  assert.equal(await attemptDelivery(job, port, () => 10), "reconcile");
  facts.revoked = true;
  assert.equal(await attemptDelivery(job, port, () => 10), "withdrawn");
  assert.equal(calls, 1);
});
