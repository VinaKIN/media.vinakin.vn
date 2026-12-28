import { useRef, useState } from "react";
import {
  BellRing,
  Check,
  ArrowRight,
  BookOpen,
  Users,
  MessageCircle,
  Sparkles,
} from "lucide-react";
import type { Hub } from "./state";
import type { Thread } from "./logic/inbox";
import type { Message } from "../../lib/group/chat-rooms";
import { customerOf, customerStats } from "./logic/attention";
import { compact, link } from "./logic/overview";
import { promiseIn, reminderTime } from "./logic/guided";

export function FirstSteps({
  waiting,
  records,
  assist,
}: {
  waiting: () => void;
  records: () => void;
  assist: () => void;
}) {
  const [open, set] = useState(false);
  return (
    <section className="vg-start">
      <button
        className="vg-help"
        aria-expanded={open}
        onClick={() => set(!open)}
      >
        <BookOpen />{" "}
        {open ? "Thu gọn hướng dẫn" : "Lần đầu dùng? Chỉ tôi từng bước"}
      </button>
      {open && (
        <div className="vg-tips">
          <h3>Bạn muốn làm gì?</h3>
          <button className="vh-line" onClick={waiting}>
            <MessageCircle />
            <span>
              <b>Trả lời khách đang chờ</b>
              <small>
                Chọn cuộc trò chuyện → Trả lời → kiểm tra tên → xác nhận.
              </small>
            </span>
            <ArrowRight />
          </button>
          <button className="vh-line" onClick={records}>
            <Users />
            <span>
              <b>Tìm khách hàng</b>
              <small>Nhập mã hoặc tên. Bấm hồ sơ để mở CRM.</small>
            </span>
            <ArrowRight />
          </button>
          <button className="vh-line" onClick={assist}>
            <Sparkles />
            <span>
              <b>Hỏi riêng trợ lý</b>
              <small>
                Chọn một phòng, bấm Hỏi trợ lý AI. Chỉ bạn thấy câu trả lời.
              </small>
            </span>
            <ArrowRight />
          </button>
          <small>Trong phòng, “Gửi nội bộ” chỉ dành cho đồng nghiệp.</small>
        </div>
      )}
    </section>
  );
}

export function ClientHistory({ h, client }: { h: Hub; client: string }) {
  const s = customerStats(h.x, h.db[client]);
  const rooms = h.threads.filter((t) => customerOf(h.db, t)?.id === client);
  const messages = rooms
    .flatMap((t) =>
      t.messages.filter((m) => !m.recalled && m.text).map((m) => ({ m, t })),
    )
    .sort((a, b) => b.m.at.localeCompare(a.m.at));
  const records = Object.values(h.db).filter(
    (r) =>
      r.customer === client &&
      ["deal", "quote", "activity", "order"].includes(r.kind),
  );
  const tasks = records
    .filter((r) => r.kind === "activity" && h.x.tasks.includes(r))
    .sort((a, b) => a.date.localeCompare(b.date));
  const alert = h.x.alerts.find((a) => a.row.customer === client && a.urgent);
  const next = alert?.row ?? tasks[0];
  return (
    <section className="vg-history">
      <div className="vq-metrics">
        {[
          ["Doanh số", compact(s.sales)],
          ["Đã thu", compact(s.paid)],
          ["Còn thu", compact(s.debt)],
          ["Quá hạn", compact(s.late)],
        ].map(([label, value]) => (
          <div key={label}>
            <small>{label}</small>
            <b>{value}</b>
          </div>
        ))}
      </div>
      {next && (
        <a className="vh-line" href={link(next, h.portable)}>
          <BellRing />
          <span>
            <b>{alert?.title ?? "Lịch gần nhất"}</b>
            <small>
              {next.name} · {next.rep} · {next.id}
            </small>
          </span>
          <ArrowRight />
        </a>
      )}
      <details>
        <summary>Trao đổi liên quan · {messages.length} tin</summary>
        {!rooms.length && <p>Chưa có phòng liên kết trong phạm vi xem.</p>}
        {rooms.map((t) => (
          <a
            className="vh-line"
            key={t.room.id}
            href={h.chatLink(t.room.id)}
            onClick={(e) => {
              if (!h.syncPerson()) e.preventDefault();
            }}
          >
            {t.name} ↗
          </a>
        ))}
        {messages.length > 5 && (
          <small>5 tin gần nhất. Mở phòng để xem đầy đủ.</small>
        )}
        {messages.slice(0, 5).map(({ m, t }) => (
          <p key={t.room.id + m.id}>
            <small>
              {t.name} · {m.internal ? "Nội bộ" : "Cùng khách"}
            </small>
            <br />
            {m.text.slice(0, 160)}
          </p>
        ))}
      </details>
      <details>
        <summary>Hồ sơ bán hàng và hoạt động · {records.length}</summary>
        {["deal", "quote", "order", "activity"].map((k, i) => {
          const rows = records
            .filter((r) => r.kind === k)
            .sort((a, b) => b.date.localeCompare(a.date));
          return (
            <details key={k}>
              <summary>
                {["Cơ hội", "Báo giá", "Đơn hàng", "Hoạt động"][i]} ·{" "}
                {rows.length}
              </summary>
              {rows.map((r) => (
                <a className="vh-line" key={r.id} href={link(r, h.portable)}>
                  <span>
                    <b>
                      {r.id} · {r.name}
                    </b>
                    <small>
                      {r.status} · {r.date}
                    </small>
                  </span>
                  <ArrowRight />
                </a>
              ))}
            </details>
          );
        })}
      </details>
    </section>
  );
}

export function PromiseAction({
  h,
  t,
  message,
}: {
  h: Hub;
  t: Thread;
  message: Message;
}) {
  const [open, set] = useState(false),
    [date, change] = useState(""),
    [error, warn] = useState("");
  const busy = useRef(false);
  if (message.by !== h.me.id || message.recalled || !promiseIn(message.text))
    return null;
  const id = "hen-" + message.id;
  const saved = t.room.reminders.find((r) => r.id === id);
  if (saved)
    return (
      <small className="vg-saved">
        <Check />
        {saved.done ? "Đã xử lý lời hẹn" : "Đã hẹn · " + localTime(saved.at)}
      </small>
    );
  return (
    <section className="vg-promise">
      <button aria-expanded={open} onClick={() => set(!open)}>
        <BellRing />
        {open ? "Để sau" : "Đặt nhắc cho lời hẹn"}
      </button>
      {open && (
        <form
          onSubmit={(e) => {
            e.preventDefault();
            if (busy.current) return;
            const at = reminderTime(date, Date.now());
            if (!at) {
              warn("Chọn ngày và giờ sau hiện tại.");
              return;
            }
            busy.current = true;
            if (
              !h.chat.run({
                op: "remind",
                room: t.room.id,
                id,
                text: message.text.slice(0, 180),
                at,
              })
            ) {
              busy.current = false;
              warn("Chưa đặt được. Kiểm tra lại phòng.");
            }
          }}
        >
          <label>
            Giờ Việt Nam · Nhắc trong nhóm
            <input
              required
              type="datetime-local"
              value={date}
              onChange={(e) => {
                change(e.target.value);
                warn("");
              }}
            />
          </label>
          <small>Chỉ nhắc trong ứng dụng khi đang mở.</small>
          {error && <p role="alert">{error}</p>}
          <button className="vh-primary">Xác nhận lịch nhắc</button>
        </form>
      )}
    </section>
  );
}
export function localTime(at: string) {
  return new Date(at).toLocaleString("vi-VN", {
    timeZone: "Asia/Ho_Chi_Minh",
    hour: "2-digit",
    minute: "2-digit",
    day: "2-digit",
    month: "2-digit",
    year: "numeric",
  });
}

export function Receipt({
  h,
  item,
}: {
  h: Hub;
  item: Hub["handovers"][number];
}) {
  const { row, version, mine, accepted } = item;
  const [busy, set] = useState(false),
    [error, warn] = useState(false);
  const lock = useRef(false);
  return (
    <article className="vg-receipt">
      <a className="vh-line" href={link(row, h.portable)}>
        <span>
          <b>
            {row.name} · {row.id}
          </b>
          <small>
            {row.source || "Chưa ghi nguồn"} ·{" "}
            {row.web?.topic || row.note?.slice(0, 96) || "Chưa ghi nhu cầu"}
          </small>
        </span>
        <ArrowRight />
      </a>
      <b>
        {row.rep || "Chưa phân công"}
        {row.rep ? (accepted ? " · Đã nhận" : " · Chờ nhận") : ""}
      </b>
      <small>Chưa phản hồi khách</small>
      {mine && !accepted && (
        <button
          className="vh-primary"
          disabled={busy}
          onClick={async () => {
            if (lock.current) return;
            lock.current = true;
            set(true);
            warn(false);
            try {
              await h.acknowledge(row.id, version);
            } catch {
              warn(true);
            } finally {
              lock.current = false;
              set(false);
            }
          }}
        >
          {busy ? "Đang lưu…" : "Tôi đã nhận khách"}
        </button>
      )}
      {error && (
        <p role="alert">
          Chưa lưu được. Kiểm tra người phụ trách và tải lại hồ sơ.
        </p>
      )}
    </article>
  );
}
