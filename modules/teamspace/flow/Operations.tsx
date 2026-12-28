import { useEffect, useState, useRef, useCallback } from "react";
import {
  Bell,
  Clock3,
  History,
  Users,
  ArrowRight,
  ShieldCheck,
} from "lucide-react";
import { Field, Empty, money, Pill, read, useDesk } from "./shared";
import { Designer } from "./Designer";
import {
  execute,
  assignees,
  currentNode,
  forUser,
  roomSchema,
  people,
  identities,
  lanes,
  seedRoom,
  pathFor,
  dueAt,
  hour,
  type Command,
  type Room,
  type Person,
  type Route,
  type Ticket,
} from "./logic/process";
type Session = { id: string; csrf: string; who: Person };
const localKey = "vk.workflow.study.2",
  seatKey = "vk.workflow.seat.2";
type State = { state: Room; who: Person };
export type Controls = {
  room: Room;
  who: Person;
  busy: boolean;
  run: (cmd: Command) => Promise<boolean>;
  go: (tab: string) => void;
};
const stamp = (n: number) =>
  new Date(n).toLocaleString("vi-VN", {
    dateStyle: "short",
    timeStyle: "short",
    timeZone: "Asia/Ho_Chi_Minh",
  });
async function request(path: string, body: unknown = {}, seat?: Session) {
  const res = await fetch("/wf/" + path, {
    method: "POST",
    cache: "no-store",
    headers: {
      "content-type": "application/json",
      "x-vk-preview": "workflow",
      "idempotency-key": crypto.randomUUID(),
      "x-vk-session": seat?.id ?? "",
      "x-vk-csrf": seat?.csrf ?? "",
    },
    body: JSON.stringify(body),
    signal: AbortSignal.timeout(12000),
  });
  const data = await res.json();
  if (!res.ok) throw Error(data.error || "Kiểm tra lại máy thử.");
  return data;
}
function loadRoom() {
  const str = localStorage.getItem(localKey);
  if (str) return roomSchema.parse(JSON.parse(str));
  const s = seedRoom(Date.now());
  localStorage.setItem(localKey, JSON.stringify(s));
  return s;
}
export function Operations() {
  const { v, nav } = useDesk();
  const active = v.tab === "design";
  const [online] = useState(
    () =>
      typeof window !== "undefined" &&
      window.location.protocol === "http:" &&
      document.querySelector<HTMLMetaElement>('meta[name="vk-workflow-room"]')
        ?.content === window.location.host,
  );
  const [state, show] = useState<State | null>(null),
    [error, fail] = useState(""),
    [note, say] = useState(""),
    [busy, wait] = useState(false);
  const seat = useRef<Session | null>(null),
    pending = useRef(false),
    revision = useRef(0);
  const go = (tab: string) =>
    nav({ tab, view: "", unit: "", metric: "", q: "" });
  function report(e: unknown) {
    fail(
      e instanceof Error && e.name === "Error"
        ? e.message
        : "Không tải được dữ liệu thử. Kiểm tra máy chủ hoặc quyền lưu trên máy.",
    );
  }
  const login = useCallback(
    async (who: Person) => {
      const token = ++revision.current;
      fail("");
      say("");
      show(null);
      if (online) {
        const { cards } = (await request("cards")) as {
          cards: { who: Person; code: string }[];
        };
        const selected = cards.find((x) => x.who === who);
        if (!selected) throw Error("Chưa có tài khoản mẫu.");
        const next: Session = await request("login", { code: selected.code });
        if (seat.current)
          await request("logout", {}, seat.current).catch(() => {});
        seat.current = next;
        sessionStorage.setItem(seatKey, JSON.stringify(next));
        const data: State = await request("state", {}, next);
        if (token === revision.current) show(data);
      } else {
        sessionStorage.setItem(seatKey, who);
        show({ state: forUser(loadRoom(), who), who });
      }
    },
    [online],
  );
  useEffect(() => {
    let alive = true;
    const init = async () => {
      const old = sessionStorage.getItem(seatKey);
      if (online && old) {
        const current = JSON.parse(old) as Session;
        seat.current = current;
        try {
          const data: State = await request("state", {}, current);
          if (alive) show(data);
          return;
        } catch {
          if (!alive) return;
          seat.current = null;
          sessionStorage.removeItem(seatKey);
          throw Error("Phiên nhóm đã hết. Chọn vào lại bằng tài khoản mẫu.");
        }
      }
      await login(
        !online && identities.includes(old as Person)
          ? (old as Person)
          : "manager",
      );
    };
    init().catch(report);
    return () => {
      alive = false;
    };
  }, [online, login]);
  const who = state?.who;
  useEffect(() => {
    if (!who) return;
    let alive = true;
    const refresh = async () => {
      if (pending.current) return;
      const seq = revision.current;
      try {
        const data: State = online
          ? await request("state", {}, seat.current!)
          : { who, state: forUser(loadRoom(), who) };
        if (alive && seq === revision.current)
          show((old) =>
            old && old.who === who && data.state.rev > old.state.rev
              ? data
              : old,
          );
      } catch (e) {
        if (alive) report(e);
      }
    };
    const timer = setInterval(refresh, 5000);
    window.addEventListener("storage", refresh);
    return () => {
      alive = false;
      clearInterval(timer);
      window.removeEventListener("storage", refresh);
    };
  }, [online, who]);
  async function run(action: Command) {
    if (!state || pending.current) return false;
    wait(true);
    pending.current = true;
    revision.current++;
    fail("");
    say("");
    try {
      const version = state.state.rev;
      if (online) {
        const data: State = await request(
          "command",
          { version, action },
          seat.current!,
        );
        show(data);
      } else {
        const commit = () => {
          const next = execute(
            loadRoom(),
            action,
            state.who,
            version,
            Date.now(),
          );
          localStorage.setItem(localKey, JSON.stringify(next));
          show({ who: state.who, state: forUser(next, state.who) });
        };
        if (navigator.locks) await navigator.locks.request(localKey, commit);
        else commit();
      }
      say(
        action.kind === "draft"
          ? "Đã lưu nháp"
          : action.kind === "publish"
            ? "Đã áp dụng cho phiếu mới"
            : action.kind === "tick"
              ? "Đã kiểm tra hạn xử lý"
              : "Đã ghi vào sổ thử",
      );
      return true;
    } catch (e) {
      report(e);
      return false;
    } finally {
      pending.current = false;
      wait(false);
    }
  }
  if (!state)
    return (
      <div role="status" className="wf-card">
        {error || "Đang mở không gian thử…"}
        {error && (
          <button
            className="ts-btn"
            onClick={() => login("manager").catch(report)}
          >
            Vào lại
          </button>
        )}
      </div>
    );
  const room = state.state;
  const controls = { room, who: state.who, busy, run, go };
  return (
    <>
      <section className="wf-card xp-seat">
        <div className="ts-between">
          <div>
            <h3>
              <Users size={17} />
              {online ? "Phòng thử dùng chung" : "Thử riêng trên trình duyệt"}
            </h3>
            <small>
              {online
                ? "Phiên mẫu riêng theo thẻ · Đồng bộ mỗi 5 giây"
                : "Lưu trên máy · Đồng hồ chạy khi bấm kiểm tra"}
            </small>
          </div>
          <label className="ts-row">
            Tài khoản mẫu
            <select
              className="ts-select"
              value={state.who}
              disabled={busy}
              onChange={(e) => login(e.target.value as Person).catch(report)}
            >
              {identities.map((x) => (
                <option key={x} value={x}>
                  {people[x]}
                </option>
              ))}
            </select>
          </label>
          <button
            className="ts-btn ts-main"
            onClick={() => go(active ? "runs" : "design")}
          >
            {active ? "Phiếu vận hành" : "Thiết kế quy trình"}
            <ArrowRight size={15} />
          </button>
        </div>
        <small>
          Tài khoản thử chỉ dùng bên trong phòng này. Không ghi vào doanh số,
          kho hoặc chứng từ thật.{" "}
          {online && (
            <a href="?tab=runs" target="_blank" rel="noopener noreferrer">
              Mở phiên thử thứ hai ↗
            </a>
          )}
        </small>
      </section>
      {(error || note) && (
        <div className="xp-feedback" role={error ? "alert" : "status"}>
          <span>{error || note}</span>
          <button
            className="wf-link"
            onClick={() => {
              say("");
              fail("");
            }}
          >
            Đóng
          </button>
        </div>
      )}
      {active ? (
        state.who === "manager" ? (
          <Designer {...controls} />
        ) : (
          <Empty>
            Chỉ Quản lý được thiết kế và áp dụng quy trình. Chuyển sang Phiếu
            vận hành để xem việc của bạn.
          </Empty>
        )
      ) : (
        <Runs key={state.who} {...controls} />
      )}
    </>
  );
}
function NewTicket({
  room,
  run,
  busy,
  done,
}: Controls & { done: (id: string) => void }) {
  const { s } = useDesk();
  const d = room.versions.at(-1)!;
  const [branch, select] = useState<Route>("stock"),
    [source, choose] = useState("");
  const order = s.orders.find((o) => o.id === source);
  return (
    <form
      className="wf-card xp-form"
      onSubmit={async (e) => {
        e.preventDefault();
        const f = new FormData(e.currentTarget),
          answers: Record<string, string> = {};
        for (const field of d.fields)
          if (field.branch === "all" || field.branch === branch)
            answers[field.id] = read(f, "answer-" + field.id);
        if (
          await run({
            kind: "create",
            data: {
              title: read(f, "title"),
              doc: read(f, "doc"),
              qty: Number(f.get("qty")),
              amount: Number(f.get("amount")),
              route: branch,
              answers,
            },
          })
        )
          done("PX-" + String(room.tickets.length + 1).padStart(3, "0"));
      }}
    >
      <h3>
        {d.name} · v{room.versions.length}
      </h3>
      <Field label="Điền từ đơn mẫu (tùy chọn)">
        <select value={source} onChange={(e) => choose(e.target.value)}>
          <option value="">Nhập thủ công</option>
          {s.orders
            .filter((o) => o.stage !== "done" && o.stage !== "failed")
            .map((o) => (
              <option key={o.id} value={o.id}>
                {o.id} · {o.name}
              </option>
            ))}
        </select>
      </Field>
      <div className="wf-two" key={source}>
        <Field label="Mã đơn">
          <input name="doc" defaultValue={order?.id} required maxLength={96} />
        </Field>
        <Field label="Tên phiếu">
          <input
            name="title"
            defaultValue={order?.name}
            required
            maxLength={96}
          />
        </Field>
        <Field label="Số lượng">
          <input
            name="qty"
            type="number"
            min={1}
            required
            defaultValue={order?.qty ?? 1}
          />
        </Field>
        <Field label="Giá trị gồm VAT (đ)">
          <input
            name="amount"
            type="number"
            required
            min={1}
            defaultValue={order?.total}
          />
        </Field>
        <Field label="Nguồn hàng">
          <select
            value={branch}
            onChange={(e) => select(e.target.value as Route)}
          >
            <option value="stock">Có sẵn</option>
            <option value="factory">Đặt nhà máy</option>
          </select>
        </Field>
        {d.fields
          .filter((f) => f.branch === "all" || f.branch === branch)
          .map((f) => (
            <Field key={f.id} label={f.label + (f.required ? " *" : "")}>
              <input
                name={"answer-" + f.id}
                type={f.type}
                defaultValue={f.id === "quote" ? order?.quote : ""}
                required={f.required}
                min={f.type === "number" ? 0 : undefined}
                maxLength={160}
              />
            </Field>
          ))}
      </div>
      <div className="ts-row">
        <button className="ts-btn ts-main" disabled={busy}>
          Gửi phiếu
        </button>
        <button className="ts-btn" type="button" onClick={() => done("")}>
          Quay lại
        </button>
      </div>
    </form>
  );
}
function TicketCard({ t, room, who, busy, run }: Controls & { t: Ticket }) {
  const node = currentNode(room, t),
    mine = assignees(room, t).includes(who),
    d = room.versions[t.version - 1];
  const back = t.state === "returned",
    delivery = node.id === "deliver",
    done = t.state === "done";
  const [reject, set] = useState(false);

  return (
    <section className="wf-card xp-form">
      <div className="ts-between">
        <h3>
          {t.id} · {t.title}
        </h3>
        <Pill>
          {lanes[t.route]} · v{t.version}
        </Pill>
      </div>
      <small>
        {t.doc} · {money(t.amount)} · Đã giao {t.delivered}/{t.qty}
      </small>
      <div className="xp-path">
        {pathFor(d, t.route).map((n, i) => (
          <span
            key={n.id}
            className={
              i === t.index && !done
                ? "active"
                : i < t.index || done
                  ? "done"
                  : ""
            }
          >
            {i < t.index || done ? "✓ " : ""}
            {n.label}
          </span>
        ))}
      </div>
      <div className="xp-route">
        {done ? (
          <b>Đã hoàn tất · {stamp(t.posted!)}</b>
        ) : (
          <>
            <b>{back ? "Bổ sung hồ sơ" : node.label}</b>
            <p>
              Đang chờ{" "}
              {assignees(room, t)
                .map((x) => people[x])
                .join(" và ")}
            </p>
            {!back && <small>Hạn mẫu · {stamp(dueAt(room, t))}</small>}
            {t.signed.length > 0 && (
              <p>Đã duyệt · {t.signed.map((x) => people[x]).join(", ")}</p>
            )}
          </>
        )}
      </div>
      {mine && !done && (
        <form
          className="xp-form"
          onSubmit={async (e) => {
            e.preventDefault();
            const f = new FormData(e.currentTarget),
              note = read(f, "note");
            await run(
              reject
                ? { kind: "return", id: t.id, note }
                : back
                  ? { kind: "resume", id: t.id, note }
                  : {
                      kind: "advance",
                      id: t.id,
                      note,
                      ...(delivery ? { qty: Number(f.get("qty")) } : {}),
                    },
            );
          }}
        >
          <Field
            label={
              reject
                ? "Lý do trả lại"
                : back
                  ? "Thông tin bổ sung"
                  : node.output
            }
          >
            <input name="note" key={String(reject)} required maxLength={96} />
          </Field>
          {delivery && !back && (
            <Field label="Số lượng giao đợt này">
              <input
                name="qty"
                type="number"
                min={1}
                max={t.qty - t.delivered}
                defaultValue={1}
                required
              />
            </Field>
          )}
          <div className="ts-row">
            <button className="ts-btn ts-main" disabled={busy}>
              {reject
                ? "Xác nhận trả"
                : back
                  ? "Gửi lại"
                  : node.approval
                    ? "Xác nhận duyệt"
                    : delivery
                      ? "Ghi nhận giao"
                      : "Hoàn tất bước"}
            </button>
            {!back && node.approval && (
              <button
                type="button"
                className="ts-btn"
                onClick={() => set(!reject)}
              >
                {reject ? "Hủy thao tác" : "Trả lại"}
              </button>
            )}
          </div>
        </form>
      )}
      <details>
        <summary>Biểu mẫu đã nhận</summary>
        {d.fields.map(
          (f) =>
            t.answers[f.id] && (
              <p key={f.id}>
                {f.label} · {t.answers[f.id]}
              </p>
            ),
        )}
      </details>
      <h3>
        <History size={16} />
        Lịch sử bàn giao
      </h3>
      {room.audit
        .filter((x) => x.ref === t.id)
        .map((x, i) => (
          <div className="xp-log" key={i}>
            <b>{x.what}</b>
            <small>
              {people[x.user]} · {stamp(x.at)}
            </small>
          </div>
        ))}
    </section>
  );
}
function Runs(props: Controls) {
  const { room, who, busy, run } = props;
  const [page, pick] = useState("Phiếu"),
    [id, choose] = useState(""),
    [filter, select] = useState(""),
    [query, search] = useState("");
  const rows = room.tickets.filter(
    (t) =>
      (!filter ||
        (filter === "mine"
          ? assignees(room, t).includes(who)
          : t.state === filter)) &&
      [t.id, t.title, t.doc]
        .join(" ")
        .toLowerCase()
        .includes(query.trim().toLowerCase()),
  );
  const t = rows.find((t) => t.id === id) ?? rows[0],
    admin = who === "manager";
  const open = (value: string) => {
    choose(value);
    select("");
    search("");
    pick("Phiếu");
  };
  const notices = room.notices.filter((n) => n.state !== "read");
  return (
    <>
      <div className="wf-tabs">
        {["Phiếu", "Thông báo", "Nhật ký"].map((x) => (
          <button key={x} aria-pressed={page === x} onClick={() => pick(x)}>
            {x}
            {x === "Thông báo" ? " · " + notices.length : ""}
          </button>
        ))}
      </div>
      {page === "new" && <NewTicket {...props} done={open} />}
      {page === "Phiếu" && (
        <>
          <div className="ts-between">
            <div className="ts-row">
              <input
                type="search"
                aria-label="Tìm phiếu vận hành"
                className="wf-input"
                value={query}
                onChange={(e) => search(e.target.value)}
                placeholder="Mã phiếu hoặc tên…"
              />
              <select
                aria-label="Lọc trạng thái"
                className="ts-select"
                value={filter}
                onChange={(e) => select(e.target.value)}
              >
                <option value="">Tất cả phiếu được xem</option>
                <option value="mine">Chờ tôi</option>
                <option value="open">Đang chạy</option>
                <option value="returned">Trả lại</option>
                <option value="done">Hoàn tất</option>
              </select>
            </div>
            {who === "sale" ? (
              <button className="ts-btn ts-main" onClick={() => pick("new")}>
                Tạo phiếu thử
              </button>
            ) : (
              <small>Chọn tài khoản Kinh doanh để lập phiếu mới.</small>
            )}
          </div>
          {t ? (
            <div className="xp-grid xp-tickets">
              <div className="wf-card wf-flush">
                {rows.map((x) => (
                  <button
                    key={x.id}
                    className="wf-line"
                    aria-pressed={t.id === x.id}
                    onClick={() => choose(x.id)}
                  >
                    <span className="wf-grow">
                      <b>
                        {x.id} · {x.title}
                      </b>
                      <small>
                        {x.state === "done"
                          ? "Hoàn tất"
                          : assignees(room, x)
                              .map((k) => people[k])
                              .join(" + ")}
                      </small>
                    </span>
                    <Pill tone={x.state === "done" ? "green" : "blue"}>
                      v{x.version}
                    </Pill>
                  </button>
                ))}
              </div>
              <TicketCard
                key={
                  t.id + "-" + t.index + t.state + t.delivered + t.signed.join()
                }
                {...props}
                t={t}
              />
            </div>
          ) : (
            <Empty>
              Không có phiếu trong bộ lọc hoặc vai trò này. Quản lý xem được
              hành trình bàn giao.
            </Empty>
          )}
        </>
      )}
      {page === "Thông báo" && (
        <>
          {admin && (
            <section className="wf-card">
              <h3>
                <Clock3 size={16} />
                Đồng hồ thử · Đã tăng {room.shift / hour} giờ
              </h3>
              <div className="ts-row">
                {[0, 6, 2, 24].map((h) => (
                  <button
                    className="ts-btn"
                    key={h}
                    disabled={busy}
                    onClick={() => run({ kind: "tick", hours: h })}
                  >
                    {h ? "Tăng " + h + " giờ" : "Kiểm tra hạn"}
                  </button>
                ))}
              </div>
              <small>
                Mốc mẫu cộng dồn, chỉ ảnh hưởng phòng thử. Mỗi bước phát tối đa
                một lần cho từng loại nhắc và người nhận.
              </small>
            </section>
          )}
          <section className="wf-card">
            <h3>
              <Bell size={16} />
              Hộp thông báo nội bộ
            </h3>
            {room.notices.length ? (
              room.notices.map((n) => (
                <div key={n.key} className="ts-between xp-log">
                  <div>
                    <b>
                      {n.body} · {people[n.to]}
                    </b>
                    <small>
                      {stamp(n.at)} · {n.ticket} ·{" "}
                      {n.state === "read"
                        ? "Đã xem"
                        : n.state === "failed"
                          ? "Lỗi mô phỏng"
                          : "Đã giao trong phòng thử"}
                      {n.retries ? " · Đã thử lại" : ""}
                    </small>
                  </div>
                  <div className="ts-row">
                    {admin && n.state === "failed" && (
                      <button
                        className="ts-btn"
                        disabled={busy}
                        onClick={() => run({ kind: "retry", id: n.key })}
                      >
                        Thử lại
                      </button>
                    )}
                    {n.to === who && n.state === "sent" && (
                      <button
                        className="ts-btn"
                        disabled={busy}
                        onClick={() => run({ kind: "read", id: n.key })}
                      >
                        Đã đọc
                      </button>
                    )}
                    <button className="wf-link" onClick={() => open(n.ticket)}>
                      Xem phiếu
                    </button>
                  </div>
                </div>
              ))
            ) : (
              <Empty>Chưa có thông báo.</Empty>
            )}
          </section>
        </>
      )}
      {page === "Nhật ký" && (
        <section className="wf-card">
          <h3>
            <ShieldCheck size={16} />
            Lịch sử trong phạm vi được xem · {room.rev} lần cập nhật
          </h3>
          {room.audit.length ? (
            room.audit.map((x, i) => (
              <div className="xp-log" key={i}>
                <b>{x.what}</b>
                <small>
                  {x.ref} · {people[x.user]} · {stamp(x.at)}
                </small>
              </div>
            ))
          ) : (
            <Empty />
          )}
        </section>
      )}
    </>
  );
}
