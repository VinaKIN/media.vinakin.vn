import { validateRegistry } from "../lib/crm/crm-tags.schema";
import {
  tags,
  CRM_SCREEN_MAP,
  verifiedScreenOrder,
} from "../config/crm-tags.config";
import { evidence, approvals } from "../config/release-evidence";
import { checkRelease } from "../lib/crm/release";
validateRegistry();
const { failures, unused } = checkRelease({
  registry: tags.map((t) => ({ ...t, evidence: evidence[t.slug] })),
  screens: CRM_SCREEN_MAP,
  reference: verifiedScreenOrder,
  approvals,
});
if (unused.length) console.warn("Unreferenced tags", unused);
if (failures.length) {
  console.error("Release blocked\n" + failures.join("\n"));
  process.exitCode = 1;
}
