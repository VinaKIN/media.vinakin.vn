import { useState } from "react";
import { MessageSquarePlus } from "lucide-react";
import { key } from "./logic/inbox";
import type { Hub } from "./state";
import { meOf, people } from "../../lib/group/chat-people";
import { visible } from "../../lib/crm/sales-store";

export function Topic({ h, open }: { h: Hub; open: (id: string) => void }) {
  const [editing, edit] = useState(false);
  const [choice, pick] = useState("");
  const r = h.subject;
  if (!r) return null;
  const ref =
    r.kind === "customer" || r.kind === "order" ? r : h.db[r.customer ?? ""];
  if (!ref || !(ref.kind === "customer" || ref.kind === "order")) return null;
  const room = h.threads.find(
    (t) => t.room.link?.id === ref.id && t.room.link.kind === ref.kind,
  );
  if (room)
    return (
      <button className="vh-line" onClick={() => open(room.room.id)}>
        Vào nhóm {room.name}
      </button>
    );
  const options = people.filter(
    (p) =>
      p.id !== h.me.id &&
      p.role &&
      p.role !== "dealer" &&
      meOf(p.role).id === p.id &&
      visible(ref, p.role, h.db) &&
      visible(r, p.role, h.db),
  );
  if (!options.length) return null;
  if (!editing)
    return (
      <button className="vh-line" onClick={() => edit(true)}>
        <MessageSquarePlus />
        Trao đổi về {ref.id}
      </button>
    );
  const name = "Trao đổi " + ref.id;
  function start() {
    if (
      !ref ||
      !(ref.kind === "customer" || ref.kind === "order") ||
      !options.some((p) => p.id === choice)
    )
      return;
    const id = key();
    if (
      h.chat.run({
        op: "create",
        name,
        id,
        members: [choice],
        link: { kind: ref.kind, id: ref.id },
      })
    )
      open(id);
  }
  return (
    <div className="vh-compose">
      <b>Tạo nhóm nội bộ · {ref.id}</b>
      <select
        aria-label="Người cùng trao đổi"
        value={choice}
        onChange={(e) => pick(e.target.value)}
      >
        <option value="">Chọn người có quyền xem</option>
        {options.map((p) => (
          <option key={p.id} value={p.id}>
            {p.name} · {p.team}
          </option>
        ))}
      </select>
      <div className="vh-row">
        <button onClick={() => edit(false)}>Hủy</button>
        <button className="vh-primary" disabled={!choice} onClick={start}>
          Tạo nhóm
        </button>
      </div>
    </div>
  );
}
