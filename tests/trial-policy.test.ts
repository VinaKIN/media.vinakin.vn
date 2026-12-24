import assert from "node:assert/strict";
import { mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import test from "node:test";
import { applyPolicy } from "../scripts/trial/policy";
import { TrialStore } from "../scripts/trial/store";
import { empty, salesKey } from "../lib/crm/sales-model";
import { seedAll } from "../lib/crm/sales-seed-web";
import { execute, loadChanges } from "../lib/crm/sales-store";
import { demoNow } from "../lib/group/demo";

// Sample numbers, as everywhere in the source.
const policy = {
  limits: { manager: 4, director: 9 },
  creditTier: { over: 12, late: 40 },
};
const settings = (s: TrialStore) =>
  loadChanges(s.since(0).values[salesKey] ?? null)!.rows.settings;

test("the trial takes its thresholds from a file outside the source, once", () => {
  const dir = mkdtempSync(join(tmpdir(), "vk-policy-")),
    file = join(dir, "chinh-sach.json"),
    data = join(dir, "data.json");
  try {
    const s = new TrialStore(data);
    assert.equal(applyPolicy(s, file), "sample");
    writeFileSync(file, JSON.stringify(policy));
    assert.equal(applyPolicy(s, file), "loaded");
    assert.deepEqual(settings(s).limits, policy.limits);
    assert.deepEqual(settings(s).creditTier, policy.creditTier);
    // A restart leaves everything as it is.
    const again = new TrialStore(data);
    assert.equal(applyPolicy(again, file), "kept");
    writeFileSync(file, '{"limits":{"manager":1}}');
    assert.throws(() => applyPolicy(new TrialStore(), file), /không đúng mẫu/);
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});

test("work already saved in the trial is kept, and so is the director's own change", () => {
  const dir = mkdtempSync(join(tmpdir(), "vk-policy-")),
    file = join(dir, "chinh-sach.json"),
    base = seedAll(demoNow);
  try {
    writeFileSync(file, JSON.stringify(policy));
    const worked = execute(
      base,
      empty(),
      "manager",
      { id: "KH-104", action: "assign", rep: "Hoàng Anh" },
      demoNow,
    );
    const s = new TrialStore();
    s.write(salesKey, null, JSON.stringify(worked));
    assert.equal(applyPolicy(s, file), "loaded");
    const rows = loadChanges(s.since(0).values[salesKey]!)!.rows;
    assert.equal(rows["KH-104"].rep, "Hoàng Anh");
    const changed = execute(
      base,
      empty(),
      "director",
      {
        id: "settings",
        action: "save",
        data: { limits: { manager: 1, director: 2 } },
      },
      demoNow,
    );
    const t = new TrialStore();
    t.write(salesKey, null, JSON.stringify(changed));
    assert.equal(applyPolicy(t, file), "kept");
    assert.deepEqual(settings(t).limits, { manager: 1, director: 2 });
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});
