import { randomUUID } from "node:crypto";
import type { Pool } from "pg";
import { z } from "zod";
import { schema } from "../../logic/model";
import { targets } from "../../logic/people-data";
import { envelope, validAck, type Envelope } from "../../logic/handoff";
import { open, packBook } from "./people";
type Mode = "send" | "check";
type Channel = {
  active: boolean;
  exchange: (
    mode: Mode,
    payload: Envelope,
    signal: AbortSignal,
  ) => Promise<unknown>;
};
type Services = {
  pool: Pool;
  key: Buffer;
  now: () => string;
  session: () => Promise<{ actor: string; tenant: string } | null>;
  channels: Partial<Record<Envelope["target"], Channel>>;
  allowed: (
    tenant: string,
    actor: string,
    target: Envelope["target"],
    mode: Mode,
  ) => Promise<boolean>;
};
const input = z.strictObject({
  mode: z.enum(["send", "check"]),
  target: z.enum(targets),
  code: z.number().int().positive(),
  version: z.number().int().nonnegative(),
});
const fail = (error: string) => ({ ok: false as const, error });
// Chốt ý định trong giao dịch trước khi liên lạc. Khi chưa rõ kết quả chỉ tra biên nhận.
export async function relayPeople(s: Services | undefined, body: unknown) {
  if (!s || s.key?.length !== 32) return fail("DISABLED");
  const args = input.safeParse(body);
  if (!args.success) return fail("INVALID_INPUT");
  const { code, target, mode, version } = args.data;
  try {
    const user = await s.session();
    if (!user?.actor || !user.tenant) return fail("FORBIDDEN");
    const { tenant, actor } = user;
    const channel = s.channels[target];
    const permitted = async () =>
      channel?.active === true &&
      (await s.allowed(tenant, actor, target, mode));
    if (!channel?.active) return fail("DISABLED");
    if (!(await permitted())) return fail("FORBIDDEN");
    async function transaction(
      services: Services,
      answer?: { sent: Envelope; receipt: string },
    ) {
      const c = await services.pool.connect();
      try {
        await c.query("BEGIN");
        const reject = async (reason: string) => {
          await c.query("ROLLBACK");
          return fail(reason);
        };
        await c.query("select set_config('app.tenant',$1,true)", [tenant]);
        const {
          rows: [row],
        } = await c.query<{
          payload: Buffer;
          version: number;
          request: string;
        }>(
          "select b.version,b.payload,o.request from people_book b join people_outbox o on b.tenant=o.tenant where b.tenant=$1 and o.code=$2 and o.target=$3 for update of b",
          [tenant, code, target],
        );
        if (!row) return await reject("NOT_FOUND");
        const book = schema.parse(
          JSON.parse(
            open(services.key, tenant + "/people", row.payload).toString(
              "utf8",
            ),
          ),
        );
        const d = book.directory,
          packet = d?.packets?.find(
            (p) => p.code === code && p.target === target,
          );
        if (!d || !packet || book.rev !== row.version)
          return await reject("STATE_CONFLICT");
        if (!(await permitted())) return await reject("FORBIDDEN");
        if (packet.status === "Đã nhận") {
          await c.query("COMMIT");
          return {
            ok: true as const,
            version: book.rev,
            finished: true as const,
          };
        }
        const payload = envelope(tenant, row.request, packet);
        if (!answer && row.version !== version)
          return await reject("VERSION_CONFLICT");
        if (!answer && mode === "send") {
          if (packet.status !== "Chờ gửi")
            return await reject("CHECK_REQUIRED");
          packet.status = "Chờ đối chiếu";
          packet.tries++;
        } else {
          if (packet.status !== "Chờ đối chiếu")
            return await reject("STATE_CONFLICT");
          if (answer) {
            if (
              answer.sent.reference !== payload.reference ||
              answer.sent.employee !== payload.employee
            )
              return await reject("STATE_CONFLICT");
            packet.receipt = answer.receipt;
            packet.status = "Đã nhận";
          }
        }
        const now = services.now();
        const action = answer
          ? "Xác nhận biên nhận"
          : mode === "send"
            ? "Yêu cầu đối chiếu"
            : "Tra cứu biên nhận";
        d.events.unshift({
          id: packet.id,
          at: now,
          actor: "Nhân sự",
          action,
          details: target + " · " + code,
        });
        book.rev++;
        delete d.undoUpdate;
        await c.query(
          "update people_book set version=$2,payload=$3 where tenant=$1",
          [tenant, book.rev, packBook(services.key, tenant, book)],
        );
        await c.query(
          "insert into people_audit(tenant,request,actor,action,at_time) values($1,$2,$3,$4,$5)",
          [tenant, randomUUID(), actor, action + " · " + code, now],
        );
        await c.query("COMMIT");
        return {
          ok: true as const,
          version: book.rev,
          finished: !!answer,
          payload,
        };
      } catch {
        await c.query("ROLLBACK");
        return fail("UPSTREAM_DOWN");
      } finally {
        c.release();
      }
    }
    const start = await transaction(s);
    if (!start.ok) return start;
    if (start.finished)
      return { ok: true as const, version: start.version, finished: true };
    if (!start.payload || !(await permitted())) return fail("FORBIDDEN");
    const sent = start.payload;
    const signal = AbortSignal.timeout(10000);
    let response: unknown;
    try {
      response = await Promise.race([
        channel.exchange(mode, { ...sent }, signal),
        new Promise<never>((_, reject) =>
          signal.addEventListener("abort", () => reject(Error()), {
            once: true,
          }),
        ),
      ]);
    } catch {
      return fail("CHECK_REQUIRED");
    }
    const receipt = validAck(sent, response);
    if (!receipt) return fail("CHECK_REQUIRED");
    const saved = await transaction(s, { sent, receipt });
    return saved.ok
      ? { ok: true as const, version: saved.version, finished: true }
      : saved;
  } catch {
    return fail("UPSTREAM_DOWN");
  }
}
