// Reviewed source references only. No environment or fixture override.
import type { Slug } from "./crm-tags.config";
export const evidence: Partial<Record<Slug, string>> = {};
export const approvals: Partial<
  Record<
    | "policy"
    | "admin"
    | "team"
    | "leader"
    | "idp"
    | "kms"
    | "infrastructure"
    | "screenSource",
    string
  >
> = {};
