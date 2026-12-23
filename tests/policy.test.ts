import test from "node:test";
import assert from "node:assert/strict";
import { demoNow } from "../lib/group/demo";
import { seed } from "../lib/crm/sales-seed";
import {
  localDay,
  makeLine,
  policyCut,
  reprice,
  usesPolicy,
} from "../lib/crm/sales-calc";

test("a quote line keeps the code of the policy it used", () => {
  const db = seed(demoNow),
    today = localDay(demoNow),
    policy = db["CS-003"],
    quote = (qty: number) =>
      reprice(db, [makeLine(db["SP-04"], qty, today)], "KH-103", today)[0];
  const applied = quote(100);
  assert.equal(applied.policy, policy.id);
  assert.equal(policyCut(applied), 4_000_000);
  // A renamed policy still finds its quotes; older lines go by their note.
  assert.ok(usesPolicy(applied, { ...policy, name: "Tên khác" }));
  assert.ok(usesPolicy({ ...applied, policy: "" }, policy));
  assert.ok(!usesPolicy(applied, db["CS-001"]));
  assert.ok(!usesPolicy(quote(99), policy));
});
