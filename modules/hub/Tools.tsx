import { useState } from "react";
import { marketingEntry } from "../../shared/shell/marketing-entry";
import {
  ArrowUpRight,
  CheckCircle,
  ChevronRight,
  Send,
  Sparkles,
} from "lucide-react";
import { get, put, useValue, type Hub } from "./state";
import { people } from "../../lib/group/chat-people";
import { memberName, type Room } from "../../lib/group/chat-rooms";
import { key, progress } from "./logic/inbox";
import { day, link, insight, money } from "./logic/overview";
import { total } from "../../lib/crm/sales-calc";
import { norm } from "../../lib/crm/relations";
import { Rows } from "./HomeBoard";
import { ChannelSample } from "./ChannelSample";
type Props = {
  h: Hub;
  tab: string;
  initial: string;
  channel?: string;
  open: (id: string) => void;
};
export function Tools({ tab, h, initial, open, channel }: Props) {
  return (
    <div className="vh-content vh-tools">
      {tab === "AI" ? (
        <Assistant h={h} initial={initial} />
      ) : tab === "Việc" ? (
        <Work h={h} open={open} />
      ) : tab === "Duyệt" ? (
        <Review h={h} />
      ) : (
        <Channels h={h} open={open} initial={channel ?? "Đồng nghiệp"} />
      )}
    </div>
  );
}
function Assistant({ h, initial }: { h: Hub; initial: string }) {
  const [q, set] = useState(initial || "Việc ưu tiên của ngày chốt");
  const [text, type] = useState("");
  const result = insight(q, h.x, h.subject);
  return (
    <>
      <h2>
        <Sparkles /> Trợ lý điều hành
      </h2>
      <small>Phân tích theo quy tắc · 18/12/2026</small>
      <div className="vh-tags">
        {[
          ...(h.subject ? ["Hồ sơ hiện tại"] : []),
          "Doanh số",
          "Công nợ",
          "Lead Gertio",
          "Cơ hội",
          "Ưu tiên",
        ].map((item) => (
          <button key={item} onClick={() => set(item)}>
            {item}
          </button>
        ))}
      </div>
      <form
        className="vh-row"
        onSubmit={(e) => {
          e.preventDefault();
          set(text.trim());
          type("");
        }}
      >
        <input
          value={text}
          onChange={(e) => type(e.target.value)}
          placeholder="Hỏi về dữ liệu CRM…"
          aria-label="Hỏi trợ lý"
        />
        <button
          className="vh-primary"
          disabled={!text.trim()}
          aria-label="Phân tích"
        >
          <Send />
        </button>
      </form>
      <h3>{q}</h3>
      <p>{result.text}</p>
      {result.rows.length > 0 && (
        <>
          <small>Nguồn · CRM Kinh doanh</small>
          <Rows h={h} rows={result.rows} />
        </>
      )}
    </>
  );
}
type Assigned = { room: Room; task: Room["todos"][number] };
function Task({
  item,
  h,
  open,
}: {
  item: Assigned;
  h: Hub;
  open: (id: string) => void;
}) {
  const { room, task: t } = item;
  const name = "vh.work." + room.id + "." + t.id;
  const saved = useValue(name);
  const stage = t.done ? 4 : Math.min(3, Math.max(0, Number(saved) || 0));
  const can =
    (!t.owner || t.owner === h.me.id || t.by === h.me.id) && !room.closed;
  const [error, warn] = useState("");
  return (
    <article>
      <small>
        {room.name} · {t.owner ? memberName(room, t.owner) : "Chưa giao"}
      </small>
      <h3>{t.text}</h3>
      <small>
        {t.due && "Hạn " + t.due.split("-").reverse().join("/")}
        {t.due && t.due < day && !t.done && " · Quá hạn"}
      </small>
      <div className="vh-row">
        <select
          aria-label={"Tiến trình " + t.text}
          disabled={!can}
          value={stage}
          onChange={(e) => {
            const next = Number(e.target.value);
            if (
              t.done !== (next === 4) &&
              !h.chat.run({ op: "todoDone", room: room.id, item: t.id })
            )
              return;
            if (!put(name, String(next === 4 ? 0 : next)))
              warn("Chưa lưu được bước theo dõi.");
          }}
        >
          {progress.map((name, i) => (
            <option key={name} value={i}>
              {name}
            </option>
          ))}
        </select>
        <button aria-label="Về nhóm" onClick={() => open(room.id)}>
          <ChevronRight />
        </button>
      </div>
      {error && <p role="alert">{error}</p>}
    </article>
  );
}
function Work({ h, open }: Pick<Props, "h" | "open">) {
  const [mine, filter] = useState(true);
  const tasks = h.x.tasks.filter(row => !mine || row.rep === h.me.name);
  const rows = h.todos
    .filter(({ task }) => !mine || task.owner === h.me.id)
    .sort((a, b) => Number(a.task.done) - Number(b.task.done));
  return (
    <>
      <h2>{mine ? "Việc của tôi" : "Việc trong nhóm"}</h2>
      <label className="vh-line">
        <input
          type="checkbox"
          checked={mine}
          onChange={(e) => filter(e.target.checked)}
        />
        Chỉ việc giao cho tôi
      </label>
      {rows.map((item) => (
        <Task key={item.room.id + item.task.id} item={item} h={h} open={open} />
      ))}
      {!rows.length && (
        <p>{mine ? "Bạn chưa được giao việc trong nhóm." : "Chọn “Giao việc” bên dưới tin nhắn để tạo nhiệm vụ."}</p>
      )}
      <h3>Việc CRM gần nhất</h3>
      {mine && !tasks.length ? <p>Bạn không có việc CRM đang mở.</p> :
        <Rows h={h} rows={tasks.slice(0, 5)} />}
    </>
  );
}
function Review({ h }: { h: Hub }) {
  const [id, pick] = useState("");
  const [reason, write] = useState("");
  const [busy, hold] = useState(false);
  const [status, note] = useState("");
  function controls(
    code: string,
    run: (ok: boolean, reason: string) => Promise<boolean>,
  ) {
    async function decide(yes: boolean) {
      if (busy || (!yes && !reason.trim())) return;
      hold(true);
      try {
        if (await run(yes, yes ? "" : reason.trim())) {
          note(yes ? "Đã duyệt." : "Đã trả lại và lưu lý do.");
          pick("");
          write("");
        }
      } catch (err) {
        note(
          err instanceof Error && err.name === "Error"
            ? err.message
            : "Chưa thể xử lý yêu cầu.",
        );
      } finally {
        hold(false);
      }
    }
    return code === id ? (
      <>
        <input
          maxLength={200}
          aria-label="Lý do trả lại"
          placeholder="Lý do nếu trả lại"
          value={reason}
          onChange={(e) => write(e.target.value)}
        />
        <div className="vh-row">
          <button onClick={() => pick("")}>Hủy</button>
          <button
            disabled={busy || !reason.trim()}
            onClick={() => decide(false)}
          >
            Trả lại
          </button>
          <button
            className="vh-primary"
            disabled={busy}
            onClick={() => decide(true)}
          >
            Xác nhận duyệt
          </button>
        </div>
      </>
    ) : (
      <button
        className="vh-primary"
        disabled={busy}
        onClick={() => {
          pick(code);
          write("");
          note("");
        }}
      >
        Xem xét
      </button>
    );
  }
  return (
    <>
      <h2>Chờ tôi duyệt · {h.totalPending}</h2>
      {status && <p role="status">{status}</p>}
      {h.pending.map(({ project, detail, command }) => (
        <article key={project.id}>
          <small>Thiết kế · {detail.label}</small>
          <h3>{project.name}</h3>
          <p>
            {detail.sample?.finish} · {detail.sample?.light} · Bản vẽ v
            {detail.file?.version}
          </p>
          {controls(project.id + "-" + command.revision, (accept, reason) =>
            h.group.send({
              ...command,
              action: { op: "review", accept, reason },
            }),
          )}
        </article>
      ))}
      {h.docs.map((r) => (
        <article key={r.id}>
          <small>
            {r.id} · Phiên bản {r.version ?? 1}
          </small>
          <h3>{r.name}</h3>
          <p>
            {money(total(r))} · {r.rep}
          </p>
          <a className="vh-line" href={link(r, h.portable)}>
            Xem chứng từ <ArrowUpRight />
          </a>
          {controls(r.id + "-" + h.revision, async (ok, reason) => {
            await h.decide(r.id, ok, reason);
            return true;
          })}
        </article>
      ))}
      {h.asks.map((a) => (
        <article key={a.id}>
          <small>Ý kiến nội bộ · {a.room.name}</small>
          <h3>{a.text}</h3>
          <small>Chỉ phản hồi tin nhắn trong nhóm.</small>
          {controls(a.id, async (ok, reason) =>
            h.chat.run({
              op: "decide",
              room: a.room.id,
              message: a.id,
              ok,
              ...(!ok ? { reason } : {}),
            }),
          )}
        </article>
      ))}
      {!h.totalPending && (
        <p>
          <CheckCircle /> Đã hết yêu cầu cần duyệt.
        </p>
      )}
    </>
  );
}
function Channels({ h, open, initial }: Pick<Props, "h" | "open" | "initial">) {
  const [channel, change] = useState(initial);
  const [q, search] = useState("");
  const [note, set] = useState("");
  function direct(who: string) {
    const room = h.threads.find(
      (t) =>
        t.room.kind === "direct" && t.room.members.some((m) => m.id === who),
    );
    if (room) {
      open(room.room.id);
      return;
    }
    const id = key();
    if (h.chat.run({ op: "direct", id, with: who })) open(id);
  }
  const rows = h.x.leads.filter(
    (r) =>
      norm(r.source || "").includes(norm(channel)) &&
      norm(r.name + " " + r.id).includes(norm(q)),
  );
  const [filter, filterBy] = useState(false);
  const memo = "vh.contacts." + h.me.id;
  const stored = useValue(memo);
  const done = (stored ?? "").split(",").filter(Boolean);
  return (
    <>
      <h2>Liên lạc</h2>
      <div className="vh-tags">
        {[
          "Đồng nghiệp",
          "Gertio",
          "Romadio",
          "Facebook",
          "Zalo OA",
          "Zalo cá nhân",
          "TikTok",
          "Email",
        ].map((c) => (
          <button
            aria-pressed={c === channel}
            key={c}
            onClick={() => {
              change(c);
              search("");
              set("");
            }}
          >
            {c}
          </button>
        ))}
      </div>
      {["Đồng nghiệp", "Romadio", "Gertio"].includes(channel) ? (
        <>
          <input
            type="search"
            value={q}
            onChange={(e) => search(e.target.value)}
            placeholder="Tìm theo tên…"
            aria-label="Tìm trong kênh"
          />
          {channel === "Đồng nghiệp" ? (
            people
              .filter(
                (p) =>
                  !p.outside &&
                  p.id !== h.me.id &&
                  norm(p.name + " " + p.team).includes(norm(q)),
              )
              .map((p) => (
                <button
                  key={p.id}
                  className="vh-line"
                  onClick={() => direct(p.id)}
                >
                  <span>
                    {p.name}
                    <small>{p.team}</small>
                  </span>
                  <ChevronRight />
                </button>
              ))
          ) : (
            <>
              <label className="vh-line">
                <input
                  type="checkbox"
                  checked={filter}
                  onChange={(e) => filterBy(e.target.checked)}
                />{" "}
                Chưa phản hồi
              </label>
              {rows
                .filter((r) => !filter || r.status === "Mới")
                .map((r) => (
                  <article key={r.id}>
                    <a href={link(r, h.portable)}>
                      {r.name} · {r.id} ↗
                    </a>
                    <p>{r.note}</p>
                    <small>
                      {r.status} · {r.rep || "Chưa phân công"}
                    </small>
                    {r.status === "Mới" && (
                      <button
                        disabled={done.includes(r.id)}
                        onClick={() => {
                          if (
                            get(memo) !== stored ||
                            !put(memo, [...done, r.id].join(","))
                          )
                            set("Dữ liệu đã thay đổi. Mở lại để kiểm tra.");
                        }}
                      >
                        {done.includes(r.id)
                          ? "Đã đánh dấu theo dõi"
                          : "Đánh dấu theo dõi"}
                      </button>
                    )}
                  </article>
                ))}
              {!rows.some((r) => !filter || r.status === "Mới") && (
                <p>Không có khách phù hợp.</p>
              )}
              {note && <p>{note}</p>}
            </>
          )}
        </>
      ) : (
        <>
          <h3>{channel}</h3>
          <ChannelSample key={channel} channel={channel} h={h} />
          <a
            className="vh-line"
            href={marketingEntry(h.portable)}
          >
            CRM Marketing <ArrowUpRight />
          </a>
        </>
      )}
    </>
  );
}
