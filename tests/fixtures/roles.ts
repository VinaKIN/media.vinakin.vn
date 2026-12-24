// Synthetic test grants only. No menu, source or production config imports.
export function fixtureGrants(role: string) {
  const grants: [string, string][] = [];
  const add = (resources: string[], ops: string[]) => {
    for (const r of resources) for (const op of ops) grants.push([r, op]);
  };
  const partner = role === "dealer";
  add(
    ["customer", "contact", "deal", "activity", "quote", "order"],
    partner ? ["read"] : ["read", "create", "update"],
  );
  add(["product", "category", "pricing"], ["read"]);
  if (!partner) {
    add(["report"], ["read"]);
    add(["project"], ["read", role === "sale" ? "protect" : "transfer"]);
  }
  return grants;
}
