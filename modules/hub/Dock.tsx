"use client";
import { createPortal } from "react-dom";
import { useEffect, useEffectEvent, useState, useRef } from "react";
import {
  ArrowLeft,
  ArrowUpRight,
  BadgeCheck,
  ClipboardList,
  Maximize2,
  MessageCircle,
  Minimize2,
  Minus,
  PanelLeft,
  PanelRight,
  Search,
  Sparkles,
  UserRoundPlus,
  UsersRound,
  Plus,
  Users,
  Inbox,
  SlidersHorizontal,
  ChevronRight,
  X,
  Pin,
  PinOff,
  FolderOpen,
  ChevronUp,
  ChevronDown,
  Eye,
  EyeOff,
} from "lucide-react";
import { useHub, useReady, useValue, put, get, type Hub } from "./state";
import { initials, type Thread } from "./logic/inbox";
import {
  matchRoom,
  sections,
  labels,
  roomLabels,
  type Filter,
} from "./logic/attention";
import { FollowUp, useAttention } from "./FollowUp";
import { partText } from "../../lib/group/chat-parts";
import { Conversation } from "./Conversation";
import { Tools } from "./Tools";
import { Topic } from "./Topic";
import { Heads } from "./Heads";
import { QuickGroups, type GroupMode } from "./QuickGroups";
import { Records } from "./Records";
import {
  avatarTone,
  chatHeads,
  dismissedRooms,
  recentRooms,
  rememberRoom,
} from "./logic/heads";
import { titles } from "../../lib/group/model";
import { link, searchRows } from "./logic/overview";
import { FirstSteps } from "./Guided";

export function PreviewDock({
  portable,
  light,
  marketing = false,
}: {
  portable: boolean;
  light?: boolean;
  marketing?: boolean;
}) {
  const ready = useReady();
  return ready
    ? createPortal(
        <Active portable={portable} light={light} marketing={marketing} />,
        document.body,
      )
    : null;
}
function Active({
  portable,
  light,
  marketing,
}: {
  portable: boolean;
  light?: boolean;
  marketing: boolean;
}) {
  const h = useHub(portable);
  const theme = useValue("vk-cc-theme");
  return h ? (
    <Dock
      h={h}
      key={h.me.id}
      light={light ?? theme !== "dark"}
      marketing={marketing}
    />
  ) : null;
}
const tools = [
  ["Chat", MessageCircle],
  ["AI", Sparkles],
  ["Việc", ClipboardList],
  ["Duyệt", BadgeCheck],
  ["Kênh", Users],
  ["Hồ sơ", FolderOpen],
] as const;
type Tab = (typeof tools)[number][0];
const key = "vh.bubble.edge";
function initialPos() {
  const [side, pos] = get(key)?.split(",") ?? [];
  return {
    left: side === "l",
    bottom: Math.max(0, Math.min(0.85, Number(pos) || 0)),
  };
}
export function Dock({
  h,
  light,
  marketing = false,
}: {
  h: Hub;
  light: boolean;
  marketing?: boolean;
}) {
  const mine = "vh.bubble." + h.me.id;
  const [expanded, expand] = useState(() => get(mine, true) === "open");
  const [tab, set] = useState<Tab>("Chat");
  const [room, choose] = useState(() => get(mine + ".room", true) ?? "");
  const [second, pair] = useState("");
  const [ask, question] = useState("");
  const [pos, move] = useState(initialPos);
  const [big, size] = useState(false);
  const [groupMode, setGroupMode] = useState<GroupMode | null>(null);
  const [shortcuts, menu] = useState(false);
  const [filter, filterBy] = useState("Tất cả");
  const [flags, tag] = useState<Filter[]>([]);
  const trail = mine + ".follow";
  const [queue, review] = useState(() => get(trail, true) === "back");
  const [message, highlight] = useState("");
  const [recordTerm, queryRecords] = useState("");
  const [hint, help] = useState("");
  const [firstGroup, groupBy] = useState("Tất cả");
  const [backLink, markBack] = useState(() => get(trail, true) === "back");
  const [channel, focusChannel] = useState("");
  const items = useAttention(h);
  const stack = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const viewport = window.visualViewport,
      element = stack.current;
    if (!viewport || !expanded || !element) return;
    const resize = () => {
      // Some on-screen keyboards resize only the visual viewport.
      const fit = viewport.scale === 1 && window.innerWidth <= 640;
      element.style.setProperty(
        "--chat-height",
        fit ? viewport.height + "px" : "100dvh",
      );
      element.style.setProperty(
        "--chat-top",
        fit ? viewport.offsetTop + "px" : "0px",
      );
      element.classList.toggle("vg-short", fit && viewport.height < 590);
    };
    resize();
    viewport.addEventListener("resize", resize);
    viewport.addEventListener("scroll", resize);
    return () => {
      viewport.removeEventListener("resize", resize);
      viewport.removeEventListener("scroll", resize);
    };
  }, [expanded]);
  const [q, find] = useState("");
  const [notice, note] = useState("");
  const drag = useRef<{ x: number; y: number; timer: number; used: boolean }>(
    undefined,
  );
  const trigger = useRef<HTMLButtonElement>(null);
  const panel = useRef<HTMLElement>(null);
  const quiet = useValue("vh.quiet." + h.me.id) === "1";
  const mascotKey = "vk.ui.mascot.hidden.v1";
  const hidden = useValue(mascotKey) === "1";
  const folded = useValue(mine + ".folded") === "1";
  const recent = recentRooms(useValue(mine + ".recent", true));
  const dismissed = dismissedRooms(useValue(mine + ".dismissed"));
  const added = recentRooms(useValue(mine + ".added"));
  const heads = chatHeads(h.threads, h.prefs, recent, dismissed, added);
  const active = h.threads.find((t) => t.room.id === room);
  const other = h.threads.find((t) => t.room.id === second);
  const pins = h.threads.filter((t) => t.pinned).slice(0, 5);
  const unread = h.unread;
  const shownUnread =
    folded || shortcuts
      ? 0
      : heads.slice(0, 3).reduce((n, t) => n + t.unread, 0);
  const pending = h.totalPending;
  const thread = tab === "Chat" ? active : undefined;
  const canAdd = thread && thread.room.kind !== "direct" && !thread.room.closed;
  function show(next: boolean) {
    expand(next);
    menu(false);
    put(mine, next ? "open" : "", true);
    requestAnimationFrame(() => {
      if (next) panel.current?.focus();
      else trigger.current?.focus();
    });
  }
  function select(id: string) {
    choose(id);
    put(mine + ".room", id, true);
    if (id) {
      const restore = dismissed.includes(id);
      if (restore || groupMode === "new" || groupMode === "pick") {
        const saved = put(
          mine + ".added",
          JSON.stringify(rememberRoom(added, id).slice(0, 3)),
        );
        const visible =
          !restore ||
          put(
            mine + ".dismissed",
            JSON.stringify(dismissed.filter((x) => x !== id)),
          );
        if (!saved || !visible)
          note("Chưa lưu được bong bóng trên thanh Chat nhanh.");
      }
      const slots = heads.slice(0, 3).map((t) => t.room.id);
      // Keep the target under the pointer when switching between visible avatars.
      const next = slots.includes(id) ? slots : rememberRoom(slots, id);
      put(mine + ".recent", JSON.stringify(next), true);
    }
  }
  function go(t: Tab, id = "", keep = false) {
    if (!keep) {
      review(false);
      markBack(false);
      put(trail, "", true);
    }
    queryRecords("");
    help("");
    highlight("");
    focusChannel("");
    set(t);
    note("");
    select(id);
    show(true);
    if (t !== "Chat" || id === second || !id) pair("");
  }
  function openQueue(group = "Tất cả") {
    put(trail + ".filter", group, true);
    put(trail + ".top", "0", true);
    groupBy(group);
    go("Chat", "", true);
    review(true);
  }
  function returnToList() {
    go("Chat", "", queue);
    markBack(false);
    put(trail, "", true);
  }
  function closeChat() {
    select("");
    pair("");
    show(false);
  }
  function dismiss(id: string) {
    if (!put(mine + ".dismissed", JSON.stringify([...dismissed, id]))) {
      show(true);
      note("Không lưu được thay đổi trên thiết bị.");
      return;
    }
    if (room === id) closeChat();
    else if (second === id) pair("");
    else if (expanded) panel.current?.focus();
    else trigger.current?.focus();
  }
  const quickRooms = (
    <Heads
      rooms={heads.slice(0, 3)}
      quiet={quiet}
      current={expanded ? thread?.room.id : undefined}
      open={(id) => go("Chat", id)}
      dismiss={dismiss}
    />
  );
  const openFromHome = useEffectEvent((tab: Tab, id: string) => {
    go(tab, id);
    pair("");
  });
  useEffect(() => {
    const handle = (event: Event) => {
      if (!(event instanceof CustomEvent)) return;
      const dest = tools.find(([name]) => name === event.detail?.tab);
      if (!dest) return;
      const id = typeof event.detail.room === "string" ? event.detail.room : "";
      question(typeof event.detail.text === "string" ? event.detail.text : "");
      openFromHome(dest[0], id);
    };
    window.addEventListener("vh-open", handle);
    return () => {
      window.removeEventListener("vh-open", handle);
      window.clearTimeout(drag.current?.timer);
    };
  }, [mine]);
  function pin(t: Thread) {
    if (!t.pinned && pins.length >= 5) {
      note("Đã ghim 5 cuộc trò chuyện. Bỏ ghim một cuộc để thay thế.");
      return;
    }
    const saved = h.save((p) => ({
      ...p,
      pins: t.pinned
        ? p.pins.filter((id) => id !== t.room.id)
        : [t.room.id, ...p.pins],
    }));
    note(saved ? "" : "Chưa lưu được thay đổi.");
  }
  function edge(left: boolean, bottom: number) {
    move({ left, bottom });
    put(key, (left ? "l" : "r") + "," + bottom);
  }
  function preview(t: Thread) {
    const m = t.messages.at(-1);
    return m?.recalled
      ? "Tin đã thu hồi"
      : m?.text || (m?.part ? partText(m.part) : m?.poll?.question);
  }
  const all = h.threads.filter((t) =>
    matchRoom(t, q, filter, flags, h.prefs.archived),
  );
  const results = q.trim() ? searchRows(h.db, q).slice(0, 3) : [];
  const mailbox = queue ? (
    <FollowUp
      items={items}
      h={h}
      storage={trail}
      initial={firstGroup}
      room={(id, source) => {
        go("Chat", id, true);
        highlight(source ?? "");
      }}
      channel={(name) => {
        go("Kênh", "", true);
        focusChannel(name);
      }}
      close={() => go("Chat")}
    />
  ) : (
    <>
      <div className="vh-group-actions">
        <label className="vh-search">
          <Search />
          <input
            aria-label="Tìm hội thoại"
            type="search"
            placeholder="Tìm chat"
            title="Tìm người, nhóm, công trình, tin nhắn"
            value={q}
            onChange={(e) => find(e.target.value)}
          />
        </label>

        <button title="Tạo nhóm" onClick={() => setGroupMode("new")}>
          <UsersRound /> Tạo nhóm
        </button>
        <button title="Thêm nhóm có sẵn" onClick={() => setGroupMode("pick")}>
          <Plus /> Thêm nhóm
        </button>
      </div>
      <div className="vh-tabs vq-sections">
        {sections.map((label) => (
          <button
            key={label}
            aria-pressed={label === filter}
            onClick={() => filterBy(label)}
          >
            {label}
            {label === "Phân loại" && <SlidersHorizontal />}
          </button>
        ))}
      </div>
      {filter === "Phân loại" && (
        <div className="vq-chips vq-filters">
          {labels.map((label) => (
            <button
              key={label}
              aria-pressed={flags.includes(label)}
              onClick={() =>
                tag(
                  flags.includes(label)
                    ? flags.filter((x) => x !== label)
                    : [...flags, label],
                )
              }
            >
              {label}
            </button>
          ))}
          {flags.length > 0 && <button onClick={() => tag([])}>Xóa lọc</button>}
        </div>
      )}
      <div className="vh-content vq-list">
        <div className="vh-shortcuts">
          <button
            className="vh-line vq-priority"
            onClick={() => openQueue()}
            title={
              items.rooms.length +
              items.channels.length +
              " tin chờ · " +
              items.alerts.length +
              " cảnh báo CRM · " +
              items.reminders.length +
              " nhắc hẹn"
            }
          >
            <Inbox /> Cần xử lý <b>{items.count}</b>
            <ChevronRight />
          </button>
          {!q && filter === "Tất cả" && (
            <>
              <FirstSteps
                waiting={() => openQueue("Tin chờ")}
                records={() => go("Hồ sơ")}
                assist={() =>
                  help(
                    "Chọn một cuộc trò chuyện bên dưới, rồi bấm Hỏi trợ lý AI.",
                  )
                }
              />
              {hint && <p role="status">{hint}</p>}
            </>
          )}
        </div>
        {q.trim() && (
          <div className="vg-find">
            {results.map((r) => (
              <a key={r.id} className="vh-line" href={link(r, h.portable)}>
                <FolderOpen />
                <span>
                  <b>
                    {r.id} · {r.name}
                  </b>
                  <small>Mở trong CRM</small>
                </span>
                <ArrowUpRight />
              </a>
            ))}
            <button
              className="vg-help"
              onClick={() => {
                go("Hồ sơ");
                queryRecords(q);
              }}
            >
              Tìm “{q}” trong Hồ sơ →
            </button>
          </div>
        )}
        {all.map((t) => (
          <div
            key={t.room.id}
            className={"vh-thread" + (thread === t ? " vq-selected" : "")}
          >
            <button onClick={() => go("Chat", t.room.id)}>
              <i data-tone={avatarTone(t.room.id)}>{initials(t.name)}</i>
              <span>
                <b title={t.name}>{t.name}</b>
                <small title={preview(t)}>
                  {preview(t) || t.project?.brand || "Nhóm nội bộ"}
                </small>
                {roomLabels(t)
                  .filter((l) =>
                    [
                      "Cần trả lời",
                      "Nhắc tôi",
                      "Chờ duyệt",
                      "Ưu tiên",
                      "Trả lời sau",
                    ].includes(l),
                  )
                  .map((l) => (
                    <strong className="vq-state" key={l}>
                      {l}
                    </strong>
                  ))}
              </span>
              {t.unread > 0 && <em>{t.unread}</em>}
            </button>
            <button
              onClick={() => pin(t)}
              aria-label={(t.pinned ? "Bỏ ghim " : "Ghim ") + t.name}
            >
              {t.pinned ? <PinOff /> : <Pin />}
            </button>
            <button
              className="vh-extra"
              aria-label={"Mở song song " + t.name}
              onClick={() => {
                if (thread === t) return;
                pair(t.room.id);
              }}
              disabled={thread === t}
            >
              <PanelLeft />
            </button>
          </div>
        ))}
        {!all.length && (
          <section className="vh-empty">
            {filter === "Chưa đọc" && !q
              ? "Bạn đã đọc hết tin."
              : filter === "Phân loại" && flags.length
                ? "Không có hội thoại khớp tất cả bộ lọc đã chọn."
                : "Không có cuộc trò chuyện phù hợp."}
            {(!!q || filter !== "Tất cả") && (
              <button
                className="vg-help"
                onClick={() => {
                  filterBy("Tất cả");
                  tag([]);
                  find("");
                }}
              >
                Bỏ lọc và xem tất cả
              </button>
            )}
          </section>
        )}
        <button className="vh-line" onClick={() => go("Kênh")}>
          <Users />
          Nhắn cho đồng nghiệp
        </button>
        {marketing && (
          <button
            className="vh-line"
            onClick={() => {
              show(false);
              document.querySelector<HTMLButtonElement>(".advfab")?.click();
            }}
          >
            Mở cố vấn Marketing
          </button>
        )}
      </div>
    </>
  );
  return (
    <div
      className={
        "vh vh-dock " +
        (marketing ? "vh-marketing " : "") +
        (light ? "vh-day" : "vh-night") +
        (pos.left ? " vh-left" : "") +
        (big ? " vh-max" : "")
      }
      onClickCapture={(e) => {
        const a =
          e.target instanceof Element ? e.target.closest("a[href]") : null;
        const href = a?.getAttribute("href") ?? "";
        if (
          !e.metaKey &&
          !e.ctrlKey &&
          !e.shiftKey &&
          /^(?:business\.html#crm-|\/crm\/(?!chat))/.test(href)
        ) {
          if (queue) {
            put(trail, "back", true);
            markBack(true);
            select("");
          }
          show(false);
        }
      }}
      onKeyDown={(e) => {
        if (e.key === "Escape" && !document.querySelector("dialog[open]")) {
          e.stopPropagation();
          const box =
            e.target instanceof Element ? e.target.closest(".vh-window") : null;
          const close = box?.querySelector<HTMLButtonElement>(
            '.vq-guide [aria-label^="Đóng"]',
          );
          if (shortcuts) menu(false);
          else if (close) close.click();
          else if (queue && (!thread || tab !== "Chat")) go("Chat");
          else show(false);
        }
      }}
    >
      {!expanded && backLink && (
        <button className="vg-return" onClick={returnToList}>
          <ArrowLeft /> Về hàng chờ
        </button>
      )}
      <div
        className="vh-float"
        style={{
          bottom:
            "max(var(--vh-floor,14px), min(calc(100dvh - " +
            (shortcuts
              ? 295
              : folded || !heads.length
                ? 160
                : 160 + heads.length * 56) +
            "px), " +
            pos.bottom * 100 +
            "dvh))",
        }}
      >
        {shortcuts ? (
          <div className="vh-jump">
            {tools.map(([id, I]) => (
              <button key={id} onClick={() => go(id)}>
                <I />
                {id}
              </button>
            ))}
            <button
              onClick={() => {
                edge(!pos.left, 0);
                menu(false);
              }}
            >
              {pos.left ? <PanelRight /> : <PanelLeft />}Đổi cạnh
            </button>
            <button
              onClick={() => {
                put(mascotKey, hidden ? "0" : "1");
                menu(false);
                trigger.current?.focus();
              }}
            >
              {hidden ? <Eye /> : <EyeOff />}
              {hidden ? "Hiện linh vật" : "Ẩn linh vật"}
            </button>
          </div>
        ) : (
          heads.length > 0 && (
            <>
              <button
                className="vh-fold"
                aria-expanded={!folded}
                aria-label={
                  folded ? "Hiện avatar hội thoại" : "Thu gọn avatar hội thoại"
                }
                title={
                  folded ? "Hiện avatar hội thoại" : "Thu gọn avatar hội thoại"
                }
                onClick={() => put(mine + ".folded", folded ? "0" : "1")}
              >
                {folded ? <ChevronUp /> : <ChevronDown />}
              </button>
              {!folded && heads.length > 3 && (
                <button
                  className="vq-over"
                  aria-label="Tất cả hội thoại"
                  onClick={() => go("Chat")}
                >
                  +{heads.length - 3}
                </button>
              )}
              {!folded && quickRooms}
            </>
          )
        )}
        <button
          ref={trigger}
          className="vh-ball"
          aria-label={
            (expanded ? "Thu nhỏ VINAKIN CHAT" : "Mở VINAKIN CHAT") +
            (!quiet && unread ? " · " + unread + " chưa đọc" : "")
          }
          title="VINAKIN CHAT · Kéo để đổi vị trí, giữ để mở menu"
          aria-expanded={expanded}
          onPointerDown={(e) => {
            if (e.button !== 0) return;
            e.currentTarget.setPointerCapture(e.pointerId);
            drag.current = {
              x: e.clientX,
              y: e.clientY,
              used: false,
              timer: window.setTimeout(() => {
                if (drag.current) {
                  drag.current.used = true;
                  menu(true);
                }
              }, 550),
            };
          }}
          onPointerMove={(e) => {
            const d = drag.current;
            if (
              !d ||
              !e.currentTarget.hasPointerCapture(e.pointerId) ||
              Math.hypot(e.clientX - d.x, e.clientY - d.y) < 8
            )
              return;
            d.used = true;
            window.clearTimeout(d.timer);
            move({
              left: e.clientX < innerWidth / 2,
              bottom: Math.max(
                0,
                Math.min(0.85, (innerHeight - e.clientY - 35) / innerHeight),
              ),
            });
          }}
          onPointerCancel={() => {
            window.clearTimeout(drag.current?.timer);
            drag.current = undefined;
          }}
          onPointerUp={() => {
            window.clearTimeout(drag.current?.timer);
            if (drag.current?.used) edge(pos.left, pos.bottom);
          }}
          onContextMenu={(e) => {
            e.preventDefault();
            menu(true);
          }}
          onClick={(e) => {
            if (!e.detail || !drag.current?.used) {
              if (shortcuts) menu(false);
              else show(!expanded);
            }
            drag.current = undefined;
          }}
          onKeyDown={(e) => {
            if (e.key === "ArrowLeft" || e.key === "ArrowRight")
              edge(e.key === "ArrowLeft", 0);
            if (e.key === "ArrowUp") menu(true);
          }}
        >
          {hidden ? (
            <MessageCircle aria-hidden="true" />
          ) : (
            <span aria-hidden="true" />
          )}
          {!quiet && unread > 0 && (
            <em className={unread <= shownUnread ? "vh-in-heads" : undefined}>
              {unread > 99 ? "99+" : unread}
            </em>
          )}
        </button>
      </div>
      {expanded && (
        <div
          ref={stack}
          className={"vh-stack" + (big && thread && !other ? " vq-split" : "")}
        >
          {other && (
            <aside className="vh-window vh-pair">
              <header>
                <b>{other.name}</b>
                <button
                  aria-label="Đóng hội thoại phụ"
                  onClick={() => pair("")}
                >
                  <X />
                </button>
              </header>
              <Conversation h={h} t={other} key={other.room.id} />
            </aside>
          )}
          <aside
            ref={panel}
            tabIndex={-1}
            className={
              "vh-window" +
              (tab === "Chat" && !queue && !h.subject && !other
                ? " vh-compact"
                : "")
            }
            aria-label="VINAKIN CHAT nhanh"
          >
            <header>
              {(thread || (queue && tab !== "Chat")) && (
                <button
                  aria-label="Về hộp thư"
                  title={queue ? "Về hàng chờ" : "Về hộp thư và các tiện ích"}
                  onClick={returnToList}
                >
                  <ArrowLeft />
                </button>
              )}
              {canAdd ? (
                <button
                  className="vh-members"
                  title={"Thêm thành viên · " + thread.name}
                  aria-label="Thêm thành viên"
                  onClick={() => setGroupMode("members")}
                >
                  <b title={thread.name}>{thread.name}</b>
                  <small>
                    <UserRoundPlus /> {thread.room.members.length} thành viên ·
                    Thêm
                  </small>
                </button>
              ) : (
                <span>
                  <b title={thread?.name}>
                    {thread?.name ??
                      (tab === "Chat" ? "Đoạn chat" : "VINAKIN CHAT")}
                  </b>
                  <small>
                    {h.me.name} · {titles[h.role]}
                  </small>
                </span>
              )}
              {thread && (
                <button
                  onClick={() => pin(thread)}
                  aria-label={thread.pinned ? "Bỏ ghim" : "Ghim"}
                >
                  {thread.pinned ? <PinOff /> : <Pin />}
                </button>
              )}
              <a
                href={h.chatLink(thread?.room.id)}
                title="Mở VINAKIN CHAT đầy đủ"
                aria-label="Mở VINAKIN CHAT đầy đủ"
                onClick={(e) => {
                  if (!h.syncPerson()) {
                    e.preventDefault();
                    note("Không lưu được vai trò.");
                  }
                }}
              >
                <ArrowUpRight />
              </a>
              <button
                aria-label={big ? "Kích thước thường" : "Phóng to"}
                title={
                  big
                    ? "Kích thước thường"
                    : thread && !other
                      ? "Phóng to và hiện danh sách"
                      : "Phóng to"
                }
                onClick={() => size(!big)}
              >
                {big ? <Minimize2 /> : <Maximize2 />}
              </button>
              <button aria-label="Thu nhỏ chat" onClick={() => show(false)}>
                <Minus />
              </button>
              <button
                aria-label="Đóng chat"
                title="Đóng chat"
                onClick={closeChat}
              >
                <X />
              </button>
            </header>
            {tab === "Chat" && !folded && (
              <div className="vh-mobile-heads">{quickRooms}</div>
            )}
            {(notice || h.chat.error || h.group.error) && (
              <p role="alert">{notice || h.chat.error || h.group.error}</p>
            )}
            {h.subject && !thread && tab !== "Hồ sơ" && (
              <a className="vh-context" href={link(h.subject, h.portable)}>
                Đang xem · {h.subject.id} · {h.subject.name}
              </a>
            )}
            {h.subject && !thread && tab === "Chat" && (
              <Topic key={h.subject.id} h={h} open={(id) => go("Chat", id)} />
            )}
            {thread ? (
              <Conversation
                key={thread.room.id}
                h={h}
                t={thread}
                focusMessage={message}
                next={() => {
                  const candidate = items.rooms.find(
                    (t) => !t.room.closed && t.room.id !== thread.room.id,
                  );
                  if (candidate) go("Chat", candidate.room.id, queue);
                  else openQueue();
                }}
              />
            ) : tab === "Chat" ? (
              mailbox
            ) : tab === "Hồ sơ" ? (
              <Records
                h={h}
                key={h.subject?.id}
                initial={recordTerm}
                open={(id) => go("Chat", id)}
                analyze={() => {
                  question("Hồ sơ hiện tại");
                  go("AI");
                }}
                minimize={() => show(false)}
              />
            ) : (
              <Tools
                key={tab + ask + channel}
                channel={channel || undefined}
                h={h}
                tab={tab}
                initial={ask}
                open={(id) => go("Chat", id)}
              />
            )}
            {(!thread || big || h.subject || queue) && (
              <nav>
                {tools.map(([id, I]) => (
                  <button
                    key={id}
                    aria-label={id}
                    aria-pressed={tab === id}
                    onClick={() => {
                      question("");
                      go(id);
                    }}
                  >
                    <I />
                    {id}
                    {id === "Duyệt" && pending > 0 && <em>{pending}</em>}
                    {id === "Chat" && !quiet && unread > 0 && (
                      <em>{unread > 99 ? "99+" : unread}</em>
                    )}
                  </button>
                ))}
              </nav>
            )}
          </aside>
          {thread && !other && (
            <aside
              className="vh-window vq-companion"
              aria-label="Danh sách hội thoại"
            >
              <header>
                <span>
                  <b>Đoạn chat</b>
                  <small>{unread} tin chưa đọc</small>
                </span>
                <button aria-label="Nhắn tin mới" onClick={() => go("Kênh")}>
                  <Users />
                </button>
                <button
                  aria-label="Thu gọn cả hai khung"
                  onClick={() => show(false)}
                >
                  <Minus />
                </button>
              </header>
              {mailbox}
            </aside>
          )}
        </div>
      )}
      {expanded && groupMode && (
        <QuickGroups
          h={h}
          thread={thread}
          initial={groupMode}
          shown={heads.slice(0, 3).map((t) => t.room.id)}
          close={() => setGroupMode(null)}
          open={(id) => {
            setGroupMode(null);
            put(mine + ".folded", "");
            go("Chat", id);
          }}
        />
      )}
    </div>
  );
}
