"use client";
import { useCallback, useEffect, useRef, useState } from "react";
import { Board } from "./Board";
import { CapturePanel } from "./CapturePanel";
import { csrfHeader } from "../../lib/crm/csrf";
import { endpoints, type Snapshot } from "./api";
import { parcels } from "./queue";
import { command, hasOpen, transition, type Command, type Trip } from "./logic/routes";
import type { Capture } from "./types";
class ServiceError extends Error {
  constructor(
    public status: number,
    message: string,
  ) {
    super(message);
  }
}
async function api<T>(name: string, scope = "", body?: unknown, key = ""): Promise<T> {
  const r = await fetch("/api/work/" + name, {
    method: body ? "POST" : "GET",
    credentials: "same-origin",
    cache: "no-store",
    redirect: "error",
    headers: body ? { "Content-Type": "application/json", "X-Visit-Scope": scope, "Idempotency-Key": key, ...csrfHeader() } : {},
    body: body ? JSON.stringify(body) : undefined,
  });
  const data = await r.json().catch(() => null);
  if (!r.ok || !data) throw new ServiceError(r.status, data?.error || "Phiên đã hết hạn hoặc dịch vụ tạm ngừng.");
  return data;
}
const update = (s: Snapshot, r: Trip): Snapshot => ({
  ...s,
  routes: [r, ...s.routes.filter((x) => x.id !== r.id)],
});
const post = (s: Snapshot, c: Command) => api<Trip>(endpoints[c.op.action], s.scope, c, c.key);
function predict(s: Snapshot, c: Command) {
  const previous = s.routes.find((r) => r.id === c.route);
  if (previous?.stops.some((stop) => stop.events.some((e) => e.id === c.key))) return previous;
  return transition(
    previous,
    c,
    s.actor,
    new Date().toISOString(),
    s.routes.some((r) => r.owner === s.actor.id && hasOpen(r)),
    { config: s.config },
  );
}
const exclusive = <T,>(scope: string, fn: () => Promise<T>) =>
  navigator.locks ? navigator.locks.request("work." + scope, fn) : fn();
const until = (s: Snapshot) => Math.min(Date.parse(s.validUntil), Date.now() + s.days * 86400000);
function remember(params: Record<string, string | undefined>) {
  const url = new URL(location.href);
  for (const [name, value] of Object.entries(params)) {
    if (value) url.searchParams.set(name, value);
    else url.searchParams.delete(name);
  }
  history.replaceState(history.state, "", url);
}
const errorText = (e: unknown) =>
  e instanceof ServiceError ? e.message : "Chưa thể kết nối hoặc mở bộ nhớ an toàn. Vui lòng thử lại.";
export function LiveVisits() {
  const [snapshot, set] = useState<Snapshot>(),
    [info, say] = useState("Đang tải tuyến…"),
    [count, pending] = useState(0);
  const [confirmed, agree] = useState(""),
    [conflict, resolve] = useState(""),
    [reason, change] = useState("");
  const lock = useRef(false);
  const sync = useCallback(async (correction = "") => {
    if (lock.current) return;
    lock.current = true;
    try {
      let s = await api<Snapshot>("routes");
      await exclusive(s.scope, async () => {
        const q = await parcels(s.scope, until(s));
        try {
          const items = q.items;
          resolve("");
          if (correction && items.length) {
            const c = items[0],
              op = c.op;
            if (op.action === "in" || op.action === "out") {
              const op2 = { ...op, reason: correction, offline: true };
              const next = {
                ...c,
                key: crypto.randomUUID(),
                version: s.routes.find((r) => r.id === c.route)?.version ?? c.version,
                op: op2,
              };
              predict(s, next);
              items[0] = next;
              await q.save(items);
            }
          }
          while (items.length) {
            try {
              s = update(s, await post(s, items[0]));
              await q.save(items.slice(1));
              items.shift();
            } catch (e) {
              if (e instanceof ServiceError && [401, 403].includes(e.status)) throw e;
              if (e instanceof ServiceError && e.status === 409) resolve(e.message);
              break;
            }
          }
          pending(items.length);
          for (const item of items) {
            try {
              s = update(s, predict(s, item));
            } catch {
              break;
            }
          }
          set(s);
          say("");
          change("");
        } finally {
          q.close();
        }
      });
    } catch (e) {
      if (e instanceof ServiceError && [401, 403].includes(e.status)) {
        set(undefined);
        agree("");
      }
      say(errorText(e));
    } finally {
      lock.current = false;
    }
  }, []);
  useEffect(() => {
    const refresh = () => void sync();
    refresh();
    window.addEventListener("online", refresh);
    return () => window.removeEventListener("online", refresh);
  }, [sync]);
  useEffect(() => {
    if (!snapshot) return;
    const id = setInterval(() => {
      if (Date.parse(snapshot.validUntil) <= Date.now()) {
        set(undefined);
        agree("");
        say("Xác nhận chính sách đã hết hạn.");
      }
    }, 15000);
    return () => clearInterval(id);
  }, [snapshot]);
  async function send(input: Command) {
    const s = snapshot;
    if (!s || lock.current || conflict || Date.parse(s.validUntil) <= Date.now())
      throw Error("Hãy đồng bộ tuyến rồi thử lại.");
    lock.current = true;
    try {
      const c = command.parse(input);
      return await exclusive(s.scope, async () => {
        const q = await parcels(s.scope, until(s));
        try {
          if (count !== q.items.length) throw Error("Có cập nhật ở cửa sổ khác. Hãy đồng bộ lại.");
          if (!count && navigator.onLine) {
            try {
              const next = await post(s, c);
              set(update(s, next));
              return next;
            } catch (e) {
              if (e instanceof ServiceError) {
                if (e.status === 401 || e.status === 403) set(undefined);
                throw e;
              }
            }
          }
          if (c.op.action !== "in" && c.op.action !== "out")
            throw Error("Cần có mạng và gửi hết các lượt ghé trước khi làm việc này.");
          // Retain the exact original request if a response was lost after commit.
          const queued = count || !navigator.onLine ? { ...c, op: { ...c.op, offline: true } } : c;
          const next = predict(s, queued);
          await q.save([...q.items, queued]);
          pending(count + 1);
          set(update(s, next));
          return next;
        } finally {
          q.close();
        }
      });
    } catch (e) {
      if (e instanceof DOMException) throw Error("Chưa lưu được vào bộ nhớ an toàn. Giữ biểu mẫu và thử lại.");
      throw e;
    } finally {
      lock.current = false;
    }
  }
  const query = new URLSearchParams(typeof window === "undefined" ? "" : window.location.search);
  return (
    <div className="vt vt-stack">
      <div className="vt-box vt-stack">
        {info && <span role="status">{info}</span>}
        {snapshot && (
          <>
            <p>{snapshot.notice}</p>
            <small>
              Ảnh và vị trí lưu tối đa {snapshot.days} ngày. Chỉ lấy GPS một lần khi bấm ghi nhận, không theo dõi
              liên tục hay tính chấm công. Bản chờ gửi được mã hóa trên thiết bị.
            </small>
            {confirmed !== snapshot.scope && (
              <button type="button" onClick={() => agree(snapshot.scope)}>
                Đã đọc thông báo · Mở đi tuyến
              </button>
            )}
          </>
        )}
        {count > 0 && (
          <strong role="status">
            Còn {count} lượt ghi chờ gửi trên thiết bị này. Chưa tính vào báo cáo chính thức.
          </strong>
        )}
        {conflict && (
          <>
            <p role="alert">{conflict}</p>
            <label>
              Giải trình sau khi đối chiếu tuyến
              <input maxLength={240} value={reason} onChange={(e) => change(e.target.value)} />
            </label>
            <button disabled={!reason.trim()} onClick={() => sync(reason.trim())}>
              Gửi lại lượt đầu kèm giải trình
            </button>
          </>
        )}
        <button type="button" onClick={() => sync()}>
          Đồng bộ tuyến
        </button>
      </div>
      {snapshot && confirmed === snapshot.scope && (
        <Board
          key={snapshot.scope}
          {...snapshot}
          defaultPage={query.get("vt") || (snapshot.actor.leader ? "track" : "today")}
          onNavigate={(_, vt) => remember({ vt })}
          daily={{
            view: query.get("dview") ?? "",
            metric: query.get("dmetric") ?? "",
            person: query.get("dperson") ?? "",
            area: query.get("darea") ?? "",
          }}
          onDaily={({ view, metric, person, area }) =>
            remember({ dview: view, dmetric: metric, dperson: person, darea: area })
          }
          refresh={() => sync()}
          CapturePanel={CapturePanel}
          send={send}
          reveal={(route, key, reason, positionOnly) =>
            api<Capture>("visit.open", snapshot.scope, { route, key, reason, positionOnly })
          }
        />
      )}
    </div>
  );
}
