import { useState } from "react";
import { X, Paperclip, Pin } from "lucide-react";
import type { Hub } from "./state";
import type { Thread } from "./logic/inbox";
import { key } from "./logic/inbox";
import {
  emojis,
  hasOutside,
  memberName,
  type Message,
} from "../../lib/group/chat-rooms";
import type { FileRef } from "../../lib/group/chat-parts";
import { useFile } from "../../components/chat/rooms/files";
import { canShare } from "./logic/inbox";
function Attachment({ file }: { file: FileRef }) {
  const url = useFile(file);
  if (!url)
    return (
      <small>
        {url === null ? "Không có tệp trên thiết bị này" : "Đang đọc tệp…"}
      </small>
    );
  return file.kind === "voice" ? (
    <audio src={url} controls />
  ) : (
    <a
      className="vq-file"
      href={url}
      download={file.kind === "photo" ? "Ảnh.jpg" : file.name}
    >
      {file.kind === "photo" && (
        <picture>
          <img src={url} alt="Ảnh đính kèm" />
        </picture>
      )}
      <Paperclip />
      {file.kind === "photo" ? "Ảnh.jpg" : file.name}
    </a>
  );
}
type Props = { h: Hub; t: Thread; m: Message };
export function RichMessage({ h, t, m }: Props) {
  const ids = t.room.reactions[m.id] ?? {};
  const poll = m.poll;
  return (
    <>
      {t.room.pins.includes(m.id) && (
        <small>
          <Pin /> Đã ghim
        </small>
      )}
      {m.from && <small>Chuyển từ {m.from}</small>}
      {m.part?.kind === "files" &&
        m.part.files.map((f) => <Attachment file={f} key={f.id} />)}
      {poll && (
        <div className="vq-poll">
          <b>{poll.question}</b>
          {poll.options.map((o) => (
            <button
              disabled={poll.closed || t.room.closed}
              key={o.id}
              aria-pressed={o.votes.includes(h.me.id)}
              onClick={() =>
                h.chat.run({
                  op: "vote",
                  room: t.room.id,
                  message: m.id,
                  option: o.id,
                })
              }
            >
              {o.text} · {o.votes.length}
            </button>
          ))}
          {!poll.closed && m.by === h.me.id && (
            <button
              onClick={() =>
                h.chat.run({ op: "endPoll", room: t.room.id, message: m.id })
              }
            >
              Kết thúc bình chọn
            </button>
          )}
        </div>
      )}
      {Object.keys(ids).length > 0 && (
        <span>{Object.values(ids).join(" ")}</span>
      )}
    </>
  );
}
export function MessageActions({
  h,
  t,
  m,
  close,
  ask,
  task,
}: { close: () => void; ask: () => void; task: () => void } & Props) {
  const [mode, set] = useState(""),
    [when, date] = useState(""),
    [target, select] = useState(""),
    [note, tell] = useState("");
  const room = t.room.id,
    message = m.id;
  const stored = t.room.messages.some((x) => x.id === message);
  const plain = !!m.text && !m.part && !m.card && !m.poll;
  const source = t.room.link && h.db[t.room.link.id];
  const options = h.threads.filter(
    (x) =>
      x.room.id !== room &&
      !x.room.closed &&
      !hasOutside(x.room) &&
      x.room.kind !== "project" &&
      (!t.room.link || (source && canShare(source, x.room, h.db))),
  );
  function finish(ok: boolean) {
    if (ok) close();
    else tell("Chưa lưu được. Kiểm tra quyền và trạng thái phòng.");
  }
  return (
    <section className="vh-content vq-guide">
      <div className="vq-line">
        <b>{memberName(t.room, m.by)}</b>
        <button onClick={close} aria-label="Đóng thao tác">
          <X />
        </button>
      </div>
      <p>{m.text.slice(0, 140) || "Tin kèm nội dung"}</p>
      {stored && (
        <div className="vq-chips">
          {emojis.map((emoji) => (
            <button
              key={emoji}
              onClick={() =>
                finish(h.chat.run({ op: "react", room, message, emoji }))
              }
            >
              {emoji}
            </button>
          ))}
        </div>
      )}
      <div className="vq-chips">
        {m.text && (
          <button
            onClick={async () => {
              try {
                await navigator.clipboard.writeText(m.text);
                tell("Đã sao chép");
              } catch {
                tell("Trình duyệt không cho sao chép.");
              }
            }}
          >
            Sao chép
          </button>
        )}
        {stored && (
          <button
            onClick={() => finish(h.chat.run({ op: "pin", room, message }))}
          >
            {t.room.pins.includes(message) ? "Bỏ ghim" : "Ghim tin"}
          </button>
        )}
        <button onClick={task}>Giao việc</button>
        <button onClick={() => set("remind")}>Nhắc hẹn</button>
        <button onClick={ask}>Hỏi trợ lý AI</button>
        {plain && t.room.kind !== "project" && (
          <button onClick={() => set("forward")}>Chuyển tiếp</button>
        )}
        {stored && m.by === h.me.id && (
          <button onClick={() => set("recall")}>Thu hồi</button>
        )}
      </div>
      {mode === "forward" && (
        <>
          <p>Chỉ chuyển văn bản đến nhóm nội bộ được phép.</p>
          <select
            aria-label="Chọn nhóm nhận"
            value={target}
            onChange={(e) => select(e.target.value)}
          >
            <option value="">Chọn nhóm nhận</option>
            {options.map((o) => (
              <option key={o.room.id} value={o.room.id}>
                {o.name}
              </option>
            ))}
          </select>
          <button
            disabled={!options.some((o) => o.room.id === target)}
            onClick={() =>
              finish(
                h.chat.run({
                  op: "forward",
                  room: target,
                  from: t.name.slice(0, 120),
                  text: m.text,
                  id: key(),
                }),
              )
            }
          >
            Xác nhận chuyển
          </button>
        </>
      )}
      {mode === "recall" && (
        <>
          <p>Thu hồi tin này với mọi thành viên?</p>
          <button
            onClick={() => finish(h.chat.run({ op: "recall", room, message }))}
          >
            Xác nhận thu hồi
          </button>
        </>
      )}
      {mode === "remind" && (
        <>
          <label>
            Ngày giờ nhắc · giờ Việt Nam
            <input
              type="datetime-local"
              value={when}
              onChange={(e) => date(e.target.value)}
            />
          </label>
          <button
            disabled={!when}
            onClick={() => {
              const at = new Date(when + "+07:00");
              if (
                !Number.isFinite(at.getTime()) ||
                at.getTime() <= Date.now()
              ) {
                tell("Chọn thời điểm sau hiện tại.");
                return;
              }
              finish(
                h.chat.run({
                  op: "remind",
                  room,
                  id: key(),
                  text: (m.text || "Xem lại tin nhắn").slice(0, 180),
                  at: at.toISOString(),
                }),
              );
            }}
          >
            Đặt nhắc hẹn
          </button>
        </>
      )}
      {note && <p role="status">{note}</p>}
    </section>
  );
}
export function QuickPoll({
  create,
  close,
}: {
  create: (question: string, options: string[]) => void;
  close: () => void;
}) {
  const [question, set] = useState(""),
    [options, write] = useState("");
  const values = options
    .split("\n")
    .map((x) => x.trim())
    .filter(Boolean);
  const valid =
    values.length >= 2 &&
    values.length <= 10 &&
    values.every((s) => s.length <= 100) &&
    new Set(values.map((o) => o.toLowerCase())).size === values.length;
  return (
    <form
      className="vh-content vq-guide"
      onSubmit={(e) => {
        e.preventDefault();
        if (valid && question.trim()) create(question.trim(), values);
      }}
    >
      <div className="vq-line">
        <b>Bình chọn nội bộ</b>
        <button type="button" onClick={close}>
          Hủy
        </button>
      </div>
      <label>
        Câu hỏi
        <input
          required
          maxLength={200}
          value={question}
          onChange={(e) => set(e.target.value)}
        />
      </label>
      <label>
        Mỗi dòng một lựa chọn
        <textarea
          rows={4}
          value={options}
          onChange={(e) => write(e.target.value)}
        />
      </label>
      {!valid && <p>Cần 2–10 lựa chọn khác nhau, mỗi dòng tối đa 100 ký tự.</p>}
      <button className="vh-primary" disabled={!valid || !question.trim()}>
        Tạo bình chọn
      </button>
    </form>
  );
}
