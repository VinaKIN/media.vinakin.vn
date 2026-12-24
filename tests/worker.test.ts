import test from "node:test";
import assert from "node:assert/strict";
import { outcome } from "../lib/crm/delivery";
test("retry budget and ambiguous delivery", () => {
  assert.equal(outcome(200, 1, false), "sent");
  assert.equal(outcome(429, 2, false), "ready");
  assert.equal(outcome(500, 3, true), "ready");
  assert.equal(outcome(500, 5, true), "dead");
  assert.equal(outcome(0, 1, false), "reconcile");
  assert.equal(outcome(400, 1, true), "dead");
});
