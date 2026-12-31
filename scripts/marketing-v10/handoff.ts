import { z } from "zod";
import { sharedSeat } from "../../shared/shell/marketing-data";
import { norm } from "./ui/imports/logic";
const room = z.object({ state: z.object({ leads: z.array(z.unknown()) }) });
const row = z.object({
  id: z.string().regex(/^(NK|SL|TN)-\d+$/),
  name: z.string(),
  brand: z.string(),
  stage: z.int().min(4).max(6),
  owner: z.string().min(1),
  interest: z.string(),
  region: z.string(),
  intake: z.object({ email: z.string(), phone: z.string() }).optional(),
});
export function handoffs(data: unknown, role: string, query: string) {
  const seat = sharedSeat(role);
  if (!seat || !data) return [];
  const byId = new Map<string, z.infer<typeof row>>();
  const term = norm(query);
  for (const raw of room.parse(data).state.leads) {
    const result = row.safeParse(raw);
    if (!result.success) continue;
    const x = result.data;
    if (seat !== "Giám đốc" && x.owner !== seat) continue;
    const label = [
      x.name,
      x.id,
      x.brand,
      x.region,
      x.interest,
      x.owner,
      x.intake?.email,
      x.intake?.phone,
    ].join(" ");
    if (term && !norm(label).includes(term)) continue;
    byId.set(x.id, x);
  }
  return [...byId.values()].map(
    ({ id, name, brand, interest, owner, stage }) => ({
      id,
      name,
      brand,
      interest,
      owner,
      stage,
    }),
  );
}
