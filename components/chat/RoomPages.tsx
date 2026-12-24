import { useState } from "react";
import {
  Plus,
  ChevronRight,
  Search,
  MessagesSquare,
  ClipboardCheck,
  FileText,
  Users,
  MapPin,
  CircleCheck,
  LockKeyhole,
  SquareCheckBig,
} from "lucide-react";
import { eventLabel, mediaHead, titles } from "../../lib/group/model";
import {
  dateLabel,
  fold,
  handles,
  jumpRoom,
  late,
  localTime,
  matchingRooms,
  roomsFor,
  roomSummary,
  type Section,
} from "../../lib/group/chat-work";
import { people } from "../../lib/group/chat-people";
import { useDesk } from "./rooms/context";
import { PersonRow } from "./rooms/parts";
import type { AgendaProps } from "./Agenda";
const guides = [
  [
    "Duyệt mẫu và bản vẽ",
    "Mở phòng công trình, chọn biểu tượng thông tin để đối chiếu màu, nhiệt độ ánh sáng và phiên bản. QLKD duyệt trước, Giám đốc duyệt sau. Khi trả mẫu cần nêu lý do.",
  ],
  [
    "Bảo vệ công trình",
    "Kiểm tra hạn bảo vệ trong hồ sơ trước khi trình hoặc duyệt mẫu. Khi bản vẽ được cập nhật, cần trình lại mẫu tương ứng.",
  ],
  [
    "Chia sẻ với đại lý",
    "Chọn Nội bộ khi trao đổi trong đội. Chỉ chuyển sang Cùng đại lý sau khi kiểm tra nội dung và tệp đã chọn. Nhắc tên không cấp thêm quyền xem.",
  ],
  [
    "Giao việc từ tin nhắn",
    "Bấm dấu ba chấm trên tin nhắn, chọn Giao việc. Kiểm tra người phụ trách và thời hạn trước khi lưu. Việc trong bản demo chỉ có trên trình duyệt này.",
  ],
];
export function RoomPages({
  page,
  v,
  items,
  edit,
  go,
  initialQuery,
}: { page: Section; initialQuery: string } & AgendaProps) {
  const [query, search] = useState(page === "files" ? initialQuery : "");
  const [filter, select] = useState(
    page === "reviews" && initialQuery ? initialQuery : "Tất cả",
  );
  const needle = fold(query);
  const desk = useDesk();
  const rooms = roomsFor(v, desk?.me.name);
  const matched = matchingRooms(v, query);
  const searchBox = (
    <label className="vc-search">
      <Search size={17} />
      <input
        type="search"
        placeholder="Tìm kiếm…"
        aria-label="Tìm trong danh sách"
        value={query}
        onChange={(e) => search(e.target.value)}
      />
    </label>
  );
  function tabs(labels: string[]) {
    return (
      <div className="cw-tabs">
        {labels.map((k) => (
          <button key={k} aria-pressed={filter === k} onClick={() => select(k)}>
            {k}
          </button>
        ))}
      </div>
    );
  }
  const empty = <p className="vc-empty">Chưa có mục phù hợp.</p>;
  if (page === "knowledge") {
    const rows = guides.filter((g) => fold(g.join(" ")).includes(needle));
    return (
      <>
        {searchBox}
        {rows.map(([name, summary]) => (
          <details key={name} className="cw-card">
            <summary>{name}</summary>
            <p>{summary}</p>
          </details>
        ))}
        {!rows.length && empty}
        <button
          className="cw-secondary"
          onClick={() => go({ label: "Tệp", page: "files" })}
        >
          <FileText size={15} />
          Tìm tài liệu theo thương hiệu
        </button>
      </>
    );
  }
  if (page === "files") {
    const media = v.media.filter((m) =>
      fold(m.brand + " " + m.kind).includes(needle),
    );
    return (
      <>
        {searchBox}
        <p className="cw-hint">
          Danh mục phiên bản demo · Chỉ có thông tin tệp, chưa có bản tải về.
        </p>
        {media.map((m) => {
          const locked = mediaHead(v.media, m)?.id !== m.id;
          const shared = rooms.filter((r) =>
            r.t.events.some(
              (e) => e.action.op === "message" && e.action.asset === m.id,
            ),
          );
          return (
            <details className="cw-card" key={m.id}>
              <summary>
                {m.brand} · {m.kind} · v{m.version} {locked ? " · Đã khóa" : ""}
              </summary>
              <p>
                Ngày phát hành {dateLabel(localTime(m.at))} ·{" "}
                {locked ? "Đã có phiên bản mới" : "Phiên bản hiện hành"}
              </p>
              <small>Đã chia sẻ trong {shared.length} phòng</small>
              {shared.map(({ p }) => (
                <button
                  key={p.id}
                  className="cw-entry"
                  onClick={() => go(jumpRoom(p))}
                >
                  {p.name}
                  <ChevronRight size={16} />
                </button>
              ))}
            </details>
          );
        })}
        {!media.length && empty}
      </>
    );
  }
  if (page === "people")
    return (
      <>
        {searchBox}
        {[...new Set(people.map((p) => p.team))].map((team) => {
          const list = people.filter(
            (p) =>
              p.team === team && fold(p.name + " " + team).includes(needle),
          );
          return (
            !!list.length && (
              <section key={team} className="cw-card">
                <h3>{team}</h3>
                {list.map((p) => (
                  <PersonRow
                    key={p.id}
                    name={p.name}
                    me={p.id === desk?.me.id}
                    outside={p.outside}
                    info={p.role ? titles[p.role] : p.team}
                  >
                    {desk &&
                      !desk.me.outside &&
                      !p.outside &&
                      p.id !== desk.me.id && (
                        <button
                          className="cw-secondary"
                          onClick={() => desk.direct(p.id)}
                        >
                          Nhắn riêng
                        </button>
                      )}
                  </PersonRow>
                ))}
              </section>
            )
          );
        })}
        <p className="cw-hint">Tên người và đại lý là tên minh họa.</p>
      </>
    );
  if (page === "inbox") {
    const entries = Array.from(v.events)
      .reverse()
      .filter((e) => {
        const a = e.action;
        return (
          (filter === "Tất cả" ||
            (filter === "Nghiệp vụ"
              ? a.op !== "message"
              : a.op === "message" &&
                (filter === "Nhắc tôi"
                  ? a.text.includes(handles[v.position]) ||
                    (!!desk && a.text.includes("@" + desk.me.name))
                  : true))) &&
          fold(eventLabel(a)).includes(needle)
        );
      });
    return (
      <>
        {searchBox}
        {tabs(["Tất cả", "Tin nhắn", "Nhắc tôi", "Nghiệp vụ"])}
        {entries.map((e) => {
          const p = v.projects.find((p) => p.id === e.project);
          return (
            p && (
              <button
                key={e.id}
                className="cw-entry cw-card"
                onClick={() => go(jumpRoom(p))}
              >
                {e.action.op === "message" ? (
                  e.action.internal ? (
                    <LockKeyhole size={17} />
                  ) : (
                    <MessagesSquare size={17} />
                  )
                ) : (
                  <ClipboardCheck size={17} />
                )}
                <span>
                  {p.name} · {titles[e.position]}
                  <small>{eventLabel(e.action)}</small>
                </span>
                <time>{localTime(e.at).slice(11)}</time>
              </button>
            )
          );
        })}
        {!entries.length && empty}
      </>
    );
  }
  if (page === "insights") {
    const stats = [
      ["Công trình", rooms.length],
      ["Chờ bạn duyệt", rooms.filter((r) => r.review).length],
      ["Đã đặt hàng", rooms.filter((r) => r.t.phase >= 6).length],
      ["Quá hạn", items.filter((w) => late(v, w)).length],
    ];
    return (
      <>
        <div className="cw-stats">
          {stats.map(([name, value]) => (
            <section key={name} className="cw-card">
              <small>{name}</small>
              <strong>{value}</strong>
            </section>
          ))}
        </div>
        <h3>Tiến độ công trình</h3>
        {rooms.map(({ p, t }) => (
          <button
            key={p.id}
            className="cw-entry"
            onClick={() => go(jumpRoom(p))}
          >
            <span>
              {p.name}
              <small>
                {t.label} · Bước {t.phase + 1}/9
              </small>
              <progress max={9} value={t.phase + 1} />
            </span>
            <ChevronRight size={16} />
          </button>
        ))}
        <p className="cw-hint">
          Tổng báo giá phát hành trong các phòng được xem
        </p>
        <h2>
          {rooms.reduce((s, r) => s + r.t.amount, 0).toLocaleString("vi-VN")} đ
        </h2>
      </>
    );
  }
  if (page === "map") {
    const place = (s: string) => s.split(",").at(-1)?.trim() || s;
    return (
      <>
        {searchBox}
        {Array.from(new Set(matched.map((r) => place(r.p.address)))).map(
          (name) => (
            <div key={name} className="cw-card">
              <h3>
                <MapPin size={18} />
                {name}
              </h3>
              {matched
                .filter((r) => place(r.p.address) === name)
                .map(({ p, t }) => (
                  <button
                    className="cw-entry"
                    key={p.id}
                    onClick={() => go(jumpRoom(p))}
                  >
                    <span>
                      {p.name}
                      <small>
                        {p.address} · {t.label}
                      </small>
                    </span>
                    <ChevronRight size={16} />
                  </button>
                ))}
            </div>
          ),
        )}
        {!matched.length && empty}
      </>
    );
  }
  const review = page === "reviews";
  const list = matched
    .filter((r) =>
      review
        ? filter === "Tất cả"
          ? !!r.t.sample
          : filter === "Cần tôi duyệt"
            ? r.review
            : filter === "Đã duyệt"
              ? r.t.phase >= 4
              : !!r.t.reason
        : true,
    )
    .sort((a, b) => Number(b.review) - Number(a.review));
  return (
    <>
      {searchBox}
      {review && tabs(["Tất cả", "Cần tôi duyệt", "Đã duyệt", "Đã trả"])}
      {list.map(({ p, t, review: mine }) => (
        <div key={p.id} className="cw-card">
          <div className="cw-heading">
            <h3>{p.name}</h3>
            <span className="cw-badge">
              {mine ? "Cần bạn duyệt" : t.reason ? "Đã trả mẫu" : t.label}
            </span>
          </div>
          <p>
            {p.brand} · {p.address} · {p.partner}
          </p>
          <small>
            {roomSummary({ p, t, review: mine, mention: false })} · Bảo vệ đến{" "}
            {dateLabel(localTime(p.until))}
          </small>
          {t.reason && <p>{t.reason}</p>}
          <div className="cw-actions">
            <button
              className="cw-primary"
              onClick={() => go(jumpRoom(p, review))}
            >
              {review ? (
                <CircleCheck size={15} />
              ) : (
                <MessagesSquare size={15} />
              )}
              {review ? (mine ? "Xem và duyệt" : "Chi tiết mẫu") : "Mở phòng"}
            </button>
            <button onClick={() => edit({ kind: "task", project: p.id })}>
              <Plus size={15} />
              Tạo việc
            </button>
            <button onClick={() => go(jumpRoom(p, true))}>
              <Users size={15} />
              Thông tin
            </button>
          </div>
          <div>
            {items
              .filter((w) => w.project === p.id)
              .map((w) => (
                <button
                  className="cw-entry"
                  key={w.id}
                  onClick={() => edit({ kind: w.kind, previous: w })}
                >
                  <SquareCheckBig size={14} />
                  <span>
                    {w.text}
                    <small>
                      {titles[w.owner]} ·{" "}
                      {w.done ? "Đã xong" : dateLabel(w.due)}
                    </small>
                  </span>
                  <ChevronRight size={16} />
                </button>
              ))}
          </div>
        </div>
      ))}
      {!list.length && empty}
    </>
  );
}
