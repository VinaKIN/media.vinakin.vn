import { Pin, X } from "lucide-react";
import { initials, type Thread } from "./logic/inbox";
import { avatarTone } from "./logic/heads";

export function Heads({
  rooms,
  quiet,
  current,
  open,
  dismiss,
}: {
  rooms: Thread[];
  quiet: boolean;
  current?: string;
  open: (id: string) => void;
  dismiss: (id: string) => void;
}) {
  if (!rooms.length) return null;
  return (
    <div className="vh-heads" role="group" aria-label="Chuyển hội thoại">
      {rooms.map((t) => {
        const id = t.room.id;
        const badge = !quiet && t.unread > 0;
        return (
          <div className="vh-avatar" key={id}>
            <button
              type="button"
              className={"vh-head" + (t.pinned ? " vh-pin" : "")}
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
            <button
              type="button"
              className="vh-dismiss"
              aria-label={"Tắt bong bóng " + t.name}
              title={"Tắt bong bóng " + t.name}
              onClick={() => dismiss(id)}
            >
              <X aria-hidden="true" />
            </button>
          </div>
        );
      })}
    </div>
  );
}
