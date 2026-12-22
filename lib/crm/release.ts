import { releaseTag } from "./crm-tags.schema";
import { tags } from "../../config/crm-tags.config";
import { MapError, validateScreens, type OrderedScreens } from "./tag-helpers";
import type { approvals } from "../../config/release-evidence";
export function checkRelease(input: {
  registry: readonly unknown[];
  screens: OrderedScreens | null;
  reference: OrderedScreens | null;
  approvals: typeof approvals;
}) {
  const failures: string[] = [];
  let unused: string[] = [];
  if (!input.screens) failures.push("CRM_MAP_UNCONFIGURED");
  else if (!input.reference)
    failures.push("CRM_MAP_INVALID: missing reference");
  else
    try {
      unused = validateScreens(input.screens, input.reference);
    } catch (e) {
      if (!(e instanceof MapError)) throw e;
      failures.push(e.code + " " + e.positions.join(","));
    }
  if (input.registry.length !== 34) failures.push("TAG_COUNT");
  const seen = new Set<string>();
  for (const [i, expected] of tags.entries()) {
    const parsed = releaseTag.safeParse(input.registry[i]);
    if (!parsed.success) {
      failures.push("TAG_EVIDENCE_OR_SCHEMA " + expected.slug);
      continue;
    }
    const t = parsed.data;
    if (
      t.id !== t.slug ||
      t.slug !== expected.slug ||
      t.kind !== expected.kind ||
      t.group !== t.kind ||
      t.label !== expected.label ||
      t.labelVi !== t.label ||
      t.parentModule !== expected.parentModule ||
      t.alias !== ("alias" in expected ? expected.alias : undefined) ||
      t.iconKey !== expected.iconKey ||
      JSON.stringify(t.modules) !== JSON.stringify(expected.modules) ||
      JSON.stringify(t.routes) !== JSON.stringify(expected.routes) ||
      seen.has(t.slug)
    )
      failures.push("TAG_CONTRACT " + expected.slug);
    seen.add(t.slug);
  }
  for (const k of [
    "policy",
    "admin",
    "team",
    "leader",
    "idp",
    "kms",
    "infrastructure",
    "screenSource",
  ] as const)
    if (!input.approvals[k]?.trim()) failures.push("UNAPPROVED " + k);
  return { failures, unused };
}
