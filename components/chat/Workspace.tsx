import { useState, useEffect, useRef, type ReactNode } from "react";
import {
  House,
  Sparkles,
  MessagesSquare,
  Building2,
  SquareCheckBig,
  ClipboardCheck,
  CalendarDays,
  Video,
  Inbox,
  BookOpen,
  FolderOpen,
  MapPinned,
  Users,
  ChartNoAxesCombined,
  Settings,
  Grid2X2,
  Search,
  ChevronRight,
  ArrowUp,
  Plus,
  Clock3,
  CheckCircle2,
  ArrowUpRight,
  Info,
  type LucideIcon,
} from "lucide-react";
import { eventLabel, titles, type View } from "../../lib/group/model";
import {
  answer,
  visibleSections,
  roomsFor,
  jumpRoom,
  fold,
  matchingRooms,
  late,
  localTime,
  dateLabel,
  workTitle,
  dueLabel,
  latestFiles,
  type Section,
  type Jump,
} from "../../lib/group/chat-work";
import {
  Modal,
  AgendaList,
  WorkDialog,
  NewFromMessage,
  useAgenda,
  type Editor,
  type AgendaProps,
} from "./Agenda";
import { RoomPages } from "./RoomPages";
import { useDesk } from "./rooms/context";
import { TaskMascot } from "../crm/TaskMascot";
import { Look } from "./rooms/Look";
import { when } from "./rooms/parts";
import { findIn, textOf } from "../../lib/group/chat-view";

const menu: Record<Section, [string, LucideIcon]> = {
  home: ["Trang chủ", House],
  ai: ["Trợ lý AI", Sparkles],
  messages: ["Tin nhắn", MessagesSquare],
  projects: ["Công trình", Building2],
  tasks: ["Công việc", SquareCheckBig],
  reviews: ["Phê duyệt", ClipboardCheck],
  calendar: ["Lịch làm việc", CalendarDays],
  meetings: ["Cuộc họp", Video],
  inbox: ["Hộp thư", Inbox],
  knowledge: ["Kho tri thức", BookOpen],
  files: ["Tệp tài liệu", FolderOpen],
  map: ["Địa điểm", MapPinned],
  people: ["Danh bạ", Users],
  insights: ["Điều hành", ChartNoAxesCombined],
  settings: ["Cài đặt", Settings],
};
const dest = (page: Section): Jump => ({ page, label: menu[page][0] });
type Props = {
  v: View;
  page: Section;
  setPage: (page: Section) => void;
  roomy: boolean;
  setRoomy: (on: boolean) => void;
  openRoom: (id: string, details: boolean) => void;
  children: ReactNode;
  searching: boolean;
  setSearch: (flag: boolean) => void;
  light: boolean;
  toggleTheme: () => void;
};
export function Workspace({
  v,
  children,
  page,
  setPage,
  roomy,
  setRoomy,
  openRoom,
  searching,
  setSearch,
  light,
  toggleTheme,
}: Props) {
  const [term, setTerm] = useState("");
  const [more, expand] = useState(false);
  const [editor, setEditor] = useState<Editor | null>(null);
  const [questions, ask] = useState<string[]>([]);
  const [notice, notify] = useState("");
  const { items, error, save, clear } = useAgenda(v);
  const before = editor?.previous;
  const editorStale =
    before &&
    !items.some(
      (i) =>
        i.id === before.id &&
        i.project === before.project &&
        i.text === before.text &&
        i.due === before.due &&
        i.done === before.done &&
        i.owner === before.owner &&
        i.author === before.author &&
        i.kind === before.kind,
    );
  const entries = useDesk()?.entries;
  const sections = visibleSections(v);
  const rooms = roomsFor(v);
  const available = rooms.filter((r) => r.review).length;
  const jumps: Partial<Record<Section, number>> = {
    messages: entries?.reduce((n, e) => n + (e.quiet ? 0 : e.unread), 0),
    reviews: available,
    tasks: items.filter((w) => late(v, w) && w.kind === "task").length,
  };
  const go = (d: Jump) => {
    if (!sections.includes(d.page)) return;
    setSearch(false);
    expand(false);
    setTerm(d.query ?? "");
    setPage(d.page);
    if (d.project) openRoom(d.project, !!d.details);
  };
  function edit(value: Editor) {
    clear();
    setSearch(false);
    setEditor(value);
  }
  const work = { v, items, edit, save, go };
  function request(q: string) {
    ask((old) => [...old.slice(-19), q]);
    setPage("ai");
  }
  useEffect(() => {
    const handler = (e: KeyboardEvent) => {
      if (
        (e.metaKey || e.ctrlKey) &&
        e.key.toLowerCase() === "k" &&
        !document.querySelector("dialog[open]")
      ) {
        e.preventDefault();
        setSearch(true);
      }
    };
    window.addEventListener("keydown", handler);
    return () => window.removeEventListener("keydown", handler);
  }, [setSearch]);
  useEffect(() => {
    if (notice) {
      const t = setTimeout(() => notify(""), 3600);
      return () => clearTimeout(t);
    }
  }, [notice]);
  return (
    <div className="cw-shell">
      <div role="navigation" aria-label="Ứng dụng Chat" className="cw-rail">
        {sections.slice(0, 7).map((k) => {
          const [label, Icon] = menu[k];
          return (
            <button
              key={k}
              title={label}
              aria-current={k === page ? "page" : undefined}
              onClick={() => go(dest(k))}
            >
              <Icon size={20} />
              <span>{label}</span>
              {!!jumps[k] && <b>{jumps[k]! > 99 ? "99+" : jumps[k]}</b>}
            </button>
          );
        })}
        <button
          aria-label="Tất cả ứng dụng Chat"
          aria-current={
            !sections.slice(0, 7).includes(page) ? "page" : undefined
          }
          onClick={() => expand(true)}
        >
          <Grid2X2 size={20} />
          <span>Tất cả</span>
        </button>
      </div>
      <div className="cw-existing" hidden={page !== "messages"}>
        <NewFromMessage.Provider value={edit}>
          {children}
        </NewFromMessage.Provider>
      </div>
      {page !== "messages" && (
        <div className="cw-layout">
          {page === "home" || page === "ai" ? (
            <Assistant
              {...work}
              home={page === "home"}
              questions={questions}
              request={request}
              reset={() => ask([])}
            />
          ) : (
            <div className="cw-content" key={page + "-" + term}>
              <div className="cw-heading">
                <h2>{menu[page][0]}</h2>
                <small>{titles[v.position]} · Demo</small>
              </div>
              {page === "tasks" ||
              page === "meetings" ||
              page === "calendar" ? (
                <AgendaList {...work} mode={page} initialFilter={term} />
              ) : page === "settings" ? (
                <>
                  <div className="cw-item">
                    <div className="cw-desc">
                      <strong>Giao diện {light ? "sáng" : "tối"}</strong>
                      <small>
                        Đồng bộ trên cùng trình duyệt với các ứng dụng VinaKIN.
                      </small>
                    </div>
                    <button className="cw-secondary" onClick={toggleTheme}>
                      {light ? "Bật tối" : "Bật sáng"}
                    </button>
                  </div>
                  <div className="cw-item">
                    <div className="cw-desc">
                      <strong>Khoảng cách thoáng</strong>
                      <small>
                        Giãn dòng hộp thư và tin nhắn trên máy tính. Nhớ cho
                        thiết bị này.
                      </small>
                    </div>
                    <button
                      className="cw-secondary"
                      aria-pressed={roomy}
                      onClick={() => setRoomy(!roomy)}
                    >
                      {roomy ? "Tắt" : "Bật"}
                    </button>
                  </div>
                  <div className="cw-item cr-look-item">
                    <Look />
                  </div>
                  <div className="cw-item">
                    <Info size={19} />
                    <span>
                      VINAKIN CHAT 2.4 · Dữ liệu mẫu ngày{" "}
                      {dateLabel(localTime(v.now))}. Công việc lưu tại trình
                      duyệt. Trợ lý chạy theo từ khóa, không chuyển nội dung ra
                      ngoài.
                    </span>
                  </div>
                </>
              ) : (
                <RoomPages {...work} page={page} initialQuery={term} />
              )}
            </div>
          )}
          <SidePanel {...work} all={() => expand(true)} />
        </div>
      )}
      {more && (
        <Modal close={() => expand(false)} label="Tất cả ứng dụng Chat">
          <div className="cw-grid">
            {sections.map((k) => (
              <Tile key={k} page={k} go={go} />
            ))}
          </div>
        </Modal>
      )}
      {searching && <SearchDialog {...work} close={() => setSearch(false)} />}
      {editor && (
        <WorkDialog
          v={v}
          editor={editor}
          close={() => setEditor(null)}
          save={(w) => {
            if (editorStale) {
              return false;
            }
            if (!save(w)) return false;
            notify(
              w.kind === "meeting" ? "Đã lưu lịch họp" : "Đã lưu công việc",
            );
            return true;
          }}
          error={
            editorStale
              ? "Dữ liệu vừa thay đổi. Đóng và mở lại để cập nhật."
              : error
          }
        />
      )}
      {notice && (
        <div className="cw-toast" role="status">
          <CheckCircle2 size={17} />
          {notice}
          <button
            onClick={() => {
              notify("");
              go(dest("calendar"));
            }}
          >
            Xem lịch
          </button>
        </div>
      )}
      {error && !editor && (
        <div className="cw-toast" role="alert">
          {error}
        </div>
      )}
    </div>
  );
}
function Tile({ page, go }: { page: Section; go: AgendaProps["go"] }) {
  const [label, Icon] = menu[page];
  return (
    <button className="cw-tile" onClick={() => go(dest(page))}>
      <i className={"cw-glyph " + page}>
        <Icon size={17} />
      </i>
      {label}
    </button>
  );
}
function SidePanel({ v, items, go, all }: AgendaProps & { all: () => void }) {
  const [tab, setTab] = useState(false);
  const rooms = roomsFor(v),
    open = items.filter((w) => !w.done);
  const shortcuts: Section[] = tab
    ? ["knowledge", "files", "people", "map"]
    : [
        "projects",
        "reviews",
        "tasks",
        "calendar",
        "meetings",
        v.position === "director" || v.position === "manager"
          ? "insights"
          : "inbox",
      ];
  return (
    <div className="cw-side">
      <div className="cw-tabs">
        <button aria-pressed={!tab} onClick={() => setTab(false)}>
          Nghiệp vụ
        </button>
        <button aria-pressed={tab} onClick={() => setTab(true)}>
          Kiến thức
        </button>
        <button
          title="Tất cả ứng dụng"
          aria-label="Tất cả ứng dụng"
          onClick={all}
        >
          <Grid2X2 size={17} />
        </button>
      </div>
      <div className="cw-grid">
        {shortcuts.map((k) => (
          <Tile key={k} page={k} go={go} />
        ))}
      </div>
      {tab ? (
        <>
          <h3>Thương hiệu</h3>
          {Array.from(new Set(v.media.map((m) => m.brand))).map((name) => (
            <button
              className="cw-entry"
              key={name}
              onClick={() => go({ ...dest("files"), query: name })}
            >
              <BookOpen size={17} />
              {name}
              <ChevronRight size={15} />
            </button>
          ))}
        </>
      ) : (
        <>
          <h3>Lịch sắp tới</h3>
          {open
            .filter((w) => !late(v, w))
            .slice(0, 2)
            .map((w) => (
              <button
                key={w.id}
                className="cw-entry"
                onClick={() => go(dest("calendar"))}
              >
                <time>
                  {w.due.slice(11)}
                  <small>{dateLabel(w.due).slice(0, 5)}</small>
                </time>
                <span>
                  {w.text}
                  <small>{workTitle(v, w)}</small>
                </span>
              </button>
            ))}
          {!open.some((w) => !late(v, w)) && (
            <small>Chưa có lịch sắp tới.</small>
          )}
        </>
      )}
      <h3>Phòng công trình</h3>
      {rooms.slice(0, 5).map(({ p, t, review }) => (
        <button className="cw-entry" key={p.id} onClick={() => go(jumpRoom(p))}>
          <i className="cw-glyph projects">
            <Building2 size={16} />
          </i>
          <span>
            {p.name}
            <small>
              {p.brand} · {t.label}
            </small>
          </span>
          {review ? <b /> : <ChevronRight size={14} />}
        </button>
      ))}
    </div>
  );
}
const prompts = [
  "Mẫu nào cần duyệt?",
  "Việc nào quá hạn?",
  "Tiến độ công trình",
  "Ai nhắc tôi?",
];
function Assistant({
  home,
  questions,
  request,
  reset,
  v,
  items,
  go,
  edit,
}: AgendaProps & {
  home: boolean;
  questions: string[];
  request: (s: string) => void;
  reset: () => void;
}) {
  const desk = useDesk();
  const name = desk?.me.name;
  const rooms = roomsFor(v, name),
    waiting = rooms.filter((r) => r.review),
    open = items.filter((w) => !w.done),
    overdue = open.filter((w) => late(v, w));
  const [text, update] = useState("");
  const log = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (log.current)
      log.current.scrollTop =
        home || !questions.length ? 0 : log.current.scrollHeight;
  }, [questions, home]);
  const next = open.find((w) => w.kind === "task"),
    meeting = open.find((w) => w.kind === "meeting");
  const focus = waiting[0] ?? rooms.find((r) => r.mention) ?? rooms[0];
  const actions: {
    title: string;
    detail: string;
    page: Section;
    click: () => void;
  }[] = [];
  if (focus)
    actions.push({
      title: (focus.review ? "Duyệt mẫu " : "Mở phòng ") + focus.p.name,
      detail: [
        focus.p.brand,
        focus.t.sample?.finish,
        focus.t.sample?.light,
        focus.t.label,
      ]
        .filter(Boolean)
        .join(" · "),
      page: focus.review ? "reviews" : "projects",
      click: () => go(jumpRoom(focus.p, focus.review)),
    });
  for (const w of [next, meeting])
    if (w)
      actions.push({
        title: w.text,
        detail:
          workTitle(v, w) +
          " · " +
          titles[w.owner] +
          " · " +
          (late(v, w) ? "Quá hạn · " : "") +
          dueLabel(w),
        page: w.kind === "meeting" ? "meetings" : "tasks",
        click: () => edit({ previous: w, kind: w.kind }),
      });
  return (
    <div className="cw-main">
      <div ref={log} className="cw-feed" aria-live="polite">
        <div className="cw-heading">
          <h2>
            <i className="cw-glyph ai">
              <Sparkles size={19} />
            </i>
            Trợ lý AI <small>Mô phỏng</small>
          </h2>
          {!home && questions.length > 0 ? (
            <button className="cw-secondary" onClick={reset}>
              <Plus size={15} />
              Hỏi mới
            </button>
          ) : (
            <small>{dateLabel(localTime(v.now))}</small>
          )}
        </div>
        {home ? (
          <>
            <div className="cw-hero vk-chat-cover">
              <TaskMascot action="message" portable={desk?.portable ?? false} />
              <small>VINAKIN · {titles[v.position]}</small>
              <h2>Tổng quan hôm nay</h2>
              <p>
                Bạn có{" "}
                <strong>
                  {open.filter((w) => w.kind === "task").length} việc đang mở
                </strong>{" "}
                và {waiting.length} mẫu cần duyệt.
              </p>
              <div>
                {(
                  [
                    ["projects", rooms.length, "Công trình"],
                    ["reviews", waiting.length, "Chờ duyệt"],
                    ["calendar", overdue.length, "Quá hạn"],
                  ] as const
                ).map(([k, count, label]) => (
                  <button
                    key={k}
                    onClick={() =>
                      go({
                        ...dest(k),
                        query:
                          k === "reviews"
                            ? "Cần tôi duyệt"
                            : k === "calendar"
                              ? "Quá hạn"
                              : "",
                      })
                    }
                  >
                    <b>{count}</b>
                    {label}
                  </button>
                ))}
              </div>
            </div>
            <div className="cw-heading">
              <h3>Ưu tiên hôm nay</h3>
              <button onClick={() => edit({ kind: "task" })}>
                <Plus size={16} />
                Thêm việc
              </button>
            </div>
            <div className="cw-suggestions">
              {actions.map((a, i) => {
                const Icon = menu[a.page][1];
                return (
                  <button key={i} className="cw-entry" onClick={a.click}>
                    <i className={"cw-glyph " + a.page}>
                      <Icon size={19} />
                    </i>
                    <span>
                      {a.title}
                      <small>{a.detail}</small>
                    </span>
                    <ChevronRight size={17} />
                  </button>
                );
              })}
              {!actions.length && (
                <p className="vc-empty">Chưa có mục ưu tiên.</p>
              )}
            </div>
            <small className="cw-source">
              <Clock3 size={13} /> Nguồn · Phòng công trình và lịch công việc
            </small>
          </>
        ) : !questions.length ? (
          <div className="cw-welcome">
            <section className="vk-guide-cover">
              <small>VinaKIN · Trợ lý</small>
              <h2>Hôm nay bạn cần tra cứu gì?</h2>
              <TaskMascot action="message" portable={desk?.portable ?? false} />
            </section>
            <p>Chọn câu hỏi hoặc nhập tên công trình. Trợ lý tìm theo từ khóa trong dữ liệu demo bạn được xem.</p>
            <div className="cw-suggestions">
              {[
                "Công trình nào đang có rủi ro?",
                "Hôm nay tôi có công việc gì?",
                "Có bao nhiêu báo giá đã phát hành?",
                "Tình trạng đơn hàng",
                "Lịch họp hôm nay",
              ].map((q) => (
                <button className="cw-entry" key={q} onClick={() => request(q)}>
                  <Sparkles size={16} />
                  <span>{q}</span>
                  <ArrowUpRight size={15} />
                </button>
              ))}
            </div>
          </div>
        ) : (
          questions.map((q, i) => {
            const a = answer(v, items, q, name);
            return (
              <div key={i} className="cw-exchange">
                <div className="vc-own">
                  <div className="vc-bubble">{q}</div>
                </div>
                <h3>
                  <Sparkles size={15} />
                  VinaKIN AI
                </h3>
                <p>{a.text}</p>
                <div className="cw-actions">
                  {a.links.map((d, j) => (
                    <button key={j} onClick={() => go(d)}>
                      {d.label}
                      <ArrowUpRight size={13} />
                    </button>
                  ))}
                </div>
                <small>Nguồn · {a.source} · Dữ liệu demo hiện tại</small>
              </div>
            );
          })
        )}
      </div>
      <div className="cw-ask">
        <div className="cw-prompts">
          {prompts.map((q) => (
            <button key={q} onClick={() => request(q)}>
              {q}
            </button>
          ))}
        </div>
        <form
          onSubmit={(e) => {
            e.preventDefault();
            if (text.trim()) {
              request(text.trim());
              update("");
            }
          }}
        >
          <Sparkles size={19} />
          <input
            aria-label="Hỏi VinaKIN AI"
            placeholder="Hỏi về công trình, công việc, báo giá…"
            value={text}
            onChange={(e) => update(e.target.value)}
            maxLength={300}
          />
          <button
            className="cw-primary"
            aria-label="Gửi câu hỏi"
            disabled={!text.trim()}
          >
            <ArrowUp size={20} />
          </button>
        </form>
      </div>
    </div>
  );
}
function SearchDialog({
  v,
  items,
  go,
  edit,
  close,
}: AgendaProps & { close: () => void }) {
  const [q, set] = useState("");
  const term = fold(q),
    desk = useDesk();
  const hits: { name: string; detail: string; click: () => void }[] = [];
  for (const k of visibleSections(v))
    if (fold(menu[k][0]).includes(term))
      hits.push({
        name: menu[k][0],
        detail: "Ứng dụng",
        click: () => go(dest(k)),
      });
  for (const { p, t } of matchingRooms(v, term)) {
    const hit =
      term && t.events.find((e) => fold(eventLabel(e.action)).includes(term));
    hits.push({
      name: p.name,
      detail: hit ? eventLabel(hit.action) : p.brand + " · " + t.label,
      click: () => go(jumpRoom(p)),
    });
  }
  for (const e of desk?.entries ?? []) {
    if (e.room.kind !== "project" && fold(e.title).includes(term))
      hits.push({
        name: e.title,
        detail:
          e.room.kind === "direct"
            ? "Chat riêng"
            : "Nhóm · " + e.room.members.length + " thành viên",
        click: () => desk!.open(e.room.id),
      });
    if (term)
      for (const i of findIn(e.items, { text: q }).slice(-8).reverse())
        if (!i.step)
          hits.push({
            name: textOf(i),
            detail: e.title + " · " + i.who + " · " + when(i.at),
            click: () => desk!.open(e.room.id, i.id),
          });
  }
  for (const w of items)
    if (fold(w.text).includes(term))
      hits.push({
        name: w.text,
        detail: dueLabel(w),
        click: () => edit({ kind: w.kind, previous: w }),
      });
  for (const m of latestFiles(v))
    if (fold(m.brand + " " + m.kind).includes(term))
      hits.push({
        name: m.brand + " · " + m.kind,
        detail: "Tài liệu v" + m.version,
        click: () => go({ ...dest("files"), query: m.brand + " " + m.kind }),
      });
  return (
    <Modal label="Tìm kiếm trong Chat" close={close}>
      <form
        className="vc-search"
        onSubmit={(e) => {
          e.preventDefault();
          hits[0]?.click();
        }}
      >
        <Search size={17} />
        <input
          autoFocus
          type="search"
          value={q}
          onChange={(e) => set(e.target.value)}
          placeholder="Tin nhắn, công việc, tệp…"
          aria-label="Từ khóa"
        />
      </form>
      <div className="cw-results">
        {hits.map((h, i) => (
          <button className="cw-entry" key={i} onClick={h.click}>
            <span>
              {h.name}
              <small>{h.detail}</small>
            </span>
            <ChevronRight size={15} />
          </button>
        ))}
        {!hits.length && <p className="vc-empty">Không có kết quả phù hợp.</p>}
      </div>
    </Modal>
  );
}
