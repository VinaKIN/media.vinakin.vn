import { Pin } from "lucide-react";
import { initials, type Thread } from "./logic/inbox";
import { avatarTone } from "./logic/heads";

export function Heads({
  rooms,
  quiet,
  current,
  open,
}: {
  rooms: Thread[];
  quiet: boolean;
  current?: string;
  open: (id: string) => void;
}) {
  if (!rooms.length) return null;
  return (
    <div className="vh-heads" role="group" aria-label="Chuyển hội thoại">
      {rooms.map((t) => {
        const id = t.room.id;
        const badge = !quiet && t.unread > 0;
        return (
          <button
            type="button"
            className={"vh-head" + (t.pinned ? " vh-pin" : "")}
            key={id}
            data-room={id}
            data-tone={avatarTone(id)}
            aria-label={
              "Mở " +
              t.name +
              (t.pinned ? " · Đã ghim" : "") +
              (badge ? " · " + t.unread + " chưa đọc" : "")
            }
            aria-pressed={current === id}
            onClick={() => open(id)}
          >
            <span aria-hidden="true">{initials(t.name)}</span>
            {badge && <em>{t.unread > 99 ? "99+" : t.unread}</em>}
            {t.pinned && <Pin aria-hidden="true" />}
            <span aria-hidden="true" className="vh-hint">
              {t.name}
            </span>
          </button>
        );
      })}
    </div>
  );
}
