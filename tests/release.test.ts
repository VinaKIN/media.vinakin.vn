import test from "node:test";
import assert from "node:assert/strict";
import { checkRelease } from "../lib/crm/release";
import { tags } from "../config/crm-tags.config";
import {
  getTagsByScreen,
  screenReader,
  screenState,
  getTagsByModule,
} from "../lib/crm/tag-helpers";
const sample = [
  "crm-contacts",
  "crm-workspace",
  "crm-customers",
  "action-search",
  "action-create",
  "action-import",
  "crm-all",
  "crm-products",
  "action-filter",
];
const fixture = [3, 4, 5, 3, 5, 5, 9, 2, 2, 8].map(
  (len, i) => ["fixture-" + i, sample.slice(0, len)] as const,
);
const valid = {
  registry: tags.map((t) => ({
    ...t,
    source: "custom_extension",
    evidence: "unit fixture only",
  })),
  screens: structuredClone(fixture),
  reference: fixture,
  approvals: {
    policy: "test",
    admin: "test",
    team: "test",
    leader: "test",
    idp: "test",
    kms: "test",
    infrastructure: "test",
    screenSource: "test",
  },
};
test("missing data disables screen lookup only", () => {
  assert.deepEqual(screenState(), {
    status: "unconfigured",
    reason: "missing_screen_map",
  });
  assert.throws(() => getTagsByScreen("any"), { code: "CRM_MAP_UNCONFIGURED" });
  assert.equal(getTagsByModule("crm-customers")[0].slug, "crm-customers");
  assert.equal(
    checkRelease({ ...valid, screens: null }).failures[0],
    "CRM_MAP_UNCONFIGURED",
  );
});
test("release and screen contracts are independent", () => {
  assert.deepEqual(checkRelease(valid).failures, []);
  const invalid = structuredClone(fixture);
  invalid[1][1].reverse();
  invalid[5][1][0] = "unknown";
  assert.throws(() => screenReader(invalid, fixture)("missing"), {
    code: "CRM_MAP_INVALID",
    positions: [2, 6],
  });
  assert.deepEqual(checkRelease({ ...valid, screens: invalid }).failures, [
    "CRM_MAP_INVALID 2,6",
  ]);
  assert.equal(checkRelease({ ...valid, registry: tags }).failures.length, 34);
  assert.equal(checkRelease({ ...valid, approvals: {} }).failures.length, 8);
  assert.ok(
    checkRelease({
      ...valid,
      registry: [
        { ...valid.registry[0], modules: ["crm-all"] },
        ...valid.registry.slice(1),
      ],
    }).failures.length,
  );
});
