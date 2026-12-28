import { useState, useLayoutEffect, useRef } from "react";
import { ArrowUpRight, ChevronRight, Inbox, BellRing } from "lucide-react";
import type { Hub } from "./state";
import { Receipt, localTime } from "./Guided";
import { useValue, put, get } from "./state";
import { useNow } from "../../components/chat/rooms/store";
import { parseChannel } from "./ChannelSample";
import { awaiting, attentionRows } from "./logic/attention";
import { link } from "./logic/overview";

function useChannel(h: Hub, name: string) {
  const item = parseChannel(useValue("vh.sample." + h.me.id + "." + name));
  return {
    name,
    error: !item,
    waiting: !item || (!item.messages.length && item.stage !== 4),
  };
}
export function useAttention(h: Hub) {
  const now = useNow();
  const channels = [
    useChannel(h, "Facebook"),
    useChannel(h, "Zalo OA"),
    useChannel(h, "TikTok"),
    useChannel(h, "Email"),
  ].filter((c) => c.waiting);
  const rooms = h.threads
    .filter((t) => awaiting(t.room, t.messages))
    .sort((a, b) =>
      (awaiting(a.room, a.messages)?.at ?? "").localeCompare(
        awaiting(b.room, b.messages)?.at ?? "",
      ),
    );

  const reminders = h.threads.flatMap((t) =>
    t.room.reminders.filter((r) => !r.done).map((r) => ({ r, t })),
  );
  const alerts = attentionRows(h.db, h.x);
  return {
    channels,
    rooms,
    reminders: reminders.filter(({ r }) => r.at <= now),
    pending: reminders.sort((a, b) => a.r.at.localeCompare(b.r.at)),
    alerts,
    count:
      channels.length +
      rooms.length +
      reminders.filter(({ r }) => r.at <= now).length +
      alerts.length,
  };
}
export function FollowUp({
  h,
  items,
  room,
  channel,
  close,
  storage,
  initial,
}: {
  h: Hub;
  items: ReturnType<typeof useAttention>;
  storage: string;
  initial: string;
  room: (id: string, source?: string) => void;
  channel: (id: string) => void;
  close: () => void;
}) {
  const [filter, select] = useState(
    () => get(storage + ".filter", true) || initial,
  );
  const container = useRef<HTMLDivElement>(null);
  useLayoutEffect(() => {
    if (container.current)
      container.current.scrollTop = Number(get(storage + ".top", true)) || 0;
  }, [storage]);
  function choose(s: string) {
    select(s);
    put(storage + ".filter", s, true);
    if (container.current) container.current.scrollTop = 0;
    put(storage + ".top", "0", true);
  }
  const { channels, rooms, alerts, pending: reminders } = items;
  const unclaimed = h.handovers.filter((r) => !r.accepted);
  const tasks = h.todos.filter(({ task }) => !task.done);
  const requests = h.asks.length + h.docs.length + h.pending.length;
  const sourcesMissing =
    channels.some((c) => c.error) || h.chat.error || h.group.error;
  const quietKey = "vh.quiet." + h.me.id,
    quiet = useValue(quietKey) === "1";
  const show = (s: string) => filter === "Tất cả" || filter === s;
  const groups = [
    "Tất cả",
    "Bàn giao",
    "Cuối ngày",
    "CRM",
    ...new Set([
      ...(rooms.length || channels.length ? ["Tin chờ"] : []),
      ...(reminders.length ? ["Nhắc hẹn"] : []),
      ...alerts.map((a) => a.kind),
    ]),
  ];
  return (
    <div
      className="vh-content vh-follow"
      ref={container}
      onScroll={(e) =>
        put(storage + ".top", String(e.currentTarget.scrollTop), true)
      }
    >
      <div className="vq-line">
        <h3>
          <BellRing /> Cần xử lý · {items.count}
        </h3>
        <button onClick={close}>Đóng</button>
      </div>
      <small>
        Đọc tin chưa phải là trả lời. Khách chờ lâu nhất đứng trước trong nhóm
        tin.
      </small>
      <div className="vq-chips">
        {groups.map((s) => (
          <button
            aria-pressed={
              s === filter || (!groups.includes(filter) && s === "Tất cả")
            }
            key={s}
            onClick={() => choose(s)}
          >
            {s}
            {s === "Bàn giao" && " · " + unclaimed.length}
          </button>
        ))}
      </div>
      {sourcesMissing && (
        <p role="alert">Có lỗi nguồn. Danh sách có thể chưa đầy đủ.</p>
      )}
      {filter === "Bàn giao" && (
        <section className="vg-shift">
          <h3>Marketing → Kinh doanh</h3>
          <p>
            {unclaimed.length} chưa nhận ·{" "}
            {h.handovers.length - unclaimed.length} đã nhận và còn chờ trả lời
          </p>
          <small>
            Hồ sơ mới trong phạm vi xem. Chỉ Sale đang phụ trách được xác nhận
            đã nhận.
          </small>
          {[...h.handovers]
            .sort((a, b) => Number(a.accepted) - Number(b.accepted))
            .map((item) => (
              <Receipt key={item.row.id + item.version} h={h} item={item} />
            ))}
          {!h.handovers.length && (
            <p>Chưa có hồ sơ cần bàn giao trong phạm vi xem.</p>
          )}
        </section>
      )}
      {filter === "Cuối ngày" && (
        <section className="vg-shift">
          <h3>Chốt ngày · {h.me.name}</h3>
          <small>
            Việc còn mở khi xem báo cáo. Các nhóm có thể trùng khách.
          </small>
          {[
            ["Tin chờ", rooms.length + channels.length, "Tin chờ phản hồi"],
            ["Bàn giao", unclaimed.length, "Hồ sơ chưa nhận"],
            [
              "Nhắc hẹn",
              reminders.length,
              "Lời hẹn · " + items.reminders.length + " đến hạn",
            ],
            [
              "CRM",
              alerts.length,
              "Cảnh báo CRM · " +
                alerts.filter((a) => a.urgent).length +
                " ưu tiên",
            ],
          ].map(([tab, n, label]) => (
            <button
              key={tab}
              className="vh-line"
              disabled={!n}
              onClick={() => choose(String(tab))}
            >
              <span>{label}</span>
              <b>{n}</b>
              <ChevronRight />
            </button>
          ))}
          <h4>Việc nhóm chưa xong · {tasks.length}</h4>
          {tasks.map(({ room: t, task }) => (
            <button
              key={task.id}
              className="vh-line"
              onClick={() => room(t.id)}
            >
              <span>
                {task.text}
                <small>
                  {t.name} · {task.due}
                </small>
              </span>
              <ChevronRight />
            </button>
          ))}
          <h4>Đang chờ bạn duyệt · {requests}</h4>
          {!!requests && (
            <button
              className="vh-line"
              onClick={() =>
                window.dispatchEvent(
                  new CustomEvent("vh-open", { detail: { tab: "Duyệt" } }),
                )
              }
            >
              Mở các mục cần duyệt <ChevronRight />
            </button>
          )}
          <p>
            Kênh mạng xã hội và email là dữ liệu mẫu. Chưa kết nối nguồn thật.
          </p>
        </section>
      )}
      {items.count === 0 && filter === "Tất cả" && (
        <p>Chưa có việc đến hạn trong các nguồn đang xem.</p>
      )}
      {(show("Tin chờ") || !groups.includes(filter)) && (
        <>
          {rooms.map((t) => (
            <button
              className="vh-line"
              key={t.room.id}
              onClick={() => room(t.room.id)}
            >
              <Inbox />
              <span>
                <b>{t.name}</b>
                <small>
                  Khách chờ phản hồi ·{" "}
                  {t.room.closed ? "Phòng đã đóng" : "Mở cuộc trò chuyện"}
                </small>
              </span>
              <ChevronRight />
            </button>
          ))}
          {channels.map((c) => (
            <button
              className="vh-line"
              key={c.name}
              onClick={() => channel(c.name)}
            >
              <Inbox />
              <span>
                <b>{c.name}</b>
                <small>
                  {c.error
                    ? "Lỗi dữ liệu trên máy"
                    : "Tin mẫu chờ trả lời · Kênh chưa kết nối"}
                </small>
              </span>
              <ChevronRight />
            </button>
          ))}
        </>
      )}
      {(show("Nhắc hẹn") || !groups.includes(filter)) &&
        reminders.map(({ r, t }) => (
          <article key={r.id}>
            <button
              className="vh-line"
              onClick={() =>
                room(
                  t.room.id,
                  r.id.startsWith("hen-") ? r.id.slice(4) : undefined,
                )
              }
            >
              <span>
                {t.name} · {r.text}
                <small>
                  {localTime(r.at)} ·{" "}
                  {items.reminders.some((x) => x.r.id === r.id)
                    ? "Đến hạn"
                    : "Sắp tới"}
                </small>
              </span>
            </button>
            <button
              onClick={() =>
                h.chat.run({ op: "remindDone", room: t.room.id, item: r.id })
              }
            >
              Đã xử lý nhắc hẹn
            </button>
          </article>
        ))}
      {alerts
        .filter(
          (a) => filter === "CRM" || show(a.kind) || !groups.includes(filter),
        )
        .sort((a, b) => Number(b.urgent) - Number(a.urgent))
        .map(({ row, title, kind, urgent }) => (
          <a
            className="vh-line"
            href={link(row, h.portable)}
            key={row.id + kind}
          >
            <span>
              <b>
                {row.name} · {row.id}
              </b>
              <small className={urgent ? "vq-warm" : ""}>
                {kind} · {title}
              </small>
              <small>
                {row.rep || "Chưa phân công"}
                {kind === "Quá hạn phản hồi" && h.role !== "sale"
                  ? " · Quản lý cần xem"
                  : ""}
              </small>
            </span>
            <ArrowUpRight />
          </a>
        ))}
      <p>
        Khách web tính theo giờ làm việc của CRM. Hạn cho các kênh khác · Chưa
        cấu hình
      </p>
      <button
        aria-pressed={quiet}
        onClick={() => put(quietKey, quiet ? "0" : "1")}
      >
        {quiet ? "Bật lại số tin" : "Ẩn số tin khi họp"}
      </button>
    </div>
  );
}
