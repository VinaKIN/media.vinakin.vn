import { useState, type ReactNode } from "react";
import {
  AlarmClock,
  BellOff,
  ChartNoAxesColumn,
  Check,
  ClipboardList,
  FileCheck2,
  History,
  IdCard,
  Link2,
  ListChecks,
  Palette,
  Phone,
  Keyboard,
  Pin,
  Plus,
  QrCode,
  Search,
  Settings,
  StickyNote,
  Trash2,
  UserRoundPlus,
  Users,
  Video,
  X,
} from "lucide-react";
import { staff } from "../../../lib/group/chat-people";
import { flipIn } from "../../../lib/group/chat-prefs";
import { memberName, usable, type Member } from "../../../lib/group/chat-rooms";
import {
  cardLabel,
  linksIn,
  outsiders,
  textOf,
} from "../../../lib/group/chat-view";
import { useShelf } from "./files";
import { useCurrent, type Current } from "./context";
import { Avatar, day, PersonRow, when } from "./parts";

const rankNames = { lead: "Trưởng nhóm", deputy: "Phó nhóm", member: "" };
function Card({
  icon,
  title,
  add,
  addLabel,
  children,
}: {
  icon: ReactNode;
  title: string;
  add?: () => void;
  addLabel?: string;
  children: ReactNode;
}) {
  return (
    <section className="ph-card cr-box">
      <h3>
        {icon}
        {title}
        {add && (
          <button
            type="button"
            aria-label={addLabel}
            title={addLabel}
            onClick={add}
          >
            <Plus size={15} />
          </button>
        )}
      </h3>
      {children}
    </section>
  );
}

function MemberRow({ c, m }: { c: Current; m: Member }) {
  const name = memberName(c.room, m.id),
    self = m.id === c.me.id,
    direct = c.room.kind === "direct",
    send = (op: "remove" | "block") => {
      if (
        window.confirm(
          op === "block"
            ? "Chặn " +
                name +
                "? Người này mất quyền xem và không vào lại được."
            : "Xóa " + name + " khỏi nhóm?",
        )
      )
        c.run({ op, room: c.room.id, member: m.id });
    },
    rank = (r: Member["rank"], ask = "") => {
      if (!ask || window.confirm(ask))
        c.run({ op: "rank", room: c.room.id, member: m.id, rank: r });
    },
    canDrop =
      !direct &&
      !self &&
      m.rank !== "lead" &&
      (c.lead || (c.helper && m.rank === "member" && !m.outside));
  const actions = [
    !self && !c.me.outside && staff(m.id) && !direct && (
      <button key="d" onClick={() => c.direct(m.id)}>
        Nhắn riêng
      </button>
    ),
    c.lead && !self && !m.outside && !direct && (
      <button
        key="p"
        onClick={() => rank(m.rank === "deputy" ? "member" : "deputy")}
      >
        {m.rank === "deputy" ? "Bỏ phó nhóm" : "Đặt phó nhóm"}
      </button>
    ),
    c.lead && !self && !m.outside && !direct && (
      <button
        key="l"
        onClick={() => rank("lead", "Chuyển trưởng nhóm cho " + name + "?")}
      >
        Chuyển trưởng nhóm
      </button>
    ),
    canDrop && (
      <button key="r" onClick={() => send("remove")}>
        Xóa khỏi nhóm
      </button>
    ),
    canDrop && c.lead && m.outside && (
      <button key="b" onClick={() => send("block")}>
        Chặn
      </button>
    ),
  ].filter(Boolean);
  const row = (
    <PersonRow
      id={m.id}
      name={name}
      me={self}
      outside={m.outside}
      info={
        [rankNames[m.rank], m.name ? "Vào bằng mã mời" : undefined]
          .filter(Boolean)
          .join(" · ") || undefined
      }
    />
  );
  return actions.length ? (
    <details className="cr-member">
      <summary>{row}</summary>
      <div className="cr-acts">{actions}</div>
    </details>
  ) : (
    row
  );
}
export function Waiting({ c }: { c: Current }) {
  const { room } = c,
    answer = (guest: string, accept: boolean) => () =>
      c.run({ op: "answer", room: room.id, guest, accept });
  return room.waiting.map((g) => (
    <PersonRow
      key={g.id}
      name={g.name}
      outside
      info={"Xin vào lúc " + when(g.at)}
    >
      <span className="cr-acts">
        <button type="button" className="cr-yes" onClick={answer(g.id, true)}>
          Duyệt
        </button>
        <button type="button" onClick={answer(g.id, false)}>
          Từ chối
        </button>
      </span>
    </PersonRow>
  ));
}
export function MembersCard() {
  const c = useCurrent();
  if (!c) return null;
  const { room, lead } = c,
    order = { lead: 0, deputy: 1, member: 2 };
  return (
    <>
      {!!room.waiting.length && lead && (
        <Card
          icon={<UserRoundPlus size={16} />}
          title={"Chờ bạn duyệt · " + room.waiting.length}
        >
          <Waiting c={c} />
        </Card>
      )}
      <Card
        icon={<Users size={16} />}
        title={"Thành viên · " + room.members.length}
        add={
          !c.me.outside && room.kind !== "direct" && !room.closed
            ? () => c.show({ kind: "add" })
            : undefined
        }
        addLabel="Thêm người trong công ty"
      >
        {[...room.members]
          .sort((a, b) => order[a.rank] - order[b.rank])
          .map((m) => (
            <MemberRow key={m.id} c={c} m={m} />
          ))}
        {room.kind !== "direct" && lead && !room.closed && (
          <button
            className="cr-invite"
            onClick={() => c.show({ kind: "invite" })}
          >
            <QrCode size={16} />
            {room.kind === "project"
              ? "Mời đại lý bằng liên kết, mã QR"
              : "Mời người ngoài bằng mã QR"}
            {room.invites.some((i) => usable(i, c.now)) && (
              <small>Đang có mã mở</small>
            )}
          </button>
        )}
      </Card>
      {!!room.blocked.length && lead && (
        <Card icon={<X size={16} />} title={"Đã chặn · " + room.blocked.length}>
          {room.blocked.map((b) => (
            <PersonRow key={b.id} name={b.name} outside info="">
              <span className="cr-acts">
                <button
                  onClick={() =>
                    c.run({ op: "unblock", room: room.id, member: b.id })
                  }
                >
                  Bỏ chặn
                </button>
              </span>
            </PersonRow>
          ))}
        </Card>
      )}
    </>
  );
}

export function BoardCard() {
  const c = useCurrent();
  if (!c || c.me.outside) return null;
  const { room } = c,
    polls = c.items.filter((i) => i.message?.poll).reverse(),
    drop = (list: "notes" | "todos" | "reminders", item: string, by: string) =>
      (by === c.me.id || c.helper) && (
        <button
          type="button"
          aria-label="Bỏ mục này"
          title="Bỏ mục này"
          onClick={() => c.run({ op: "noteOff", room: room.id, list, item })}
        >
          <Trash2 size={14} />
        </button>
      );
  return (
    <>
      <Card
        icon={<ClipboardList size={16} />}
        title="Việc cần làm trong phòng"
        add={room.closed ? undefined : () => c.show({ kind: "todo" })}
        addLabel="Thêm việc cần làm"
      >
        {room.todos.map((t) => (
          <div className="cr-item" key={t.id}>
            <input
              type="checkbox"
              checked={t.done}
              aria-label={t.text}
              onChange={() =>
                c.run({ op: "todoDone", room: room.id, item: t.id })
              }
            />
            <span className={t.done ? "cr-done" : ""}>
              {t.text}
              <small>
                {[
                  t.owner && memberName(room, t.owner),
                  t.due && "hạn " + day(t.due + "T05:00:00.000Z"),
                ]
                  .filter(Boolean)
                  .join(" · ") || "Chưa giao ai"}
              </small>
            </span>
            {drop("todos", t.id, t.by)}
          </div>
        ))}
        {!room.todos.length && <small>Chưa có việc nào.</small>}
      </Card>
      <Card
        icon={<AlarmClock size={16} />}
        title="Nhắc hẹn"
        add={room.closed ? undefined : () => c.show({ kind: "remind" })}
        addLabel="Thêm nhắc hẹn"
      >
        {[...room.reminders]
          .sort(
            (a, b) =>
              Number(a.done) - Number(b.done) || a.at.localeCompare(b.at),
          )
          .map((r) => (
            <div className="cr-item" key={r.id}>
              <input
                type="checkbox"
                checked={r.done}
                aria-label={r.text}
                onChange={() =>
                  c.run({ op: "remindDone", room: room.id, item: r.id })
                }
              />
              <span className={r.done ? "cr-done" : ""}>
                {r.text}
                <small>{when(r.at)}</small>
              </span>
              {drop("reminders", r.id, r.by)}
            </div>
          ))}
        {!room.reminders.length && <small>Chưa có nhắc hẹn.</small>}
      </Card>
      <Card
        icon={<StickyNote size={16} />}
        title="Ghi chú chung"
        add={
          room.closed
            ? undefined
            : () => c.show({ kind: "note", list: "notes" })
        }
        addLabel="Thêm ghi chú"
      >
        {room.notes.map((n) => (
          <div className="cr-item" key={n.id}>
            <span>
              {n.text}
              <small>
                {memberName(room, n.by)} · {when(n.at)}
              </small>
            </span>
            {drop("notes", n.id, n.by)}
          </div>
        ))}
        {!room.notes.length && <small>Chưa có ghi chú.</small>}
      </Card>
      <Card
        icon={<FileCheck2 size={16} />}
        title="Quyết định đã chốt"
        add={
          room.closed
            ? undefined
            : () => c.show({ kind: "note", list: "decisions" })
        }
        addLabel="Chốt quyết định"
      >
        {room.decisions.map((n) => (
          <div className="cr-item" key={n.id}>
            <span>
              {n.text}
              <small>
                {memberName(room, n.by)} · {when(n.at)}
              </small>
            </span>
          </div>
        ))}
        {!room.decisions.length && <small>Chưa chốt quyết định nào.</small>}
      </Card>
      {!!polls.length && (
        <Card icon={<ChartNoAxesColumn size={16} />} title="Bình chọn">
          {polls.map((i) => (
            <button className="cr-item" key={i.id} onClick={() => c.jump(i.id)}>
              <span>
                {i.message!.poll!.question}
                <small>
                  {i.message!.poll!.closed ? "Đã kết thúc" : "Đang mở"} ·{" "}
                  {i.who}
                </small>
              </span>
            </button>
          ))}
        </Card>
      )}
    </>
  );
}
export function MediaCard() {
  const c = useCurrent(),
    shelf = useShelf();
  if (!c) return null;
  const links = linksIn(c.items).reverse(),
    cards = c.items.filter((i) => i.message?.card).reverse(),
    sent = c.items.filter((i) => i.message?.part?.kind === "files").reverse(),
    files = c.items
      .flatMap((i) => {
        const a = i.event?.action,
          m =
            a?.op === "message" && a.asset
              ? c.v.media.find((x) => x.id === a.asset)
              : undefined;
        return m ? [{ i, m }] : [];
      })
      .reverse();
  return (
    <Card icon={<Link2 size={16} />} title="Tệp, liên kết, thẻ hồ sơ">
      {sent.map((i) => (
        <button className="cr-item" key={i.id} onClick={() => c.jump(i.id)}>
          <span>
            {textOf(i)}
            <small>
              {i.who} · {day(i.at)}
            </small>
          </span>
        </button>
      ))}
      {files.map(({ i, m }) => (
        <button className="cr-item" key={i.id} onClick={() => c.jump(i.id)}>
          <span>
            {m.kind} · v{m.version}
            <small>
              {i.who} · {day(i.at)}
            </small>
          </span>
        </button>
      ))}
      {links.map(({ url, item }, n) => (
        <button className="cr-item" key={n} onClick={() => c.jump(item.id)}>
          <span>
            {url}
            <small>
              {item.who} · {day(item.at)}
            </small>
          </span>
        </button>
      ))}
      {cards.map((i) => (
        <button className="cr-item" key={i.id} onClick={() => c.jump(i.id)}>
          <IdCard size={15} />
          <span>
            Thẻ {cardLabel(i.message!.card!.kind)} · {i.message!.card!.id}
            <small>
              {i.who} · {day(i.at)}
            </small>
          </span>
        </button>
      ))}
      {!sent.length && !files.length && !links.length && !cards.length && (
        <small>Chưa có tệp, liên kết hay thẻ nào.</small>
      )}
      <small>{shelf.note}</small>
    </Card>
  );
}
export function LogCard() {
  const c = useCurrent();
  if (!c || c.me.outside) return null;
  return (
    <Card icon={<History size={16} />} title="Nhật ký nhóm">
      {[...c.room.log]
        .reverse()
        .slice(0, 50)
        .map((l, n) => (
          <div className="cr-item" key={n}>
            <span>
              {l.text}
              <small>{when(l.at)}</small>
            </span>
          </div>
        ))}
      {!c.room.log.length && <small>Chưa có thay đổi nào.</small>}
    </Card>
  );
}
export function QuickRow() {
  const c = useCurrent();
  if (!c) return null;
  const id = c.room.id,
    pinned = c.prefs.pins.includes(id);
  return (
    <div className="cr-quick">
      <button
        aria-pressed={c.entry.quiet}
        onClick={() => c.show({ kind: "arrange", room: id })}
      >
        <BellOff size={17} data-tone="nhanh" />
        {c.entry.quiet ? "Đang tắt" : "Tắt tiếng"}
      </button>
      <button
        aria-pressed={pinned}
        onClick={() => c.savePrefs((p) => ({ ...p, pins: flipIn(p.pins, id) }))}
      >
        <Pin size={17} data-tone="gui" />
        {pinned ? "Bỏ ghim" : "Ghim"}
      </button>
      {!c.me.outside && c.room.kind !== "direct" && (
        <button
          disabled={c.room.closed}
          onClick={() => c.show({ kind: "add" })}
        >
          <UserRoundPlus size={17} data-tone="nguoi" />
          Thêm người
        </button>
      )}
      {c.room.kind !== "direct" && c.lead && (
        <button
          disabled={c.room.closed}
          onClick={() => c.show({ kind: "invite" })}
        >
          <QrCode size={17} data-tone="nguoi" />
          Mã QR
        </button>
      )}
      <button onClick={() => c.show({ kind: "look" })}>
        <Palette size={17} data-tone="nhanh" />
        Tùy chỉnh
      </button>
    </div>
  );
}
function Manage({ c }: { c: Current }) {
  const [name, edit] = useState(c.room.name),
    id = c.room.id;
  return (
    <Card icon={<Settings size={16} />} title="Quản lý nhóm">
      {c.helper && (
        <form
          className="cr-inline"
          onSubmit={(e) => {
            e.preventDefault();
            c.run({ op: "rename", room: id, name });
          }}
        >
          <input
            aria-label="Tên nhóm"
            maxLength={80}
            value={name}
            onChange={(e) => edit(e.target.value)}
          />
          <button disabled={!name.trim() || name.trim() === c.room.name}>
            Đổi tên
          </button>
        </form>
      )}
      {c.lead && (
        <>
          <label className="cr-check">
            <input
              type="checkbox"
              checked={c.room.onlyLead}
              onChange={(e) =>
                c.run({ op: "rule", room: id, onlyLead: e.target.checked })
              }
            />
            Chỉ trưởng nhóm và phó nhóm được gửi
          </label>
          <div className="cr-acts">
            <button
              onClick={() => {
                if (
                  c.room.closed ||
                  window.confirm(
                    "Đóng nhóm? Không ai gửi được nữa và mọi mã mời bị tắt. Lịch sử vẫn giữ.",
                  )
                )
                  c.run({ op: "rule", room: id, closed: !c.room.closed });
              }}
            >
              {c.room.closed ? "Mở lại nhóm" : "Đóng nhóm"}
            </button>
          </div>
        </>
      )}
      <div className="cr-acts">
        <button
          onClick={() => {
            if (window.confirm("Rời nhóm " + c.room.name + "?"))
              c.run({ op: "leave", room: id });
          }}
        >
          Rời nhóm
        </button>
      </div>
    </Card>
  );
}
export function GroupPanel({ close }: { close: () => void }) {
  const c = useCurrent()!;
  return (
    <section
      className="vc-details ph-panel"
      id="vc-details"
      aria-label="Thông tin hội thoại"
    >
      <div className="ph-header">
        <h2>Thông tin hội thoại</h2>
        <button
          className="vc-icon"
          aria-label="Phím tắt"
          title="Phím tắt"
          onClick={() => c.show({ kind: "keys" })}
        >
          <Keyboard size={16} />
        </button>
        <button className="vc-icon" aria-label="Đóng thông tin" onClick={close}>
          <X size={18} />
        </button>
      </div>
      <div className="ph-scroll">
        <div className="vc-profile">
          <Avatar label={c.title} />
          <strong>{c.title}</strong>
          <small>
            {c.room.kind === "direct"
              ? "Chat riêng"
              : c.room.members.length + " thành viên"}
            {!!outsiders(c.room).length &&
              " · " + outsiders(c.room).length + " người ngoài"}
          </small>
        </div>
        <div className="ph-phone-tools">
          <RoomButtons />
        </div>
        <QuickRow />
        <MembersCard />
        <BoardCard />
        <MediaCard />
        <LogCard />
        {c.room.kind === "group" && <Manage key={c.room.name} c={c} />}
      </div>
    </section>
  );
}
export function PinBar() {
  const c = useCurrent()!,
    pins = c.room.pins.flatMap((id) => c.items.find((i) => i.id === id) ?? []);
  if (!pins.length) return null;
  return (
    <div className="cr-pinned">
      <Pin size={14} />
      <button onClick={() => c.jump(pins[0].id)}>
        <strong>{pins[0].who}</strong> {textOf(pins[0])}
      </button>
      {pins.length > 1 && (
        <button className="cr-link" onClick={() => c.show({ kind: "pins" })}>
          +{pins.length - 1} tin ghim
        </button>
      )}
    </div>
  );
}
export function DueBar() {
  const c = useCurrent()!;
  if (c.me.outside) return null;
  return c.room.reminders
    .filter((r) => !r.done && r.at <= c.now)
    .map((r) => (
      <div className="cr-pinned cr-due" key={r.id} role="status">
        <AlarmClock size={14} />
        <span>
          <strong>Đến giờ nhắc</strong> {r.text}
        </span>
        <button
          className="cr-link"
          onClick={() =>
            c.run({ op: "remindDone", room: c.room.id, item: r.id })
          }
        >
          <Check size={13} />
          Đã xong
        </button>
      </div>
    ));
}

// Someone scanned the code: the lead answers without looking for the place.
export function WaitBar() {
  const c = useCurrent()!,
    n = c.room.waiting.length;
  if (!n || !c.lead) return null;
  return (
    <div className="cr-pinned cr-due" role="status">
      <UserRoundPlus size={14} />
      <span>
        <strong>{n > 1 ? n + " người" : c.room.waiting[0].name}</strong> xin vào
        phòng
      </span>
      <button className="cr-link" onClick={() => c.show({ kind: "invite" })}>
        Xem và duyệt
      </button>
    </div>
  );
}
export function CallButtons() {
  const c = useCurrent();
  if (!c || c.me.outside) return null;
  return (
    <span className="cr-calls">
      <button
        className="vc-icon"
        title="Gọi điện"
        aria-label="Gọi điện"
        onClick={() => c.show({ kind: "call", video: false })}
      >
        <Phone size={18} />
      </button>
      <button
        className="vc-icon"
        title="Gọi video qua Zalo"
        aria-label="Gọi video qua Zalo"
        onClick={() => c.show({ kind: "call", video: true })}
      >
        <Video size={19} />
      </button>
    </span>
  );
}

// In the room head on a computer, in the information panel on a phone.
export function RoomButtons() {
  const c = useCurrent();
  if (!c) return null;
  return (
    <span className="cr-head">
      <button
        className="vc-icon"
        title="Từ lần đọc trước"
        aria-label="Từ lần đọc trước"
        onClick={() => c.show({ kind: "digest", items: c.fresh })}
      >
        <ListChecks size={17} />
      </button>
      {!c.me.outside && c.room.kind !== "direct" && (
        <button
          className="vc-icon"
          title="Thêm người"
          aria-label="Thêm người"
          disabled={c.room.closed}
          onClick={() => c.show({ kind: "add" })}
        >
          <UserRoundPlus size={17} />
        </button>
      )}
      <button
        className="vc-icon"
        title="Tìm trong phòng"
        aria-label="Tìm trong phòng"
        onClick={() => c.show({ kind: "search" })}
      >
        <Search size={17} />
      </button>
    </span>
  );
}
