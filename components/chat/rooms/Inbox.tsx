import { useState } from "react";
import {
  Archive,
  AtSign,
  BellOff,
  ClipboardCheck,
  Ellipsis,
  Pin,
  Search,
  UserRoundPlus,
  UsersRound,
} from "lucide-react";
import { labels } from "../../../lib/group/chat-prefs";
import { fold } from "../../../lib/group/chat-work";
import { hasOutside } from "../../../lib/group/chat-rooms";
import { callsMe, textOf } from "../../../lib/group/chat-view";
import { useDesk, type Entry } from "./context";
import { useDevice } from "./store";
import { Today } from "./Today";
import { Avatar, brief } from "./parts";

const kinds = [
  ["calls", "Nhắc tôi"],
  ["review", "Chờ duyệt"],
  ["group", "Nhóm"],
  ["project", "Công trình"],
  ["direct", "Chat riêng"],
  ["outside", "Có người ngoài"],
  ["archived", "Đã lưu trữ"],
] as const;

export function Inbox({
  chosen,
  review,
}: {
  chosen?: string;
  review: (e: Entry) => boolean;
}) {
  const d = useDesk()!,
    [query, search] = useState(""),
    [fresh, only] = useState(false),
    [sort, by] = useState("");
  const { drafts } = useDevice(),
    needle = fold(query),
    p = d.prefs;
  const shown = d.entries.filter((e) => {
    const id = e.room.id;
    if (
      sort === "archived"
        ? !p.archived.includes(id)
        : !needle && p.archived.includes(id)
    )
      return false;
    if (fresh && !e.unread) return false;
    if (
      sort === "calls" &&
      !e.items.some((i) => callsMe(i, d.me.id, d.v.position))
    )
      return false;
    if (sort === "review" && !review(e)) return false;
    if (["group", "project", "direct"].includes(sort) && e.room.kind !== sort)
      return false;
    if (sort === "outside" && !hasOutside(e.room)) return false;
    if (sort.startsWith("nhan-") && p.labels[id] !== sort.slice(5))
      return false;
    return (
      !needle ||
      fold(e.title).includes(needle) ||
      e.items.some((i) => fold(textOf(i)).includes(needle))
    );
  });
  return (
    <section className="vc-inbox" aria-label="Hộp thư">
      <div className="vc-inbox-head">
        <div className="cr-find">
          <label className="vc-search">
            <Search size={15} />
            <input
              type="search"
              placeholder="Tìm kiếm"
              aria-label="Tìm cuộc trò chuyện, tin nhắn"
              value={query}
              onChange={(e) => search(e.target.value)}
            />
          </label>
          {!d.me.outside && (
            <>
              <button
                className="vc-icon"
                title="Nhắn riêng với đồng nghiệp"
                aria-label="Nhắn riêng với đồng nghiệp"
                onClick={() => d.show({ kind: "direct" })}
              >
                <UserRoundPlus size={18} />
              </button>
              <button
                className="vc-icon"
                title="Tạo nhóm"
                aria-label="Tạo nhóm"
                onClick={() => d.show({ kind: "new" })}
              >
                <UsersRound size={18} />
              </button>
            </>
          )}
        </div>
        <div className="vc-tabs">
          <button aria-pressed={!fresh} onClick={() => only(false)}>
            Tất cả
          </button>
          <button aria-pressed={fresh} onClick={() => only(true)}>
            Chưa đọc
          </button>
          <select
            aria-label="Phân loại"
            className={sort ? "on" : ""}
            value={sort}
            onChange={(e) => by(e.target.value)}
          >
            <option value="">Phân loại</option>
            {kinds.map(([k, name]) => (
              <option key={k} value={k}>
                {name}
              </option>
            ))}
            {labels.map((l) => (
              <option key={l.id} value={"nhan-" + l.id}>
                Nhãn {l.name}
              </option>
            ))}
          </select>
        </div>
      </div>
      <div className="vc-scroll">
        {!d.me.outside && !needle && !fresh && !sort && (
          <Today review={review} />
        )}
        {shown.map((e) => {
          const id = e.room.id,
            last = e.items.at(-1),
            label = labels.find((l) => l.id === p.labels[id]),
            slot = d.me.id + "." + id,
            draft = id !== chosen && (drafts[slot] || drafts[slot + ".ngoai"]);
          return (
            <div className="cr-row" key={id}>
              <button
                className="vc-thread"
                aria-current={id === chosen ? "true" : undefined}
                onClick={() => d.open(id)}
              >
                <Avatar label={e.title} />
                <span className="vc-thread-text">
                  <span>
                    <strong className={e.unread ? "cr-new" : ""}>
                      {e.title}
                    </strong>
                    <time>{brief(last?.at ?? e.room.at, d.now)}</time>
                  </span>
                  <span>
                    <small>
                      {draft
                        ? "[Chưa gửi] " + draft
                        : last
                          ? (last.mine
                              ? "Bạn: "
                              : e.room.kind === "direct"
                                ? ""
                                : last.who + ": ") + textOf(last)
                          : "Chưa có tin nhắn"}
                    </small>
                    <i className="cr-marks">
                      {p.pins.includes(id) && <Pin size={12} />}
                      {e.quiet && <BellOff size={12} />}
                      {p.archived.includes(id) && <Archive size={12} />}
                      {!!e.calls && <AtSign size={13} className="cr-call" />}
                      {!!e.unread && (
                        <b className={e.quiet ? "cr-dim" : ""}>
                          {e.unread > 99 ? "99+" : e.unread}
                        </b>
                      )}
                    </i>
                  </span>
                  {(label || review(e) || hasOutside(e.room)) && (
                    <span className="cr-tags">
                      {label && (
                        <em style={{ color: label.color }}>● {label.name}</em>
                      )}
                      {review(e) && (
                        <em>
                          <ClipboardCheck size={12} />
                          Cần bạn duyệt
                        </em>
                      )}
                      {hasOutside(e.room) && e.room.kind !== "project" && (
                        <em className="cr-out">Có người ngoài</em>
                      )}
                    </span>
                  )}
                </span>
              </button>
              <button
                className="vc-icon cr-more"
                aria-label={"Sắp xếp " + e.title}
                title="Ghim, nhãn, tắt thông báo"
                onClick={() => d.show({ kind: "arrange", room: id })}
              >
                <Ellipsis size={16} />
              </button>
            </div>
          );
        })}
        {!shown.length && (
          <p className="vc-empty">Không có cuộc trò chuyện phù hợp.</p>
        )}
      </div>
    </section>
  );
}
