"use client";
import { useRef, useState } from "react";
import { useHub } from "./state";
import { canShare, key } from "./logic/inbox";
import { people, person, meOf } from "../../lib/group/chat-people";
import { scope } from "../../lib/crm/sales-store";
import { memberName } from "../../lib/group/chat-rooms";
import type { Role } from "../../lib/crm/sales-model";

// Chỉ dùng trên bản thử cục bộ. Không sao chép nội dung hồ sơ vào tin nhắn.
export function ShareCustomer({
  id,
  role,
  close,
}: {
  id: string;
  role: Role;
  close: () => void;
}) {
  const hub = useHub(true);
  const [room, choose] = useState("");
  const [error, warn] = useState("");
  const sending = useRef(false);
  const record = hub?.subject;
  const canRead = (who: string) => {
    const p = person(who);
    return !!(
      hub &&
      p?.role &&
      p.role !== "dealer" &&
      meOf(p.role).id === p.id &&
      Object.hasOwn(scope(hub.db, p.role), id)
    );
  };
  const peopleToChat =
    hub && hub.role === role && record?.kind === "customer" && record.id === id
      ? people.filter(
          (p) =>
            p.id !== hub.me.id &&
            canRead(p.id) &&
            !hub.threads.some(
              (t) =>
                t.room.kind === "direct" &&
                t.room.members.some((m) => m.id === p.id),
            ),
        )
      : [];
  const choices =
    hub && hub.role === role && record?.kind === "customer" && record.id === id
      ? hub.threads.filter(
          ({ room: r }) =>
            canShare(record, r, hub.db) &&
            r.members.every((m) => canRead(m.id)) &&
            r.members.some(
              (m) => m.id === hub.me.id && (!r.onlyLead || m.rank !== "member"),
            ),
        )
      : [];
  const current = choices.find((t) => t.room.id === room);
  function post() {
    if (
      !current ||
      !hub ||
      !record ||
      sending.current ||
      !canShare(record, current.room, hub.db)
    )
      return;
    sending.current = true;
    if (
      hub.chat.run({
        op: "say",
        id: key(),
        room: current.room.id,
        internal: true,
        text: "",
        card: { kind: "customer", id },
      })
    ) {
      close();
      window.dispatchEvent(
        new CustomEvent("vh-open", {
          detail: { tab: "Chat", room: current.room.id },
        }),
      );
    } else {
      sending.current = false;
      choose("");
      warn("Chưa chia sẻ. Kiểm tra lại hội thoại và quyền xem hồ sơ.");
    }
  }
  return (
    <div className="vk-share-room">
      <label htmlFor="vk-share-room">Hội thoại nội bộ</label>
      <select
        id="vk-share-room"
        disabled={!choices.length}
        value={current?.room.id ?? ""}
        onChange={(e) => {
          choose(e.target.value);
          warn("");
        }}
      >
        <option value="">Chọn hội thoại</option>
        {choices.map((t) => (
          <option key={t.room.id} value={t.room.id}>
            {t.name} · {t.room.members.length} thành viên
          </option>
        ))}
      </select>
      {peopleToChat.length > 0 && (
        <div>
          <p>
            Bắt đầu trò chuyện riêng với người có quyền xem hồ sơ. Bạn sẽ xác
            nhận trước khi gửi.
          </p>
          {peopleToChat.map((p) => (
            <button
              key={p.id}
              type="button"
              onClick={() => {
                const next = key();
                if (
                  hub &&
                  canRead(p.id) &&
                  hub.chat.run({ op: "direct", id: next, with: p.id })
                ) {
                  choose(next);
                  warn("");
                } else
                  warn("Không tạo được hội thoại. Hãy kiểm tra lại danh sách.");
              }}
            >
              Mở chat với {p.name}
            </button>
          ))}
        </div>
      )}
      {!choices.length && !peopleToChat.length ? (
        <p role="status">
          Chưa có hội thoại phù hợp. Vai trò Chat phải khớp với CRM và mọi thành
          viên đều có quyền xem hồ sơ.
        </p>
      ) : current ? (
        <p>
          Chỉ gửi thẻ {id} vào <strong>{current.name}</strong>. Thành viên gồm{" "}
          {current.room.members
            .map((m) => memberName(current.room, m.id))
            .join(", ")}
          .
        </p>
      ) : (
        <p>Chọn nhóm để kiểm tra người nhận trước khi chia sẻ thẻ hồ sơ.</p>
      )}
      {error && <p role="alert">{error}</p>}
      <button type="button" disabled={!current} onClick={post}>
        Chia sẻ vào hội thoại
      </button>
    </div>
  );
}
