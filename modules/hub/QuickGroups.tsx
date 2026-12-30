import { useEffect, useRef, useState } from "react";
import {
  Check,
  Plus,
  Search,
  UserRoundPlus,
  UsersRound,
  X,
} from "lucide-react";
import { fold } from "../../lib/group/chat-work";
import { flipIn } from "../../lib/group/chat-prefs";
import { key, type Thread } from "./logic/inbox";
import { groupChoices } from "./logic/quick-groups";
import type { Hub } from "./state";

export type GroupMode = "new" | "pick" | "members";

export function QuickGroups({
  h,
  initial,
  thread,
  shown,
  open,
  close,
}: {
  h: Hub;
  initial: GroupMode;
  thread?: Thread;
  shown: string[];
  open: (id: string) => void;
  close: () => void;
}) {
  const dialog = useRef<HTMLDialogElement>(null);
  const [mode, setMode] = useState(initial);
  const [q, search] = useState("");
  const [name, rename] = useState("");
  const [chosen, pick] = useState<string[]>([]);
  const [error, warn] = useState("");
  const [confirm, ask] = useState(false);
  const room = mode === "members" ? thread?.room : undefined;
  const term = fold(q.trim());
  const choices = groupChoices(h.me.id, h.db, room);
  const visible = choices.filter((p) =>
    fold(p.name + " " + p.team).includes(term),
  );
  const groups = h.threads.filter(
    (t) =>
      t.room.kind !== "direct" &&
      !t.room.closed &&
      !t.muted &&
      fold(t.name).includes(term),
  );
  const title =
    mode === "new"
      ? "Tạo nhóm"
      : mode === "members"
        ? "Thêm thành viên"
        : "Thêm nhóm";
  const blocked =
    (mode === "members" && !room) ||
    (mode === "new" && !name.trim()) ||
    !chosen.length;
  useEffect(() => {
    const el = dialog.current;
    el?.showModal();
    return () => el?.close();
  }, []);
  useEffect(() => {
    dialog.current
      ?.querySelector<HTMLElement>(confirm ? "[data-keep]" : "[data-start]")
      ?.focus();
  }, [mode, confirm]);
  function cancel() {
    if (confirm) ask(false);
    else if (name.trim() || chosen.length) ask(true);
    else close();
  }
  function submit() {
    if (mode === "pick" || blocked) return;
    if (chosen.some((id) => !choices.some((p) => p.id === id))) {
      warn("Danh sách thành viên đã thay đổi. Vui lòng chọn lại.");
      pick([]);
      return;
    }
    const id = room?.id ?? key();
    if (
      h.chat.run(
        room
          ? { op: "add", room: id, members: chosen }
          : { op: "create", id, name: name.trim(), members: chosen },
      )
    ) {
      if (room) close();
      else open(id);
    } else warn("Chưa lưu được nhóm. Kiểm tra lại danh sách thành viên.");
  }
  return (
    <dialog
      ref={dialog}
      className="vh-groups"
      aria-label={title}
      onCancel={(e) => {
        e.preventDefault();
        cancel();
      }}
    >
      <header>
        <b>{title}</b>
        <button type="button" aria-label="Đóng hộp thoại nhóm" onClick={cancel}>
          <X />
        </button>
      </header>
      {confirm ? (
        <section>
          <p>Bỏ phần đang nhập?</p>
          <footer>
            <button data-keep onClick={() => ask(false)}>
              Tiếp tục sửa
            </button>
            <button className="vh-primary" onClick={close}>
              Bỏ thay đổi
            </button>
          </footer>
        </section>
      ) : (
        <form
          onSubmit={(e) => {
            e.preventDefault();
            submit();
          }}
        >
          {mode === "new" && (
            <label className="vh-group-name">
              Tên nhóm
              <input
                data-start
                required
                maxLength={80}
                placeholder="Ví dụ: Nhóm khảo sát"
                value={name}
                onChange={(e) => rename(e.target.value)}
              />
            </label>
          )}
          {room && (
            <p>
              <strong>{thread?.name}</strong> · {room.members.length} thành viên
            </p>
          )}
          {mode === "pick" && (
            <p>Chọn nhóm có sẵn để đưa lên thanh Chat nhanh.</p>
          )}
          <label className="vh-group-search">
            <Search aria-hidden="true" />
            <input
              data-start={mode === "new" ? undefined : true}
              type="search"
              value={q}
              onChange={(e) => search(e.target.value)}
              placeholder={
                mode === "pick" ? "Tìm nhóm" : "Tìm đồng nghiệp, phòng ban"
              }
              aria-label={
                mode === "pick" ? "Tìm nhóm" : "Tìm đồng nghiệp, phòng ban"
              }
            />
          </label>
          <div className="vh-group-list">
            {mode === "pick" ? (
              <>
                {groups.map((t) => (
                  <button
                    type="button"
                    key={t.room.id}
                    onClick={() => open(t.room.id)}
                  >
                    <UsersRound />
                    <span>
                      {t.name}
                      <small>{t.room.members.length} thành viên</small>
                    </span>
                    {shown.includes(t.room.id) ? (
                      <Check aria-label="Đã hiển thị" />
                    ) : (
                      <Plus aria-label="Thêm vào Chat nhanh" />
                    )}
                  </button>
                ))}
                {!groups.length && <p>Không tìm thấy nhóm phù hợp.</p>}
              </>
            ) : (
              <>
                {visible.map((p) => (
                  <label key={p.id}>
                    <input
                      type="checkbox"
                      checked={chosen.includes(p.id)}
                      onChange={() => pick(flipIn(chosen, p.id))}
                    />
                    <span>
                      {p.name}
                      <small>{p.team}</small>
                    </span>
                  </label>
                ))}
                {!visible.length && (
                  <p>
                    {choices.length
                      ? "Không tìm thấy đồng nghiệp phù hợp."
                      : "Không còn thành viên đủ điều kiện để thêm."}
                  </p>
                )}
              </>
            )}
          </div>
          {error && <p role="alert">{h.chat.error || error}</p>}
          <footer>
            {mode === "pick" ? (
              <button
                type="button"
                onClick={() => {
                  search("");
                  setMode("new");
                }}
              >
                <Plus /> Tạo nhóm mới
              </button>
            ) : (
              <small role="status">Đã chọn {chosen.length}</small>
            )}
            {mode !== "pick" && (
              <button className="vh-primary" type="submit" disabled={blocked}>
                {mode === "new" ? <UsersRound /> : <UserRoundPlus />}
                {title}
              </button>
            )}
          </footer>
        </form>
      )}
    </dialog>
  );
}
