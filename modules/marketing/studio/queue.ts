import { z } from "zod";
import { attempt, health, variant } from "./mail";
// A closed, deterministic transport for trials. The campaign and contact ids are synthetic.
const result = z.enum(["success", "temporary", "bounce", "spam"]);
export const queueSchema = z.strictObject({
  id: z.string().max(80),
  rate: z.int().positive(),
  cap: z.int().min(1).max(3),
  start: z.int(),
  end: z.int(),
  stopped: z.boolean(),
  nextAt: z.number(),
  jobs: z.array(
    z.strictObject({
      contact: z.string(),
      state: z.enum(["waiting", "accepted", "blocked", "failed"]),
      response: result,
      due: z.number(),
      tries: z.int().nonnegative(),
      consent: z.boolean(),
    }),
  ),
  receipts: z.array(
    z.strictObject({
      campaign: z.string(),
      contact: z.string(),
      step: z.string(),
      at: z.number(),
    }),
  ),
  stats: z.strictObject({ attempted: z.int(), bounce: z.int(), spam: z.int() }),
});
export type TrialQueue = z.infer<typeof queueSchema>;
export function prepare(
  id: string,
  count: number,
  rate: number,
  cap: number,
  start: number,
  end: number,
  at: number,
): TrialQueue {
  if (
    !Number.isSafeInteger(count) ||
    count < 1 ||
    count > 12000 ||
    rate <= 0 ||
    cap < 1 ||
    cap > 3 ||
    start < 0 ||
    start >= end ||
    end > 24
  )
    throw Error("Kiểm tra quy mô từ 1 đến 12.000 và khung gửi.");
  return {
    id,
    start,
    end,
    rate,
    cap,
    stopped: false,
    nextAt: at,
    receipts: [],
    stats: { attempted: 0, bounce: 0, spam: 0 },
    jobs: Array.from({ length: count }, (_, index) => ({
      contact: "sample-" + index,
      state: "waiting",
      response: "success",
      due: at,
      tries: 0,
      consent: true,
    })),
  };
}
export function tick(q: TrialQueue, now: number, batch = 50) {
  if (q.stopped || now < q.nextAt) return;
  const period = 3600000 / q.rate;
  const who = new Map<string, TrialQueue["receipts"]>();
  for (const r of q.receipts) {
    const bucket = who.get(r.contact) ?? [];
    bucket.push(r);
    who.set(r.contact, bucket);
  }
  for (const job of q.jobs) {
    if (q.stopped || batch <= 0 || now < q.nextAt) break;
    if (job.state !== "waiting" || job.due > now) continue;
    const at = Math.max(q.nextAt, job.due);
    const local = new Date(at + 7 * 3600000),
      h = local.getUTCHours();
    if (h < q.start || h >= q.end) {
      local.setUTCHours(q.start + (h >= q.end ? 24 : 0), 0, 0, 0);
      q.nextAt = local.getTime() - 7 * 3600000;
      break;
    }
    const history = who.get(job.contact) ?? [];
    const outcome = attempt(
      {
        contact: job.contact,
        campaign: q.id,
        step: "1",
        start: q.start,
        end: q.end,
        cap: q.cap,
        consent: job.consent,
        blocked: false,
        stop: q.stopped,
      },
      history,
      at,
    );
    if (outcome === "wait") {
      job.due = at + 60000;
      continue;
    }
    if (outcome !== "accepted") {
      job.state = outcome === "duplicate" ? "accepted" : "blocked";
      continue;
    }
    batch--;
    q.nextAt = at + period;
    job.tries++;
    if (job.response === "temporary") {
      history.pop();
      if (job.tries > 3) job.state = "failed";
      else job.due = at + 60000 * 2 ** (job.tries - 1);
      continue;
    }
    q.stats.attempted++;
    if (job.response === "bounce") {
      q.stats.bounce++;
      job.state = "blocked";
      history.pop();
    } else {
      if (job.response === "spam") q.stats.spam++;
      job.state = "accepted";
      who.set(job.contact, history);
      q.receipts.push(history[history.length - 1]);
    }
    if (health(q.stats.attempted, q.stats.bounce, q.stats.spam))
      q.stopped = true;
  }
}
export function experiment(
  q: TrialQueue,
  clicks: ReadonlySet<string>,
  now: number,
) {
  let a = 0,
    b = 0,
    x = 0,
    y = 0;
  const pilot = q.receipts.filter(
    (r) => variant(r.campaign, r.contact) !== "winner",
  );
  for (const r of pilot) {
    if (variant(r.campaign, r.contact) === "A") {
      a++;
      if (clicks.has(r.contact)) x++;
    } else {
      b++;
      if (clicks.has(r.contact)) y++;
    }
  }
  const mature =
    pilot.length > 0 &&
    now - Math.max(...pilot.map((r) => r.at)) >= 4 * 3600000;
  return {
    a,
    b,
    x,
    y,
    winner: !mature ? "Chờ 4 giờ" : a && b && y / b > x / a ? "B" : "A",
    tie: !a || !b || x * b === y * a,
  };
}
