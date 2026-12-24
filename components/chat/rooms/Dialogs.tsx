import { useEffect, useMemo, useState, type FormEvent } from "react";
import {
  AlarmClock,
  Building2,
  ClipboardList,
  Copy,
  Download,
  FileCheck2,
  Forward,
  Pencil,
  Pin,
  Reply,
  Search,
  Undo2,
} from "lucide-react";
import { people, staff, type Person } from "../../../lib/group/chat-people";
import { flipIn, labels, quiet } from "../../../lib/group/chat-prefs";
import {
  cardKinds,
  emojis,
  memberName,
  memberOf,
  usable,
  type CardKind,
} from "../../../lib/group/chat-rooms";
import {
  cardLabel,
  digest,
  findIn,
  seenBy,
  textOf,
  titleOf,
  type Item,
} from "../../../lib/group/chat-view";
import { fold } from "../../../lib/group/chat-work";
import { qr, qrPath } from "../../../lib/group/qr";
import { Modal } from "../Agenda";
import { useHub } from "../HubContext";
import {
  useCurrent,
  useDesk,
  type Current,
  type Desk,
  type Dialog,
} from "./context";
import { PersonRow, useBook, when } from "./parts";
import { newToken, uid } from "./store";

type Of<K extends Dialog["kind"]> = Extract<Dialog, { kind: K }>;
const today = () =>
  new Date(Date.now() + 7 * 3600000).toISOString().slice(0, 10);
const teams = (list: readonly Person[]) => [
  ...new Map(list.map((p) => [p.team, list.filter((x) => x.team === p.team)])),
];

function PickPeople({
  from,
  chosen,
  set,
  why,
}: {
  from: readonly Person[];
  chosen: string[];
  set: (ids: string[]) => void;
  // Says why a person cannot be picked.
  why?: (p: Person) => string;
}) {
  const [q, search] = useState("");
  const list = from.filter((p) =>
    fold(p.name + " " + p.team).includes(fold(q)),
  );
  return (
    <>
      <label className="vc-search">
        <Search size={15} />
        <input
          type="search"
          aria-label="Tìm người"
          placeholder="Tìm theo tên hoặc phòng ban"
          value={q}
          onChange={(e) => search(e.target.value)}
        />
      </label>
      <div className="cr-people">
        {teams(list).map(([team, members]) => (
          <fieldset key={team}>
            <legend>{team}</legend>
            {members.map((p) => {
              const no = why?.(p) ?? "";
              return (
                <label key={p.id} className={no ? "cr-no" : ""}>
                  <input
                    type="checkbox"
                    disabled={!!no}
                    checked={chosen.includes(p.id)}
                    onChange={() => set(flipIn(chosen, p.id))}
                  />
                  <PersonRow
                    name={p.name}
                    outside={p.outside}
                    info={no || (p.outside ? "" : p.team)}
                  />
                </label>
              );
            })}
          </fieldset>
        ))}
        {!list.length && <p className="vc-empty">Không tìm thấy ai.</p>}
      </div>
    </>
  );
}
// A room tied to a record may only hold staff who can open that record.
function useMayOpen(link: Of<"new">["link"]) {
  const book = useBook();
  return (p: Person) => {
    if (!link || link.kind === "project" || p.outside) return "";
    if (!book) return "Đang kiểm tra quyền…";
    const row = book.db[link.id];
    return row && book.cards.sees(book.db, p.id, row)
      ? ""
      : "Không có quyền xem hồ sơ này";
  };
}
function NewGroup({ d, it }: { d: Desk; it: Of<"new"> }) {
  const [name, edit] = useState(it.name ?? ""),
    [who, pick] = useState<string[]>([]),
    may = useMayOpen(it.link);
  return (
    <form
      className="cw-form"
      onSubmit={(e) => {
        e.preventDefault();
        const id = uid();
        if (
          d.run({
            op: "create",
            id,
            name,
            members: who,
            ...(it.link ? { link: it.link } : {}),
          })
        ) {
          d.show(null);
          d.open(id);
        }
      }}
    >
      <label>
        Tên nhóm
        <input
          data-first
          required
          maxLength={80}
          value={name}
          onChange={(e) => edit(e.target.value)}
        />
      </label>
      {it.link && (
        <small>
          Gắn với{" "}
          {it.link.kind === "project"
            ? "công trình " +
              (d.v.projects.find((p) => p.id === it.link!.id)?.name ?? "")
            : cardLabel(it.link.kind) + " " + it.link.id}
          .
        </small>
      )}
      <PickPeople
        from={people.filter((p) => p.id !== d.me.id)}
        chosen={who}
        set={pick}
        why={may}
      />
      <small>
        Người ngoài chưa có trong danh bạ: tạo nhóm xong, bấm Mã QR để mời.
      </small>
      <Bottom
        d={d}
        ok={"Tạo nhóm · " + (who.length + 1) + " người"}
        no={!name.trim()}
      />
    </form>
  );
}
function Bottom({ d, ok, no }: { d: Desk; ok: string; no?: boolean }) {
  return (
    <>
      {d.error && <p role="alert">{d.error}</p>}
      <div className="cw-actions cr-bottom">
        <button type="button" onClick={() => d.show(null)}>
          Hủy
        </button>
        <button className="vc-send" disabled={no}>
          {ok}
        </button>
      </div>
    </>
  );
}
function Direct({ d }: { d: Desk }) {
  const [q, search] = useState("");
  return (
    <>
      <label className="vc-search">
        <Search size={15} />
        <input
          type="search"
          aria-label="Tìm đồng nghiệp"
          placeholder="Tìm theo tên hoặc phòng ban"
          value={q}
          onChange={(e) => search(e.target.value)}
        />
      </label>
      <div className="cr-people">
        {people
          .filter(
            (p) =>
              staff(p.id) &&
              p.id !== d.me.id &&
              fold(p.name + " " + p.team).includes(fold(q)),
          )
          .map((p) => (
            <button key={p.id} onClick={() => d.direct(p.id)}>
              <PersonRow name={p.name} info={p.team} />
            </button>
          ))}
      </div>
    </>
  );
}
function AddPeople({ c }: { c: Current }) {
  const [who, pick] = useState<string[]>([]),
    may = useMayOpen(c.room.link),
    risky = who.some((id) => !staff(id));
  return (
    <form
      className="cw-form"
      onSubmit={(e) => {
        e.preventDefault();
        if (c.run({ op: "add", room: c.room.id, members: who })) c.show(null);
      }}
    >
      <PickPeople
        from={people.filter((p) => !memberOf(c.room, p.id))}
        chosen={who}
        set={pick}
        why={(p) =>
          p.outside && !c.lead
            ? "Chỉ trưởng nhóm được thêm người ngoài"
            : may(p)
        }
      />
      {risky && (
        <small>
          Người ngoài chỉ đọc tin gửi cho họ, tính từ lúc được thêm.
        </small>
      )}
      {c.room.kind === "group" && c.lead && (
        <button
          type="button"
          className="cr-link"
          onClick={() => c.show({ kind: "invite" })}
        >
          Người chưa có trong danh bạ? Mời bằng mã QR
        </button>
      )}
      <Bottom d={c} ok={"Thêm " + (who.length || "")} no={!who.length} />
    </form>
  );
}

const lives = [
  ["1", "1 giờ"],
  ["24", "1 ngày"],
  ["168", "7 ngày"],
  ["ngay", "Chọn ngày"],
] as const;
export const inviteUrl = (token: string, portable: boolean) =>
  portable
    ? new URL("chat.html?ma=" + token, window.location.href).href
    : window.location.origin + "/crm/moi?ma=" + token;
function Code({ url, name }: { url: string; name: string }) {
  const { size, path } = useMemo(() => qrPath(url), [url]),
    [copied, tell] = useState("");
  function save() {
    const grid = qr(url),
      step = 12,
      edge = 4,
      canvas = document.createElement("canvas"),
      side = (grid.length + edge * 2) * step;
    canvas.width = canvas.height = side;
    const pen = canvas.getContext("2d");
    if (!pen) return tell("Trình duyệt không tạo được ảnh.");
    pen.fillStyle = "#fff";
    pen.fillRect(0, 0, side, side);
    pen.fillStyle = "#000";
    grid.forEach((row, y) =>
      row.forEach(
        (on, x) =>
          on && pen.fillRect((x + edge) * step, (y + edge) * step, step, step),
      ),
    );
    const a = document.createElement("a");
    a.href = canvas.toDataURL("image/png");
    a.download = "ma-moi-vinakin.png";
    a.click();
  }
  return (
    <div className="cr-code">
      <svg
        viewBox={`0 0 ${size} ${size}`}
        role="img"
        aria-label={"Mã QR mời vào " + name}
      >
        <rect width={size} height={size} fill="#fff" />
        <path d={path} fill="#000" />
      </svg>
      <p>Mở Zalo hoặc camera, quét mã này để vào phòng chat.</p>
      <input readOnly aria-label="Liên kết mời" value={url} />
      <div className="cw-actions">
        <button
          type="button"
          onClick={() =>
            navigator.clipboard
              .writeText(url)
              .then(() => tell("Đã chép liên kết."))
              .catch(() =>
                tell("Chưa chép được. Bạn bôi đen liên kết để chép."),
              )
          }
        >
          <Copy size={14} />
          Chép liên kết
        </button>
        <button type="button" onClick={save}>
          <Download size={14} />
          Tải ảnh mã QR
        </button>
      </div>
      {copied && <small role="status">{copied}</small>}
    </div>
  );
}
function Invite({ c }: { c: Current }) {
  const open = c.room.invites.filter((i) => usable(i, c.now)).reverse(),
    [life, live] = useState(""),
    [date, on] = useState(""),
    [max, cap] = useState(""),
    [showing, look] = useState(open[0]?.id ?? "");
  const shown = open.find((i) => i.id === showing) ?? open[0],
    // The page made of files keeps rooms in this browser only.
    local =
      c.portable ||
      /^(localhost|127\.|\[::1\])|^$/.test(window.location.hostname);
  function make(e: FormEvent) {
    e.preventDefault();
    const id = uid(),
      until =
        life === "ngay"
          ? date + "T16:59:59.000Z"
          : new Date(Date.now() + Number(life) * 3600000).toISOString();
    if (
      c.run({
        op: "invite",
        room: c.room.id,
        id,
        token: newToken(),
        until,
        max: Number(max),
      })
    )
      look(id);
  }
  return (
    <>
      {shown && (
        <>
          <Code
            key={shown.id}
            url={inviteUrl(shown.token, c.portable)}
            name={c.room.name}
          />
          {local && (
            <p className="cr-warn">
              Mã này chỉ dùng được trên chính máy bạn đang mở. Muốn khách quét
              bằng điện thoại, mở Chat bằng địa chỉ Wi-Fi của bản dùng thử rồi
              tạo mã.
            </p>
          )}
          {open.map((i) => (
            <div className="cr-item" key={i.id}>
              <button onClick={() => look(i.id)} aria-pressed={i === shown}>
                <span>
                  Còn {i.max - i.used}/{i.max} lượt
                  <small>Hết hạn {when(i.until)}</small>
                </span>
              </button>
              <button
                className="cr-link"
                onClick={() =>
                  c.run({ op: "inviteOff", room: c.room.id, invite: i.id })
                }
              >
                Tắt mã này
              </button>
            </div>
          ))}
        </>
      )}
      <form className="cw-form cr-make" onSubmit={make}>
        <strong>{shown ? "Tạo thêm mã khác" : "Tạo mã mời"}</strong>
        <div className="cr-two">
          <label>
            Mã dùng được trong
            <select
              required
              value={life}
              onChange={(e) => live(e.target.value)}
            >
              <option value="">Chọn thời hạn</option>
              {lives.map(([v, name]) => (
                <option key={v} value={v}>
                  {name}
                </option>
              ))}
            </select>
          </label>
          <label>
            Số người được vào
            <input
              type="number"
              required
              min={1}
              max={200}
              value={max}
              onChange={(e) => cap(e.target.value)}
            />
          </label>
        </div>
        {life === "ngay" && (
          <label>
            Đến hết ngày
            <input
              type="date"
              required
              min={today()}
              value={date}
              onChange={(e) => on(e.target.value)}
            />
          </label>
        )}
        <small>
          Người quét phải ghi tên và chờ bạn duyệt. Họ chỉ đọc tin gửi cho người
          ngoài, tính từ lúc được duyệt.
        </small>
        <Bottom d={c} ok="Tạo mã QR" />
      </form>
    </>
  );
}

function Find({ c }: { c: Current }) {
  const [text, write] = useState(""),
    [by, from] = useState(""),
    [start, since] = useState(""),
    [end, until] = useState("");
  const any = text || by || start || end,
    hits = any
      ? findIn(c.items, { text, by, from: start, to: end }).reverse()
      : [];
  return (
    <>
      <label className="vc-search">
        <Search size={15} />
        <input
          type="search"
          aria-label="Tìm trong phòng"
          placeholder="Từ cần tìm"
          value={text}
          onChange={(e) => write(e.target.value)}
        />
      </label>
      <div className="cr-three cw-form">
        <label>
          Người gửi
          <select value={by} onChange={(e) => from(e.target.value)}>
            <option value="">Mọi người</option>
            {c.room.members.map((m) => (
              <option key={m.id} value={m.id}>
                {memberName(c.room, m.id)}
              </option>
            ))}
          </select>
        </label>
        <label>
          Từ ngày
          <input
            type="date"
            value={start}
            onChange={(e) => since(e.target.value)}
          />
        </label>
        <label>
          Đến ngày
          <input
            type="date"
            value={end}
            onChange={(e) => until(e.target.value)}
          />
        </label>
      </div>
      <Hits c={c} list={hits.slice(0, 60)} />
      {any && !hits.length && <p className="vc-empty">Không có tin phù hợp.</p>}
    </>
  );
}
function Hits({ c, list }: { c: Current; list: Item[] }) {
  return (
    <div className="cw-results">
      {list.map((i) => (
        <button
          className="cr-item"
          key={i.id}
          onClick={() => {
            c.show(null);
            c.jump(i.id);
          }}
        >
          <span>
            {textOf(i)}
            <small>
              {i.who} · {when(i.at)}
            </small>
          </span>
        </button>
      ))}
    </div>
  );
}

function PollForm({ c }: { c: Current }) {
  const [question, ask] = useState(""),
    [options, set] = useState(["", ""]),
    [many, multi] = useState(false),
    [shared, share] = useState(false),
    filled = options.map((o) => o.trim()).filter(Boolean);
  return (
    <form
      className="cw-form"
      onSubmit={async (e) => {
        e.preventDefault();
        if (
          await c.say(c.room.id, {
            text: "",
            internal: !shared,
            poll: { question, many, options: filled },
          })
        )
          c.show(null);
      }}
    >
      <label>
        Câu hỏi
        <input
          data-first
          required
          maxLength={200}
          value={question}
          onChange={(e) => ask(e.target.value)}
        />
      </label>
      {options.map((o, i) => (
        <label key={i}>
          Lựa chọn {i + 1}
          <input
            required={i < 2}
            maxLength={100}
            value={o}
            onChange={(e) =>
              set(options.map((x, j) => (j === i ? e.target.value : x)))
            }
          />
        </label>
      ))}
      {options.length < 10 && (
        <button
          type="button"
          className="cr-link"
          onClick={() => set([...options, ""])}
        >
          Thêm lựa chọn
        </button>
      )}
      <label className="cr-check">
        <input
          type="checkbox"
          checked={many}
          onChange={(e) => multi(e.target.checked)}
        />
        Mỗi người chọn được nhiều mục
      </label>
      {!!c.outside.length && (
        <label className="cr-check">
          <input
            type="checkbox"
            checked={shared}
            onChange={(e) => share(e.target.checked)}
          />
          Người ngoài cùng xem và chọn ({c.outside.join(", ")})
        </label>
      )}
      <Bottom
        d={c}
        ok="Gửi bình chọn"
        no={!question.trim() || filled.length < 2}
      />
    </form>
  );
}
function PickCard({ c }: { c: Current }) {
  const book = useBook(),
    [kind, by] = useState<CardKind>("customer"),
    [text, write] = useState("");
  const hits = book
    ? book.cards.findCards(book.db, c.me.id, kind, text)
    : undefined;
  return (
    <>
      <div className="cw-tabs">
        {cardKinds.map((k) => (
          <button key={k} aria-pressed={k === kind} onClick={() => by(k)}>
            {cardLabel(k)[0].toUpperCase() + cardLabel(k).slice(1)}
          </button>
        ))}
      </div>
      <label className="vc-search">
        <Search size={15} />
        <input
          type="search"
          aria-label="Tìm hồ sơ"
          placeholder="Mã hoặc tên"
          value={text}
          onChange={(e) => write(e.target.value)}
        />
      </label>
      <div className="cw-results">
        {hits?.map((h) => (
          <button
            className="cr-item"
            key={h.id}
            onClick={async () => {
              if (
                await c.say(c.room.id, {
                  text: "",
                  internal: true,
                  card: { kind, id: h.id },
                })
              )
                c.show(null);
            }}
          >
            <span>
              {h.name}
              <small>
                {h.id} · {h.info}
              </small>
            </span>
          </button>
        ))}
        {!hits && <p className="vc-empty">Đang mở hồ sơ…</p>}
        {hits && !hits.length && (
          <p className="vc-empty">Không có hồ sơ bạn được xem.</p>
        )}
      </div>
      {c.error && <p role="alert">{c.error}</p>}
      <small>
        Thẻ luôn gửi ở phạm vi Nội bộ. Ai không có quyền xem hồ sơ thì chỉ thấy
        thẻ bị khóa.
      </small>
    </>
  );
}
function Todo({ c, text }: { c: Current; text?: string }) {
  const [what, write] = useState((text ?? "").slice(0, 180)),
    [owner, give] = useState(""),
    [due, on] = useState("");
  return (
    <form
      className="cw-form"
      onSubmit={(e) => {
        e.preventDefault();
        if (
          c.run({
            op: "todo",
            room: c.room.id,
            id: uid(),
            text: what,
            ...(owner ? { owner } : {}),
            ...(due ? { due } : {}),
          })
        )
          c.show(null);
      }}
    >
      <label>
        Việc cần làm
        <textarea
          required
          rows={2}
          maxLength={180}
          value={what}
          onChange={(e) => write(e.target.value)}
        />
      </label>
      <div className="cr-two">
        <label>
          Giao cho
          <select value={owner} onChange={(e) => give(e.target.value)}>
            <option value="">Chưa giao</option>
            {c.room.members
              .filter((m) => !m.outside)
              .map((m) => (
                <option key={m.id} value={m.id}>
                  {memberName(c.room, m.id)}
                </option>
              ))}
          </select>
        </label>
        <label>
          Hạn
          <input
            type="date"
            min={today()}
            value={due}
            onChange={(e) => on(e.target.value)}
          />
        </label>
      </div>
      <Bottom d={c} ok="Thêm việc" no={!what.trim()} />
    </form>
  );
}
function Remind({ c, text }: { c: Current; text?: string }) {
  const [what, write] = useState((text ?? "").slice(0, 180)),
    [date, on] = useState(today()),
    [time, at] = useState("");
  return (
    <form
      className="cw-form"
      onSubmit={(e) => {
        e.preventDefault();
        if (
          c.run({
            op: "remind",
            room: c.room.id,
            id: uid(),
            text: what,
            at: new Date(date + "T" + time + ":00+07:00").toISOString(),
          })
        )
          c.show(null);
      }}
    >
      <label>
        Nhắc việc gì
        <textarea
          required
          rows={2}
          maxLength={180}
          value={what}
          onChange={(e) => write(e.target.value)}
        />
      </label>
      <div className="cr-two">
        <label>
          Ngày
          <input
            type="date"
            required
            min={today()}
            value={date}
            onChange={(e) => on(e.target.value)}
          />
        </label>
        <label>
          Giờ
          <input
            type="time"
            required
            value={time}
            onChange={(e) => at(e.target.value)}
          />
        </label>
      </div>
      <small>
        Đến giờ, lời nhắc hiện ở đầu phòng cho nhân viên trong nhóm.
      </small>
      <Bottom d={c} ok="Đặt nhắc hẹn" no={!what.trim() || !time} />
    </form>
  );
}
function NoteForm({ c, it }: { c: Current; it: Of<"note"> }) {
  const [text, write] = useState((it.text ?? "").slice(0, 1000));
  return (
    <form
      className="cw-form"
      onSubmit={(e) => {
        e.preventDefault();
        if (
          c.run({ op: "note", room: c.room.id, id: uid(), list: it.list, text })
        )
          c.show(null);
      }}
    >
      <label>
        {it.list === "notes" ? "Nội dung ghi chú" : "Điều đã thống nhất"}
        <textarea
          required
          rows={4}
          maxLength={1000}
          value={text}
          onChange={(e) => write(e.target.value)}
        />
      </label>
      <small>
        Chỉ nhân viên trong nhóm thấy.
        {it.list === "decisions" &&
          " Quyết định ghi rồi không xóa được, và không thay bước phê duyệt chính thức."}
      </small>
      <Bottom d={c} ok="Lưu" no={!text.trim()} />
    </form>
  );
}
function Replies({ d }: { d: Desk }) {
  const [text, write] = useState("");
  return (
    <>
      {d.prefs.replies.map((r) => (
        <div className="cr-item" key={r}>
          <span>{r}</span>
          <button
            className="cr-link"
            onClick={() =>
              d.savePrefs((p) => ({
                ...p,
                replies: p.replies.filter((x) => x !== r),
              }))
            }
          >
            Bỏ
          </button>
        </div>
      ))}
      <form
        className="cr-inline"
        onSubmit={(e) => {
          e.preventDefault();
          const next = text.trim();
          if (
            d.savePrefs((p) => ({
              ...p,
              replies: [...p.replies.filter((x) => x !== next), next].slice(
                -20,
              ),
            }))
          )
            write("");
        }}
      >
        <input
          aria-label="Mẫu câu mới"
          placeholder="Mẫu câu mới"
          maxLength={300}
          value={text}
          onChange={(e) => write(e.target.value)}
        />
        <button disabled={!text.trim()}>Thêm</button>
      </form>
    </>
  );
}
function Digest({ c, items }: { c: Current; items: Item[] }) {
  const s = digest(c.room, items, c.me.id, c.v.position);
  if (!s.count && !s.todos.length)
    return <p className="vc-empty">Không có gì mới từ lần đọc trước.</p>;
  return (
    <div className="cr-digest">
      <p>
        <strong>{s.count} tin mới</strong>
        {!!s.people.length &&
          " · " + s.people.map(([n, k]) => n + " " + k).join(", ")}
      </p>
      {[
        ["Nhắc tên bạn", s.calls],
        ["Bước công trình", s.steps],
        ["Bình chọn đang mở", s.polls],
      ].map(
        ([title, list]) =>
          !!list.length && (
            <section key={title as string}>
              <h3>{title as string}</h3>
              <Hits c={c} list={list as Item[]} />
            </section>
          ),
      )}
      {!!s.decisions.length && (
        <section>
          <h3>Quyết định mới</h3>
          {s.decisions.map((x) => (
            <p key={x.id}>{x.text}</p>
          ))}
        </section>
      )}
      {!!s.todos.length && (
        <section>
          <h3>Việc đang giao cho bạn</h3>
          {s.todos.map((x) => (
            <p key={x.id}>{x.text}</p>
          ))}
        </section>
      )}
      <small>Tổng hợp theo quy tắc đếm và lọc, không dùng AI.</small>
    </div>
  );
}

function OneMessage({ c, item: old }: { c: Current; item: Item }) {
  const hub = useHub(),
    i = c.items.find((x) => x.id === old.id) ?? old,
    m = i.message,
    [editing, edit] = useState(false),
    [text, write] = useState(i.text),
    inside = !c.me.outside,
    pinned = c.room.pins.includes(i.id),
    read = seenBy(c.room, c.items, i.id),
    faces = Object.entries(c.room.reactions[i.id] ?? {}),
    room = c.room.id,
    then = (f: () => unknown) => () => {
      f();
      c.show(null);
    };
  if (m?.recalled) return <p className="vc-empty">Tin đã thu hồi.</p>;
  if (editing)
    return (
      <form
        className="cw-form"
        onSubmit={(e) => {
          e.preventDefault();
          if (c.run({ op: "edit", room, message: i.id, text })) c.show(null);
        }}
      >
        <label>
          Sửa tin
          <textarea
            rows={4}
            required
            maxLength={c.room.kind === "project" ? 1200 : 2000}
            value={text}
            onChange={(e) => write(e.target.value)}
          />
        </label>
        <Bottom d={c} ok="Lưu tin đã sửa" no={!text.trim()} />
      </form>
    );
  return (
    <>
      <p className="cw-preview">{textOf(i)}</p>
      <div className="cr-faces cr-wide">
        {emojis.map((e) => (
          <button
            key={e}
            aria-pressed={c.room.reactions[i.id]?.[c.me.id] === e}
            onClick={then(() =>
              c.run({ op: "react", room, message: i.id, emoji: e }),
            )}
          >
            {e}
          </button>
        ))}
      </div>
      <div className="ph-menu">
        <button onClick={then(() => c.respond(i))}>
          <Reply />
          Trả lời
        </button>
        <button
          onClick={then(() =>
            navigator.clipboard
              .writeText(textOf(i))
              .catch(() => c.warn("Chưa chép được tin này.")),
          )}
        >
          <Copy />
          Chép chữ
        </button>
        {i.mine && m && !m.card && !m.poll && !m.from && (
          <button onClick={() => edit(true)}>
            <Pencil />
            Sửa tin
          </button>
        )}
        {i.mine && m && (
          <button
            onClick={() => {
              if (window.confirm("Thu hồi tin này với mọi người?"))
                then(() => c.run({ op: "recall", room, message: i.id }))();
            }}
          >
            <Undo2 />
            Thu hồi
          </button>
        )}
        {inside && (
          <>
            <button
              onClick={then(() => c.run({ op: "pin", room, message: i.id }))}
            >
              <Pin />
              {pinned ? "Bỏ ghim" : "Ghim đầu phòng"}
            </button>
            {!m?.card && !m?.poll && (
              <button onClick={() => c.show({ kind: "forward", item: i })}>
                <Forward />
                Chuyển tiếp
              </button>
            )}
            <button
              onClick={() =>
                hub
                  ? then(() => hub.task(textOf(i)))()
                  : c.show({ kind: "todo", text: textOf(i) })
              }
            >
              <ClipboardList />
              Giao việc
            </button>
            <button onClick={() => c.show({ kind: "remind", text: textOf(i) })}>
              <AlarmClock />
              Nhắc hẹn
            </button>
            <button
              onClick={() =>
                c.show({ kind: "note", list: "decisions", text: textOf(i) })
              }
            >
              <FileCheck2 />
              Chốt quyết định
            </button>
          </>
        )}
        {hub && i.event && (
          <button onClick={then(() => hub.act(i.event!))}>
            <Building2 />
            Công cụ công trình
          </button>
        )}
      </div>
      {!!faces.length && (
        <p>
          {faces
            .map(([who, e]) => e + " " + memberName(c.room, who))
            .join(", ")}
        </p>
      )}
      <small>
        {read.length
          ? "Đã xem: " + read.map((x) => memberName(c.room, x.id)).join(", ")
          : "Chưa ai xem."}
      </small>
    </>
  );
}
function ForwardTo({ c, item }: { c: Current; item: Item }) {
  const [to, pick] = useState<string[]>([]),
    [busy, hold] = useState(false),
    [error, tell] = useState("");
  return (
    <form
      className="cw-form"
      onSubmit={async (e) => {
        e.preventDefault();
        hold(true);
        const problem = await c.forward(item, c.title, to);
        hold(false);
        if (problem) tell(problem);
        else c.show(null);
      }}
    >
      <p className="cw-preview">{textOf(item)}</p>
      <div className="cr-people">
        {c.entries
          .filter((x) => x.room.id !== c.room.id && !x.room.closed)
          .map((x) => (
            <label key={x.room.id}>
              <input
                type="checkbox"
                checked={to.includes(x.room.id)}
                onChange={() => pick(flipIn(to, x.room.id))}
              />
              <PersonRow
                name={x.title}
                info={x.room.members.length + " thành viên"}
              />
            </label>
          ))}
      </div>
      <small>
        Tin chuyển tiếp luôn ở phạm vi Nội bộ, có ghi phòng gốc. Tệp không đi
        kèm.
      </small>
      {error && <p role="alert">{error}</p>}
      <div className="cw-actions cr-bottom">
        <button type="button" onClick={() => c.show(null)}>
          Hủy
        </button>
        <button className="vc-send" disabled={!to.length || busy}>
          Chuyển tới {to.length || ""} phòng
        </button>
      </div>
    </form>
  );
}
function Arrange({ d, id }: { d: Desk; id: string }) {
  const r = d.state.rooms.find((x) => x.id === id)!,
    p = d.prefs,
    off = quiet(p, id, d.now),
    mute = (value: string) =>
      d.savePrefs((now) => {
        const next = { ...now.mute };
        if (value) next[id] = value;
        else delete next[id];
        return { ...now, mute: next };
      }),
    hours = (n: number) => new Date(Date.now() + n * 3600000).toISOString();
  return (
    <div className="cr-arrange">
      <div className="ph-menu">
        <button
          aria-pressed={p.pins.includes(id)}
          onClick={() =>
            d.savePrefs((x) => ({ ...x, pins: flipIn(x.pins, id) }))
          }
        >
          {p.pins.includes(id) ? "Bỏ ghim" : "Ghim lên đầu"}
        </button>
        <button
          onClick={() => {
            d.savePrefs((x) => ({ ...x, unread: flipIn(x.unread, id) }));
            d.show(null);
          }}
        >
          {p.unread.includes(id) ? "Bỏ dấu chưa đọc" : "Đánh dấu chưa đọc"}
        </button>
        <button
          aria-pressed={p.archived.includes(id)}
          onClick={() => {
            d.savePrefs((x) => ({ ...x, archived: flipIn(x.archived, id) }));
            d.show(null);
          }}
        >
          {p.archived.includes(id) ? "Đưa về hộp thư" : "Lưu trữ"}
        </button>
      </div>
      <h3>Thông báo</h3>
      <div className="cw-tabs">
        <button aria-pressed={!off} onClick={() => mute("")}>
          Bật
        </button>
        <button onClick={() => mute(hours(1))}>Tắt 1 giờ</button>
        <button onClick={() => mute(hours(8))}>Tắt 8 giờ</button>
        <button
          aria-pressed={p.mute[id] === "luon"}
          onClick={() => mute("luon")}
        >
          Tắt đến khi bật lại
        </button>
      </div>
      {off && p.mute[id] !== "luon" && (
        <small>Đang tắt đến {when(p.mute[id])}.</small>
      )}
      <h3>Nhãn</h3>
      <div className="cr-labels">
        {labels.map((l) => (
          <button
            key={l.id}
            aria-pressed={p.labels[id] === l.id}
            onClick={() =>
              d.savePrefs((x) => {
                const next = { ...x.labels };
                if (next[id] === l.id) delete next[id];
                else next[id] = l.id;
                return { ...x, labels: next };
              })
            }
          >
            <i style={{ background: l.color }} />
            {l.name}
          </button>
        ))}
      </div>
      <small>
        Chỉ mình bạn thấy cách sắp xếp này trong {titleOf(r, d.me.id)}.
      </small>
    </div>
  );
}
const keys = [
  ["Ctrl K", "Tìm mọi phòng, công việc, tài liệu"],
  ["Ctrl Shift F", "Tìm trong phòng đang mở"],
  ["Ctrl Shift G", "Tạo nhóm"],
  ["Alt ↑ / Alt ↓", "Chuyển phòng trên hoặc dưới"],
  ["Enter", "Gửi tin"],
  ["Shift Enter", "Xuống dòng"],
  ["Esc", "Bỏ trích dẫn, đóng bảng chọn"],
  ["**chữ**", "Chữ đậm"],
];
const titles: Record<Dialog["kind"], string> = {
  new: "Tạo nhóm",
  direct: "Nhắn riêng",
  add: "Thêm người vào nhóm",
  invite: "Mời người ngoài",
  search: "Tìm trong phòng",
  pins: "Tin đã ghim",
  keys: "Phím tắt",
  poll: "Tạo bình chọn",
  card: "Gửi thẻ hồ sơ",
  todo: "Thêm việc cần làm",
  remind: "Nhắc hẹn",
  note: "Ghi chú chung",
  replies: "Mẫu câu trả lời",
  digest: "Từ lần đọc trước",
  message: "Thao tác tin nhắn",
  forward: "Chuyển tiếp",
  arrange: "Sắp xếp hội thoại",
};
// Dialogs about the open room need it; the others work from any page.
export function RoomDialogs() {
  const c = useCurrent(),
    it = c?.dialog;
  if (!c || !it) return null;
  const body = () => {
    switch (it.kind) {
      case "add":
        return <AddPeople c={c} />;
      case "invite":
        return <Invite c={c} />;
      case "search":
        return <Find c={c} />;
      case "pins":
        return (
          <Hits
            c={c}
            list={c.room.pins.flatMap(
              (id) => c.items.find((i) => i.id === id) ?? [],
            )}
          />
        );
      case "poll":
        return <PollForm c={c} />;
      case "card":
        return <PickCard c={c} />;
      case "todo":
        return <Todo c={c} text={it.text} />;
      case "remind":
        return <Remind c={c} text={it.text} />;
      case "note":
        return <NoteForm c={c} it={it} />;
      case "digest":
        return <Digest c={c} items={it.items} />;
      case "message":
        return <OneMessage c={c} item={it.item} />;
      case "forward":
        return <ForwardTo c={c} item={it.item} />;
      default:
        return null;
    }
  };
  const content = body();
  return (
    content && (
      <Modal
        key={it.kind}
        label={
          it.kind === "note" && it.list === "decisions"
            ? "Chốt quyết định"
            : titles[it.kind]
        }
        close={() => c.show(null)}
      >
        {content}
      </Modal>
    )
  );
}
export function DeskDialogs() {
  const d = useDesk()!,
    it = d.dialog,
    clear = d.warn;
  const kind = it?.kind;
  useEffect(() => clear(""), [kind, clear]);
  if (!it) return null;
  const content =
    it.kind === "new" ? (
      <NewGroup d={d} it={it} />
    ) : it.kind === "direct" ? (
      <Direct d={d} />
    ) : it.kind === "replies" ? (
      <Replies d={d} />
    ) : it.kind === "arrange" ? (
      <Arrange d={d} id={it.room} />
    ) : it.kind === "keys" ? (
      <dl className="cr-keys">
        {keys.map(([k, what]) => (
          <div key={k}>
            <dt>
              <kbd>{k}</kbd>
            </dt>
            <dd>{what}</dd>
          </div>
        ))}
      </dl>
    ) : null;
  return (
    content && (
      <Modal key={it.kind} label={titles[it.kind]} close={() => d.show(null)}>
        {content}
      </Modal>
    )
  );
}
