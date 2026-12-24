import { z } from "zod";
import { menu } from "../../config/business-menu.config";
import { tags, pendingEvidence } from "../../config/crm-tags.config";
const str = z.string().trim().min(1);
const mod = z.enum(menu.map((x) => x.slug));
export const draftTag = z.object({
  id: str,
  slug: str,
  kind: z.enum(["module", "action", "subfeature"]),
  label: str,
  labelVi: str,
  group: str,
  modules: z.array(mod).min(1),
  source: z
    .enum(["ui_screenshot", "video_demo", "custom_extension"])
    .nullable(),
  alias: str.optional(),
  parentModule: mod.nullable(),
  screenRef: z.number().int().min(1).max(10).nullable(),
  iconKey: str,
  badgeFormat: str,
  permissions: z
    .array(z.enum(["read", "create", "update", "export", "ai"]))
    .min(1),
  routes: z.array(str).min(1),
  description: str,
  acceptanceCriteria: z.array(str).min(1),
});
export const releaseTag = draftTag.extend({
  source: z.enum(["ui_screenshot", "video_demo", "custom_extension"]),
  evidence: str,
});
export function validateRegistry(input: unknown = tags) {
  const rows = z.array(draftTag).length(34).parse(input);
  const seen = new Set<string>();
  for (const [i, r] of rows.entries()) {
    const t = tags[i];
    if (
      r.slug !== t.slug ||
      r.id !== r.slug ||
      r.kind !== t.kind ||
      r.group !== t.kind ||
      r.label !== r.labelVi ||
      r.parentModule !== t.parentModule ||
      r.iconKey !== t.iconKey ||
      r.alias !== ("alias" in t ? t.alias : undefined) ||
      JSON.stringify(r.modules) !== JSON.stringify(t.modules) ||
      JSON.stringify(r.routes) !== JSON.stringify(t.routes) ||
      (r.source === null) !== pendingEvidence.some((s) => s === r.slug)
    )
      throw Error("Invalid registry: " + r.slug);
    for (const k of [r.slug, r.alias])
      if (k) {
        if (seen.has(k)) throw Error("Duplicate " + k);
        seen.add(k);
      }
  }
  return rows;
}
