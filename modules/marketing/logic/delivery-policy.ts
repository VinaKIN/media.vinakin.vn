import { z } from "zod";

// Trusted inputs read in the worker transaction only. Never take these flags
// from the browser. Persist the same UUID across the outbox and provider retries.
const id = z.uuid();
const channel = z.enum(["email", "zns", "sms", "zalo-oa"]);
export const intent = z.strictObject({
  key: id,
  tenant: id,
  recipient: id,
  channel,
  brand: id,
  template: id,
  revision: z.int().positive(),
  purpose: z.enum(["dealer_notice", "marketing"]),
  due: z.int().positive(),
  expires: z.int().positive(),
});
const evidence = z.strictObject({
  tenant: id,
  recipient: id,
  channel,
  brand: id,
  template: id,
  revision: z.int().positive(),
  purpose: z.enum(["dealer_notice", "marketing"]),
  proof: id,
  validUntil: z.int().positive(),
  approved: z.boolean(),
  revoked: z.boolean(),
  enabled: z.boolean(),
  stopped: z.boolean(),
  verifiedSender: z.boolean(),
  memberActive: z.boolean(),
  canSend: z.boolean(),
  templateUntil: z.int().positive(),
});
export type Intent = z.infer<typeof intent>;
export function checkDelivery(value: unknown, authority: unknown, at: number) {
  const one = intent.safeParse(value),
    two = evidence.safeParse(authority);
  if (!one.success || !two.success || !Number.isSafeInteger(at))
    return "missing";
  const c = one.data,
    a = two.data;
  if (
    !a.memberActive ||
    !a.canSend ||
    c.tenant !== a.tenant ||
    c.recipient !== a.recipient ||
    c.brand !== a.brand ||
    c.channel !== a.channel ||
    c.purpose !== a.purpose
  )
    return "forbidden";
  if (
    c.template !== a.template ||
    c.revision !== a.revision ||
    !a.approved ||
    a.templateUntil <= at
  )
    return "template";
  if (a.revoked || a.stopped || a.validUntil <= at) return "withdrawn";
  if (!a.enabled || !a.verifiedSender) return "disabled";
  if (c.expires <= at || c.expires <= c.due) return "expired";
  if (c.due > at) return "scheduled";
  return "eligible";
}

export type DeliveryPort = {
  // Application adapter must fetch current evidence in authenticated tenant scope.
  evidence: (intent: Intent) => Promise<unknown>;
  // Resolve recipient address and content server side, never in the job envelope.
  deliver: (intent: Intent) => Promise<"accepted" | "rejected" | "unknown">;
};
export async function attemptDelivery(
  value: unknown,
  port: DeliveryPort | undefined,
  clock: () => number,
) {
  const parsed = intent.safeParse(value);
  if (!port || !parsed.success) return "disabled";
  const job = parsed.data;
  const current = await port.evidence(job);
  const status = checkDelivery(job, current, clock());
  if (status !== "eligible") return status;
  try {
    const ack = await port.deliver(job);
    if (ack === "accepted" || ack === "rejected") return ack;
  } catch {
    /* An ambiguous result requires reconciliation before another attempt. */
  }
  return "reconcile";
}
