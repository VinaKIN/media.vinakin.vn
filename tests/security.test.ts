import test from "node:test";
import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { can, dto, roles } from "../lib/crm/security";
import { alerts, pendingAlerts } from "../lib/crm/workflows";
test("scope requires explicit grant and matching assignment", () => {
  const r = {
    id: randomUUID(),
    tenant: "1",
    team: "g",
    shared: "d",
    assignee: "a",
    resource: "deal",
  };
  for (const position of roles) {
    const m = {
      tenant: "1",
      actor: "a",
      dealer: "d",
      team: "g",
      enabled: true,
      position,
    };
    const grants = new Set(["deal:read"]);
    assert.ok(can(m, r, grants, "read"));
    assert.ok(!can(m, r, new Set(), "read"));
    assert.ok(!can(m, { ...r, tenant: "2" }, grants, "read"));
    assert.ok(!can({ ...m, enabled: false }, r, grants, "read"));
    if (position !== "director")
      assert.ok(
        !can(
          m,
          { ...r, team: "other", shared: null, assignee: null },
          grants,
          "read",
        ),
      );
  }
  assert.ok(
    !JSON.stringify(
      dto.parse({
        ...r,
        version: 2,
        cost: "SENTINEL",
        nested: { private: "SENTINEL" },
      }),
    ).includes("SENTINEL"),
  );
});
test("strict quote and inclusive silence cutoffs", () => {
  const d = 86400000;
  assert.deepEqual(alerts(5 * d, { quoteSince: 0 }), []);
  assert.deepEqual(alerts(5 * d + 1, { quoteSince: 0 }), ["quote"]);
  for (const days of [7, 15])
    assert.deepEqual(alerts(days * d, { lastContact: 0, replied: false }), [
      "silent" + days,
    ]);
  assert.deepEqual(
    alerts(20 * d, { lastContact: 0, replied: true, due: 0, paid: true }),
    [],
  );
  assert.deepEqual(alerts(20 * d, { due: 0, paid: false }), ["overdue"]);
});
test("one reminder per milestone per contact cycle", () => {
  const seen = new Set<string>();
  function visit(days: number, contact = 0) {
    const tick = 86400000;
    const pending = pendingAlerts(
      days * tick,
      "t",
      "c",
      { lastContact: contact * tick, replied: false },
      seen,
    );
    for (const item of pending) seen.add(item.key);
    return pending.map((i) => i.trigger);
  }
  assert.deepEqual(visit(6), []);
  assert.deepEqual(visit(7), ["silent7"]);
  assert.deepEqual(visit(8), []);
  assert.deepEqual(visit(15), ["silent15"]);
  assert.deepEqual(visit(16), []);
  assert.deepEqual(visit(22, 16), []);
  assert.deepEqual(visit(23, 16), ["silent7"]);
});
