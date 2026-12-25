import { useState } from "react";
import { Plus, Trash2 } from "lucide-react";
import { area, windows, type Measure } from "../../../lib/group/chat-parts";
import { people, person } from "../../../lib/group/chat-people";
import { phoneOf } from "../../../lib/group/chat-prefs";
import { memberName } from "../../../lib/group/chat-rooms";
import type { Current, Draft } from "./context";
import { Bottom, today } from "./parts";
import { useDevice } from "./store";

const send = async (c: Current, part: Draft["part"], internal: boolean) => {
  if (await c.say(c.room.id, { text: "", internal, part })) c.show(null);
};
function Readers({ c }: { c: Current }) {
  return c.split ? (
    <small>
      {c.side === "in"
        ? "Chỉ nhân viên thấy."
        : c.outside.join(", ") + " sẽ đọc được."}
    </small>
  ) : null;
}
const colleagues = (c: Current) =>
  c.room.members.filter((m) => !m.outside).map((m) => m.id);

export function ContactForm({ c }: { c: Current }) {
  const { phones } = useDevice(),
    // A dealer only knows the people of this room.
    known = c.me.outside
      ? c.room.members.map((m) => m.id)
      : people.map((p) => p.id),
    [who, pick] = useState(""),
    [name, call] = useState(""),
    [job, work] = useState(""),
    [phone, dial] = useState(""),
    number = phoneOf(phone);
  return (
    <form
      className="cw-form"
      onSubmit={(e) => {
        e.preventDefault();
        void send(
          c,
          {
            kind: "contact",
            name,
            ...(job.trim() ? { job } : {}),
            ...(number ? { phone: number } : {}),
          },
          c.side === "in",
        );
      }}
    >
      <label>
        Chọn từ danh bạ
        <select
          value={who}
          onChange={(e) => {
            const id = e.target.value;
            pick(id);
            call(id ? memberName(c.room, id) : "");
            work(person(id)?.team ?? "");
            dial(phones[id] ?? "");
          }}
        >
          <option value="">Người khác, tự nhập</option>
          {known.map((id) => (
            <option key={id} value={id}>
              {memberName(c.room, id)}
            </option>
          ))}
        </select>
      </label>
      <label>
        Tên
        <input
          required
          maxLength={60}
          value={name}
          onChange={(e) => call(e.target.value)}
        />
      </label>
      <label>
        Công việc hoặc đơn vị
        <input
          maxLength={60}
          placeholder="Ví dụ: Tổ lắp đặt"
          value={job}
          onChange={(e) => work(e.target.value)}
        />
      </label>
      <label>
        Số điện thoại
        <input
          type="tel"
          inputMode="tel"
          maxLength={20}
          value={phone}
          onChange={(e) => dial(e.target.value)}
        />
      </label>
      {!!phone.trim() && !number && (
        <small role="alert">Số chưa đúng. Ví dụ 0900 000 000.</small>
      )}
      <small>Chỉ gửi số khi người đó đã đồng ý.</small>
      <Readers c={c} />
      <Bottom
        d={c}
        ok="Gửi danh thiếp"
        no={!name.trim() || (!!phone.trim() && !number)}
      />
    </form>
  );
}

// Outside people only get the place of the project this room is about.
export const placesFor = (
  c: Pick<Current, "v" | "room" | "side">,
): Current["v"]["projects"] => {
  const own =
      c.room.kind === "project"
        ? c.room.id
        : c.room.link?.kind === "project"
          ? c.room.link.id
          : "",
    list = c.v.projects.filter((p) => c.side === "in" || p.id === own);
  return [
    ...list.filter((p) => p.id === own),
    ...list.filter((p) => p.id !== own),
  ];
};
export function PlacePick({ c }: { c: Current }) {
  return (
    <>
      <div className="cw-results">
        {placesFor(c).map((p) => (
          <button
            className="cr-item"
            key={p.id}
            onClick={() =>
              void send(
                c,
                {
                  kind: "place",
                  project: p.id,
                  name: p.name,
                  address: p.address,
                },
                c.side === "in",
              )
            }
          >
            <span>
              {p.name}
              <small>{p.address}</small>
            </span>
          </button>
        ))}
      </div>
      {c.error && <p role="alert">{c.error}</p>}
      <small>
        Chạm một công trình là gửi ngay. Địa chỉ lấy từ hồ sơ, không dùng định
        vị của điện thoại.
      </small>
      <Readers c={c} />
    </>
  );
}

type Row = { key: number; name: string; w: string; h: string; count: string };
const whole = (s: string, max: number) => {
  const n = /^\d+$/.test(s.trim()) ? Number(s) : 0;
  return n >= 1 && n <= max ? n : 0;
};
export function MeasureForm({ c, from }: { c: Current; from?: Measure }) {
  const [place, at] = useState(from?.place ?? ""),
    [note, write] = useState(from?.note ?? ""),
    [rows, set] = useState<Row[]>(() =>
      from
        ? from.rows.map((r, key) => ({
            key,
            name: r.name,
            w: "" + r.w,
            h: "" + r.h,
            count: "" + r.count,
          }))
        : [{ key: 0, name: "Ô 1", w: "", h: "", count: "1" }],
    ),
    read = rows.map((r) => ({
      name: r.name.trim(),
      w: whole(r.w, 20000),
      h: whole(r.h, 20000),
      count: whole(r.count, 999),
    })),
    good = read.every((r) => r.name && r.w && r.h && r.count),
    change = (key: number, part: Partial<Row>) =>
      set(rows.map((r) => (r.key === key ? { ...r, ...part } : r)));
  return (
    <form
      className="cw-form"
      onSubmit={(e) => {
        e.preventDefault();
        void send(
          c,
          {
            kind: "measure",
            place,
            rows: read,
            ...(note.trim() ? { note } : {}),
          },
          c.side === "in",
        );
      }}
    >
      <label>
        Nơi đo
        <input
          data-first
          required
          maxLength={100}
          placeholder="Ví dụ: Tầng 2, phòng ngủ"
          value={place}
          onChange={(e) => at(e.target.value)}
        />
      </label>
      {rows.map((r, n) => (
        <fieldset className="cr-measure" key={r.key}>
          <legend>Ô thứ {n + 1}</legend>
          <label>
            Tên ô
            <input
              required
              maxLength={60}
              value={r.name}
              onChange={(e) => change(r.key, { name: e.target.value })}
            />
          </label>
          <label>
            Rộng (mm)
            <input
              required
              inputMode="numeric"
              maxLength={5}
              value={r.w}
              onChange={(e) => change(r.key, { w: e.target.value })}
            />
          </label>
          <label>
            Cao (mm)
            <input
              required
              inputMode="numeric"
              maxLength={5}
              value={r.h}
              onChange={(e) => change(r.key, { h: e.target.value })}
            />
          </label>
          <label>
            Số bộ
            <input
              required
              inputMode="numeric"
              maxLength={3}
              value={r.count}
              onChange={(e) => change(r.key, { count: e.target.value })}
            />
          </label>
          {rows.length > 1 && (
            <button
              type="button"
              aria-label={"Bỏ ô thứ " + (n + 1)}
              onClick={() => set(rows.filter((x) => x !== r))}
            >
              <Trash2 size={16} />
            </button>
          )}
        </fieldset>
      ))}
      {rows.length < 20 && (
        <button
          type="button"
          className="cr-link"
          onClick={() =>
            set([
              ...rows,
              {
                key: Math.max(...rows.map((r) => r.key)) + 1,
                name: "Ô " + (rows.length + 1),
                w: "",
                h: "",
                count: "1",
              },
            ])
          }
        >
          <Plus size={14} />
          Thêm ô
        </button>
      )}
      <label>
        Ghi chú
        <textarea
          rows={2}
          maxLength={300}
          placeholder="Tường, sàn, hướng mở…"
          value={note}
          onChange={(e) => write(e.target.value)}
        />
      </label>
      {good && (
        <p className="cr-sum" role="status">
          Tổng {windows(read)} · {area(read)}
        </p>
      )}
      <small>
        Số đo để trao đổi, chưa phải bản vẽ sản xuất và không đổi báo giá.
      </small>
      <Readers c={c} />
      <Bottom d={c} ok="Gửi phiếu đo" no={!place.trim() || !good} />
    </form>
  );
}

const inDays = (n: number) =>
  new Date(Date.parse(today() + "T00:00:00Z") + n * 86400000)
    .toISOString()
    .slice(0, 10);
export function TaskForm({ c, text }: { c: Current; text?: string }) {
  const [what, write] = useState((text ?? "").slice(0, 180)),
    [owner, give] = useState(""),
    [due, on] = useState("");
  return (
    <form
      className="cw-form"
      onSubmit={(e) => {
        e.preventDefault();
        void send(c, { kind: "task", text: what, owner, due }, true);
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
      <label>
        Giao cho
        <select required value={owner} onChange={(e) => give(e.target.value)}>
          <option value="">Chọn nhân viên</option>
          {colleagues(c).map((id) => (
            <option key={id} value={id}>
              {memberName(c.room, id) + (id === c.me.id ? " (Bạn)" : "")}
            </option>
          ))}
        </select>
      </label>
      <label>
        Hạn
        <input
          type="date"
          required
          min={today()}
          value={due}
          onChange={(e) => on(e.target.value)}
        />
      </label>
      <div className="cw-tabs" role="group" aria-label="Chọn nhanh hạn">
        {(
          [
            [0, "Hôm nay"],
            [1, "Ngày mai"],
            [3, "3 ngày nữa"],
            [7, "1 tuần nữa"],
          ] as const
        ).map(([n, label]) => (
          <button
            key={n}
            type="button"
            aria-pressed={due === inDays(n)}
            onClick={() => on(inDays(n))}
          >
            {label}
          </button>
        ))}
      </div>
      <small>
        Thẻ việc hiện trong phòng{c.split ? " ở ngăn Nội bộ" : ""}. Tới hạn,
        việc hiện ở “Việc của tôi hôm nay” của người nhận.
      </small>
      <Bottom d={c} ok="Giao việc" no={!what.trim() || !owner || !due} />
    </form>
  );
}
export function AskForm({ c, text }: { c: Current; text?: string }) {
  const others = colleagues(c).filter((id) => id !== c.me.id),
    [what, write] = useState((text ?? "").slice(0, 300)),
    [to, pick] = useState(
      // Suggests someone in charge; the sender may choose another person.
      () =>
        others.find((id) =>
          ["director", "manager"].includes(person(id)?.role ?? ""),
        ) ??
        others[0] ??
        "",
    );
  if (!others.length)
    return <p className="vc-empty">Phòng này chưa có nhân viên khác để hỏi.</p>;
  return (
    <form
      className="cw-form"
      onSubmit={(e) => {
        e.preventDefault();
        void send(c, { kind: "ask", text: what, to }, true);
      }}
    >
      <label>
        Xin duyệt việc gì
        <textarea
          required
          rows={3}
          maxLength={300}
          placeholder="Ví dụ: Cho đi đo lại sáng thứ hai"
          value={what}
          onChange={(e) => write(e.target.value)}
        />
      </label>
      <label>
        Người trả lời
        <select value={to} onChange={(e) => pick(e.target.value)}>
          {others.map((id) => (
            <option key={id} value={id}>
              {memberName(c.room, id)}
              {person(id) ? " · " + person(id)!.team : ""}
            </option>
          ))}
        </select>
      </label>
      <small>
        Dùng cho việc nhỏ cần gật đầu nhanh. Giá, chiết khấu và công nợ vẫn
        duyệt trong CRM.
      </small>
      <Bottom d={c} ok="Gửi xin duyệt" no={!what.trim() || !to} />
    </form>
  );
}
