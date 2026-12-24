import { person } from "../../../lib/group/chat-people";
import { stage } from "../../../lib/group/chat-extra";
import { memberName } from "../../../lib/group/chat-rooms";
import { useHub } from "../HubContext";
import { useCurrent } from "./context";

// Where the project stands and who has to act, right under the room's name.
export function Track() {
  const c = useCurrent()!,
    hub = useHub();
  if (!hub || c.room.kind !== "project") return null;
  const s = stage(hub.v, hub.p, hub.thread),
    // Several people may hold the role; being one of them comes first.
    who = c.room.members.filter((m) => person(m.id)?.role === s.who),
    name = who.some((m) => m.id === c.me.id)
      ? "Bạn"
      : who.map((m) => memberName(c.room, m.id)).join(", "),
    said =
      s.state === "done"
        ? "Đã xong mọi bước"
        : s.state === "over"
          ? "Hết hạn bảo vệ"
          : (name || "Chưa có người") + " cần " + s.todo;
  return (
    <button
      type="button"
      className={"cr-track cr-track-" + s.state}
      title="Xem tổng quan công trình"
      onClick={() => hub.go("Tổng quan")}
    >
      <span>
        <strong>{s.label}</strong>
        <span className={name === "Bạn" && s.todo ? "cr-you" : ""}>{said}</span>
        <small>
          Bước {s.step}/{s.of}
        </small>
      </span>
      <span className="cr-steps" aria-hidden>
        {Array.from({ length: s.of }, (_, n) => (
          <i
            key={n}
            className={
              n + 1 < s.step || s.state === "done"
                ? "on"
                : n + 1 === s.step
                  ? "now"
                  : ""
            }
          />
        ))}
      </span>
    </button>
  );
}
