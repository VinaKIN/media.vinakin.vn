import { z } from "zod";
import {
  accounts,
  type Choice,
} from "../../modules/settings/logic/preview-identity";
import { menu, type Layout } from "./layout";

export const accountKey = "vinakin.preview.v5";
export function operatorAllowed(raw: string | null, who: Choice) {
  if (who.actor !== "admin") return false;
  if (raw === null) return who.id === accounts.admin[0];
  try {
    const snapshot = JSON.parse(raw);
    const entry = snapshot.db.acPeople[who.id];
    return (
      snapshot.schema === 5 &&
      entry?.id === who.id &&
      !entry.locked &&
      (!entry.first || !!entry.first.verified) &&
      snapshot.db.acRoles[entry.role]?.base === "admin"
    );
  } catch {
    return false;
  }
}
const profile = z.object({
  schema: z.literal(5),
  actor: z.string(),
  account: z.object({
    id: z.string(),
    role: z.string(),
    active: z.literal(true),
    until: z.string().nullish(),
    apps: z.array(z.string()),
    items: z.array(z.object({ ops: z.string() })),
    features: z.array(z.array(z.unknown())),
    routes: z.array(
      z.object({
        code: z.string().regex(/^[A-Z][A-Z0-9_-]{1,29}$/),
        order: z.number(),
        state: z.string(),
        tabs: z.array(z.object({ i: z.number().int().nonnegative() })),
      }),
    ),
  }),
  db: z.object({ acPeople: z.record(z.string(), z.unknown()) }),
});
const person = z.object({
  id: z.string(),
  locked: z.boolean().optional(),
  first: z.object({ verified: z.union([z.boolean(), z.number()]) }).optional(),
});
const built: Record<string, string> = {
  CRM: "business",
  MARKETING: "marketing",
  "CHAM-CONG": "hr",
  LUONG: "payroll",
  CHAT: "chat",
  "THIET-LAP": "settings",
  WORKFLOW: "workflow",
  "NHAN-SU": "people",
};
// Read only the active profile's menu metadata. Each destination rechecks its own rights.
export function customTables(
  raw: string | null,
  who: Choice | null,
  layout: Layout,
  today: string,
) {
  if (!who || !raw) return [];
  try {
    const { actor, account: p, db } = profile.parse(JSON.parse(raw));
    if (
      actor !== who.id ||
      p.id !== who.id ||
      p.role !== accounts[who.actor][1] ||
      (p.until && p.until < today)
    )
      return [];
    const user = person.parse(db.acPeople[who.id]);
    if (
      user.locked ||
      user.id !== who.id ||
      (user.first && !user.first.verified)
    )
      return [];
    return p.routes
      .flatMap((route, a) => {
        if (
          route.state !== "active" ||
          !p.apps[a] ||
          menu(layout, built[route.code])?.hidden
        )
          return [];
        const readable = route.tabs.some(
          ({ i }) =>
            p.features[i]?.[0] === a && /[01]/.test(p.items[i]?.ops ?? ""),
        );
        return readable
          ? [{ title: p.apps[a], order: route.order, code: route.code }]
          : [];
      })
      .sort((a, b) => a.order - b.order);
  } catch {
    return [];
  }
}
