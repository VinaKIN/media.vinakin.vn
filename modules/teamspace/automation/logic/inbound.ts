import {
  eventData,
  execute,
  eventKey,
  validate,
  type Definition,
  type Payload,
} from "./engine";
import { z } from "zod";

// A transport is supplied by the trusted host, never by the incoming payload.
type Result = { status: number; message: string };
export interface Connector {
  listEvents(): string[];
  listActions(): string[];
  getFieldSchema(): string[];
  testConnection(): Promise<boolean>;
  execute(
    event: Payload,
    body: string,
    id: string,
    signal: AbortSignal,
  ): Promise<Result>;
}
const request = z
  .object({
    id: z
      .string()
      .trim()
      .regex(/^[A-Za-z0-9_-]{1,60}$/),
    data: eventData,
  })
  .strict();
export type Published = {
  flow: number;
  version: number;
  definition: Definition;
  active: boolean;
};
export type Principal = { organization: string; allowedFlows: number[] };
export type Receipt = {
  id: string;
  version: number;
  steps: { index: number; attempts: number; state: string }[];
  status: "ok" | "rejected" | "skipped" | "failed" | "stopped";
};
export function createReceiver(
  connector: Connector,
  delay: (ms: number) => Promise<void>,
  timeout = 3000,
) {
  const pending = new Map<string, Promise<Receipt>>(),
    active = new Map<string, AbortController>();
  function identifier(who: Principal | null, flow: number, code: string) {
    if (!who?.organization || !who.allowedFlows.includes(flow))
      throw Error("Không được nhận sự kiện.");
    return JSON.stringify([who.organization, eventKey(flow, code)]);
  }
  function stop(who: Principal | null, flow: number, code: string) {
    const key = identifier(who, flow, code);
    if (!active.has(key)) return false;
    active.get(key)!.abort();
    return true;
  }
  function receive(who: Principal | null, published: Published, body: unknown) {
    identifier(who, published.flow, "CHECK");
    const event = request.parse(body);
    const key = identifier(who, published.flow, event.id);
    if (pending.has(key)) return pending.get(key)!;
    const snapshot = structuredClone(published);
    if (
      !snapshot.active ||
      snapshot.definition.app !== 5 ||
      validate(snapshot.definition)
    )
      throw Error("Luồng chưa tiếp nhận Webhook.");
    const controller = new AbortController();
    active.set(key, controller);
    const work = Promise.resolve()
      .then(async (): Promise<Receipt> => {
        const run: Receipt = {
          id: event.id,
          version: snapshot.version,
          steps: [],
          status: "ok",
        };
        const plan = execute(snapshot.definition, event.data);
        if (plan.st === 2) return { ...run, status: "skipped" };
        if (plan.st === 1) return { ...run, status: "rejected" };
        for (const item of plan.out) {
          const step = { index: item.index, attempts: 0, state: "waiting" };
          run.steps.push(step);
          if (controller.signal.aborted) return { ...run, status: "stopped" };
          if (snapshot.definition.steps[item.index].a !== 5) {
            step.state = "simulated";
            step.attempts = 1;
            continue;
          }
          for (let attempt = 0; attempt <= 3; attempt++) {
            if (controller.signal.aborted) return { ...run, status: "stopped" };
            const signal = AbortSignal.any([
              controller.signal,
              AbortSignal.timeout(timeout),
            ]);
            step.attempts++;
            let response: Result;
            try {
              response = await connector.execute(
                event.data,
                item.body,
                JSON.stringify([key, item.index]),
                signal,
              );
            } catch {
              // Unknown delivery results need reconciliation, never a blind resend.
              step.state = "unknown";
              return {
                ...run,
                status: controller.signal.aborted ? "stopped" : "failed",
              };
            }
            if (controller.signal.aborted) {
              step.state = "unknown";
              return { ...run, status: "stopped" };
            }
            if (response.status >= 200 && response.status < 300) {
              step.state = "ok";
              break;
            }
            if (![429, 503].includes(response.status) || attempt === 3) {
              step.state = "failed";
              return { ...run, status: "failed" };
            }
            await delay(500 * 2 ** attempt);
          }
        }
        return run;
      })
      .finally(() => {
        active.delete(key);
      });
    pending.set(key, work);
    return work;
  }
  return { receive, stop };
}
