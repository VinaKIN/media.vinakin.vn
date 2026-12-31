"use client";
import { SheetDrop } from "../../../shared/ui/SheetDrop";
import { useState, useEffect, useRef, useSyncExternalStore } from "react";
import {
  ArrowDownWideNarrow,
  BookOpen,
  ChevronDown,
  ChevronLeft,
  CircleHelp,
  FileText,
  Filter,
  FolderKanban,
  Inbox,
  LayoutDashboard,
  ListChecks,
  Menu as Bars,
  Network,
  Plus,
  Search,
  Star,
  Workflow,
  X,
} from "lucide-react";
import { LauncherMenu } from "../../../components/crm/Launcher";
import {
  HeaderPanel,
  HeaderTools,
  SuiteBrand,
} from "../../../components/crm/SuiteHeader";
import { useTheme } from "../../../components/crm/Appearance";
import { WorkflowSections } from "../../coordination/WorkflowSections";
import {
  type Book,
  active,
  byStep,
  closed,
  display,
  fold,
  late,
  visible,
  status,
} from "./logic/board";
import { matches, order, filters, sortNames } from "./logic/search";
import {
  Context,
  type UI,
  type Popup,
  Menu,
  tabs,
  stepMenu,
  processMenu,
  useDesk,
  Face,
  remaining,
  time,
} from "./ui";
import { uid, readWrite } from "./store";
import { TaskDialog, Detail } from "./Task";
import { MorePages, Setup } from "./Setup";
import { Exchange } from "./Exchange";
import { exportsMenu } from "./ui";
function subscribe(run: () => void) {
  const ev = ["popstate", "vk-pair", "bp-go"];
  ev.forEach((k) => window.addEventListener(k, run));
  return () => ev.forEach((k) => window.removeEventListener(k, run));
}
function go(patch: Record<string, string>, replace = false) {
  const u = new URL(location.href);
  for (const [k, v] of Object.entries(patch))
    if (v) u.searchParams.set(k, v);
    else u.searchParams.delete(k);
  if (u.href === location.href) return;
  if (replace) history.replaceState(history.state, "", u);
  else history.pushState(null, "", u);
  window.dispatchEvent(new Event("bp-go"));
}
const clear = {
  ...Object.fromEntries(filters.map((k) => [k, ""])),
  term: "",
  order: "",
  job: "",
};
export function ProcessBoard({ portable }: { portable: boolean }) {
  const [light, toggle] = useTheme();
  const search = useSyncExternalStore(
    subscribe,
    () => location.search,
    () => "",
  );
  const query = new URLSearchParams(search),
    user = query.get("role") === "director" ? 2 : 0,
    manager = user === 0;
  const [book, set] = useState<Book | null>(null),
    [popup, modal] = useState<Popup | null>(null),
    [now, tick] = useState(0);
  const [error, err] = useState(""),
    [note, notify] = useState(""),
    [busy, lock] = useState(false),
    [mini, shrink] = useState(false),
    [side, expand] = useState(false);
  const [uploads] = useState(() => new Map<string, File>()),
    locked = useRef(false);
  const [find, look] = useState("");
  const board = useRef<HTMLDivElement>(null);
  function slide(dir: number) {
    const el = board.current?.querySelector(".bp-board");
    if (el)
      el.scrollBy({
        left:
          dir * (el.firstElementChild?.getBoundingClientRect().width || 296),
        behavior: matchMedia("(prefers-reduced-motion:reduce)").matches
          ? "instant"
          : "smooth",
      });
  }
  useEffect(() => {
    let alive = true;
    readWrite()
      .then((b) => {
        if (alive) {
          set(b);
          tick(Date.now());
        }
      })
      .catch(() =>
        err(
          "Không thể mở sổ Workflow trên trình duyệt này. Kiểm tra quyền lưu trữ.",
        ),
      );
    const t = setInterval(() => tick(Date.now()), 30000);
    return () => {
      alive = false;
      clearInterval(t);
    };
  }, []);
  useEffect(() => {
    if (!note) return;
    const timer = setTimeout(() => notify(""), 3400);
    return () => clearTimeout(timer);
  }, [note]);
  useEffect(() => {
    const fn = (e: KeyboardEvent) => {
      if (e.key === "Escape") expand(false);
    };
    window.addEventListener("keydown", fn);
    return () => window.removeEventListener("keydown", fn);
  }, []);
  if (!book) return <p role="status">{error || "Đang mở quy trình…"}</p>;
  const flows = book.flows.filter((f) => !f.removed),
    flow = flows.find((f) => f.id === query.get("process")) || flows[0];
  const requested = query.get("pane") || "board",
    pane = Object.hasOwn(tabs, requested) ? requested : "board";
  const jobs = flow.tasks.filter((t) => visible(t, user));
  const filtered = jobs
    .filter((t) => matches(t, query, now, pane, user))
    .sort((a, b) => order(query, a) - order(query, b));
  const job = jobs.find((t) => t.id === query.get("job"));
  const home = portable ? "workflow.html" : "/workflow";
  const path = (studio: string) =>
    home + "?studio=" + studio + "&role=" + (manager ? "manager" : "director");
  const notice = (s: string) => {
    if (popup) err(s);
    else notify(s);
  };
  function close() {
    modal(null);
    err("");
    uploads.clear();
  }
  const open: UI["open"] = (type, id, ids) => {
    err("");
    modal({ type, id, ids });
  };
  const save: UI["save"] = async (what, apply, after) => {
    if (locked.current || !book) return;
    locked.current = true;
    lock(true);
    err("");
    try {
      const updated = await readWrite({
        rev: book.rev,
        id: flow.id,
        token: uid(),
        by: user,
        uploads,
        what,
        apply,
      });
      set(updated);
      tick(updated.flows.find((f) => f.id === flow.id)?.log[0]?.at || now);
      close();
      notify(what);
      after?.();
    } catch (e) {
      notice(
        e instanceof Error ? e.message : "Không lưu được. Vui lòng thử lại.",
      );
    } finally {
      locked.current = false;
      lock(false);
    }
  };
  const work = jobs.filter(active),
    urgent = work.filter((t) => late(t, now));
  const desk: UI = {
    book,
    flow,
    user,
    manager,
    now,
    uploads,
    jobs,
    filtered,
    pane,
    query,
    go,
    open,
    close,
    save,
    busy,
    notice,
    error,
  };
  function choose(k: string, id = flow.id) {
    go({ ...clear, pane: k, process: id });
    expand(false);
  }
  const title = flow.name + (flow.closed ? " · Đã đóng" : "");
  const top = [
    "board",
    "list",
    "draft",
    "reports",
    "fields",
    "print",
    "settings",
  ];
  const group = flows
    .filter((f) => fold(f.name).includes(fold(find)))
    .sort((a, b) => Number(b.star) - Number(a.star));
  const taskPopup =
    popup &&
    [
      "new",
      "edit",
      "duplicate",
      "assign",
      "watch",
      "due",
      "next",
      "back",
      "fail",
      "move",
      "archive",
      "delete",
      "todoAdd",
      "link",
      "upload",
      "values",
      "send",
      "sent",
      "printJob",
      "restore",
    ].includes(popup.type);
  const exchange =
    popup &&
    [
      ...exportsMenu.map((x) => x[0]),
      "json",
      "readJson",
      "fieldExcel",
    ].includes(popup.type) &&
    popup.type !== "grant";
  return (
    <Context.Provider value={desk}>
      <SheetDrop feature={14} target=".bp-content" label="nhiệm vụ"
        open={!job && !popup && !busy && manager && flow.allowImport && !flow.closed && ["board","list"].includes(pane)
          ? () => open("import") : undefined}>
      <div className={"wa-shell bp-shell " + (light ? "light" : "wa-dark")}>
        <div className={"shell ts wa-header" + (light ? " light" : "")}>
          <LauncherMenu suite="workflow" portable={portable} light={light} />
          <header className="ts-head vn-head">
            <SuiteBrand href={home}>
              <span>Workflow</span>
            </SuiteBrand>
            <WorkflowSections
              active="process"
              portable={portable}
              actor={user}
            />
            <HeaderTools
              light={light}
              toggle={toggle}
              center={portable ? "settings.html" : "/settings"}
              search={{ label: "Tìm nhiệm vụ…", run: () => open("filter") }}
              settings={{
                label: "Thiết lập quy trình",
                run: () => choose("settings"),
              }}
              bell={
                <HeaderPanel title="Nhiệm vụ quá hạn" count={urgent.length}>
                  {urgent.slice(0, 8).map((t) => (
                    <button key={t.id} onClick={() => go({ job: t.id })}>
                      {t.title}
                    </button>
                  ))}
                  {!urgent.length && <p>Không có nhiệm vụ quá hạn.</p>}
                </HeaderPanel>
              }
              account={
                <HeaderPanel title="Tài khoản" account={manager ? "QL" : "GĐ"}>
                  <p>
                    {display(user)} · {manager ? "Quản lý" : "Giám đốc"}
                  </p>
                  <a
                    href={path("map").replace(
                      manager ? "manager" : "director",
                      manager ? "director" : "manager",
                    )}
                  >
                    {manager ? "Xem vai trò Giám đốc" : "Xem vai trò Quản lý"}
                  </a>
                </HeaderPanel>
              }
            />
          </header>
        </div>
        <div
          className={
            "bp " +
            (!flow.showFiles ? "hide-files " : "") +
            (mini ? "mini " : "") +
            (side ? "expanded" : "")
          }
        >
          {side && (
            <button
              className="bp-cover"
              aria-label="Đóng menu"
              onClick={() => expand(false)}
            />
          )}
          <aside className="bp-side">
            <div className="bp-sidehead">
              <strong>Quy trình</strong>
              <button
                title="Thu gọn"
                onClick={() => {
                  expand(false);
                  shrink(!mini);
                }}
              >
                <ChevronLeft size={18} />
              </button>
            </div>
            <label className="bp-find">
              <Search size={16} />
              <input
                aria-label="Tìm quy trình"
                placeholder="Tìm quy trình"
                value={find}
                onChange={(e) => look(e.target.value)}
              />
            </label>
            <div className="bp-nav">
              <button
                className={pane === "my" ? "selected" : ""}
                onClick={() => choose("my")}
              >
                <Inbox />
                Nhiệm vụ của tôi{" "}
                <b>{work.filter((t) => t.owner === user).length}</b>
              </button>
              <button
                className={pane === "todo" ? "selected" : ""}
                onClick={() => choose("todo")}
              >
                <ListChecks />
                Công việc của tôi
              </button>
              <button
                className={pane === "reports" ? "selected" : ""}
                onClick={() => choose("reports")}
              >
                <LayoutDashboard />
                Báo cáo
              </button>
              <h4>Quy trình của nhóm</h4>
              {group.map((f) => (
                <button
                  key={f.id}
                  className={
                    flow.id === f.id &&
                    !["my", "todo", "reports"].includes(pane)
                      ? "selected"
                      : ""
                  }
                  onClick={() => choose("board", f.id)}
                >
                  <FolderKanban />
                  <span>{f.name}</span>
                  {f.star && <Star fill="currentColor" />}
                </button>
              ))}
              {!group.length && <p>Không có kết quả</p>}
              {manager && (
                <>
                  <button onClick={() => open("newFlow")}>
                    <Plus />
                    Tạo quy trình
                  </button>
                  <button onClick={() => open("sample")}>
                    <BookOpen />
                    Tạo từ mẫu
                  </button>
                </>
              )}
              <h4>Tự động hóa</h4>
              <a href={path("flows")}>
                <Workflow />
                Thiết kế luồng
              </a>
              <a href={path("diagram")}>
                <Network />
                Sơ đồ luồng
              </a>
            </div>
            <small>Dữ liệu giả định</small>
          </aside>
          <main className="bp-main">
            <div className="bp-heading">
              <div className="bp-name">
                <button
                  title="Mở menu"
                  className="bp-toggle"
                  onClick={() => {
                    shrink(false);
                    expand(true);
                  }}
                >
                  <Bars size={19} />
                </button>
                <h1>{title}</h1>
                <button
                  title="Hướng dẫn quy trình"
                  onClick={() => open("help")}
                >
                  <CircleHelp size={17} />
                </button>
                <button
                  title="Đánh dấu quan trọng"
                  disabled={!manager}
                  onClick={() =>
                    save(flow.star ? "Đã bỏ đánh dấu" : "Đã đánh dấu", (f) => {
                      f.star = !f.star;
                    })
                  }
                >
                  <Star size={17} fill={flow.star ? "#efac31" : "none"} />
                </button>
              </div>
              <div className="bp-tools">
                <button
                  className="bp-count"
                  title="Bỏ lọc"
                  onClick={() => go(clear)}
                >
                  {filtered.length}/
                  {
                    jobs.filter((t) =>
                      pane === "draft"
                        ? t.draft
                        : pane === "archive"
                          ? t.archived
                          : !t.draft &&
                            (!t.archived ||
                              (["list", "reports"].includes(pane) &&
                                query.get("withArchive") === "1")),
                    ).length
                  }{" "}
                  nhiệm vụ
                </button>
                <label className="bp-find">
                  <Search size={16} />
                  <input
                    type="search"
                    placeholder="Tìm kiếm"
                    aria-label="Tìm nhiệm vụ"
                    value={query.get("term") || ""}
                    onChange={(e) => go({ term: e.target.value }, true)}
                  />
                </label>
                <Menu
                  label="Sắp xếp"
                  items={sortNames.map((n, i) => [
                    String(i),
                    (Number(query.get("order")) === i ? "✓ " : "") + n,
                  ])}
                  onPick={(order) => go({ order })}
                >
                  <ArrowDownWideNarrow size={16} />
                  <span>Sắp xếp</span>
                </Menu>
                <button
                  aria-label="Bộ lọc"
                  className={filters.some((k) => query.has(k)) ? "chosen" : ""}
                  onClick={() => open("filter")}
                >
                  <Filter size={16} />
                  <span>Bộ lọc</span>
                </button>
                {manager && !flow.closed && (
                  <button className="primary" onClick={() => open("new")}>
                    <Plus size={16} />
                    Tạo nhiệm vụ
                  </button>
                )}
                <Menu
                  label="Thao tác quy trình"
                  items={
                    manager
                      ? processMenu
                          .filter(
                            (a) =>
                              !flow.closed ||
                              [
                                "closeFlow",
                                "copyFlow",
                                "audit",
                                "removeFlow",
                              ].includes(a[0]),
                          )
                          .map((a) =>
                            a[0] === "closeFlow" && flow.closed
                              ? ["closeFlow", "Mở lại quy trình"]
                              : a,
                          )
                      : [["audit", "Lịch sử chỉnh sửa"]]
                  }
                  onPick={(k) => open(k)}
                />
              </div>
            </div>
            <div className="bp-tabs">
              {top.map((k) => (
                <button
                  key={k}
                  aria-current={pane === k ? "page" : undefined}
                  onClick={() => go({ pane: k, job: "" })}
                >
                  {tabs[k]}
                </button>
              ))}
              <Menu
                label="Xem thêm"
                items={["log", "email", "members", "archive"].map((k) => [
                  k,
                  tabs[k],
                ])}
                onPick={(k) => choose(k)}
              >
                Xem thêm <ChevronDown size={14} />
              </Menu>
              {pane === "board" && !job && (
                <div className="bp-shift">
                  <button aria-label="Cuộn trái" onClick={() => slide(-1)}>
                    <ChevronLeft size={16} />
                  </button>
                  <button aria-label="Cuộn phải" onClick={() => slide(1)}>
                    <ChevronLeft
                      style={{ transform: "rotate(180deg)" }}
                      size={16}
                    />
                  </button>
                </div>
              )}
            </div>
            {job ? (
              <Detail key={job.id} job={job} />
            ) : query.has("job") ? (
              <div className="bp-empty">
                Không thể mở phiếu này.
                <button onClick={() => go({ job: "" })}>Trở lại</button>
              </div>
            ) : null}
            <div className="bp-content" ref={board} hidden={!!query.get("job")}>
              {pane === "board" ? (
                <Kanban key={flow.id} />
              ) : ["list", "draft", "archive", "my", "todo"].includes(pane) ? (
                <List key={pane + flow.id} />
              ) : (
                <MorePages key={pane + flow.id} />
              )}
            </div>
          </main>
          {popup &&
            (taskPopup ? (
              <TaskDialog key={popup.type} popup={popup} />
            ) : exchange ? (
              <Exchange key={popup.type} kind={popup.type} />
            ) : (
              <Setup popup={popup} key={popup.type} />
            ))}
          {note && (
            <div className="bp-toast" role="status">
              {note}
              <button onClick={() => notify("")}>
                <X size={15} />
              </button>
            </div>
          )}
        </div>
      </div>
      </SheetDrop>
    </Context.Provider>
  );
}
function Kanban() {
  const { flow, filtered, manager, now, jobs, go, open, notice } = useDesk();
  const [over, mark] = useState("");
  return (
    <section className="bp-board" aria-label="Bảng giai đoạn" tabIndex={0}>
      {flow.stages.map((s, i) => {
        const list = filtered.filter((j) => j.stage === s.id),
          n = list.filter((j) => late(j, now)).length,
          all = jobs.filter(
            (t) => t.stage === s.id && !t.archived && !t.draft,
          ).length;
        return (
          <article
            key={s.id}
            aria-label={s.name}
            className={"bp-column " + (over === s.id ? "drop" : "")}
            onDragOver={(e) => {
              if (manager && !flow.closed) {
                e.preventDefault();
                mark(s.id);
              }
            }}
            onDrop={(e) => {
              e.preventDefault();
              mark("");
              const id = e.dataTransfer.getData("text/plain");
              const j = filtered.find((t) => t.id === id);
              if (!j || s.id === j.stage) return;
              if (!active(j)) {
                notice("Nhiệm vụ đã kết thúc");
                return;
              }
              open("move", id, [s.id]);
            }}
          >
            <header>
              <div>
                <b title={s.name}>{s.name}</b>
                <button
                  aria-label={"Thành viên · " + s.name}
                  className="bp-stack"
                  onClick={() => open("team", s.id)}
                >
                  {s.team.slice(0, 2).map((id) => (
                    <Face key={id} id={id} />
                  ))}
                  {s.team.length > 2 && <em>+{s.team.length - 2}</em>}
                </button>
                {manager && !flow.closed && (
                  <Menu
                    label={"Tùy chọn · " + s.name}
                    items={
                      closed(s.id)
                        ? stepMenu.filter(
                            (a) =>
                              ["guide", "before", "hook"].includes(a[0]) &&
                              !(
                                i === flow.stages.length - 1 &&
                                a[0] === "before"
                              ),
                          )
                        : stepMenu
                    }
                    onPick={(k) => open(k, s.id)}
                  >
                    <ChevronDown size={15} />
                  </Menu>
                )}
              </div>
              <div className="bp-track">
                <i
                  style={{
                    width: list.length ? (n / list.length) * 100 + "%" : "0%",
                  }}
                />
              </div>
              <small>
                {list.length}/{all} NV · {n} quá hạn
                <span>{s.hours ? s.hours + " giờ" : "Kết thúc"}</span>
              </small>
            </header>
            <div className="bp-scroll">
              {list.map((j) => (
                <button
                  key={j.id}
                  draggable={manager && !flow.closed && active(j)}
                  onDragStart={(e) => {
                    e.dataTransfer.setData("text/plain", j.id);
                    e.dataTransfer.effectAllowed = "move";
                  }}
                  onDragEnd={() => mark("")}
                  className={
                    "bp-card " +
                    (late(j, now)
                      ? "late"
                      : closed(j.stage)
                        ? j.stage
                        : j.due - now < 4 * 3600000
                          ? "soon"
                          : "")
                  }
                  onClick={() => go({ job: j.id })}
                  title={[
                    j.id,
                    time(j.created),
                    "Công việc " + j.todo.length,
                    "Tài liệu " + Object.values(j.files).flat().length,
                    "Thảo luận " + j.comments.length,
                  ].join(" · ")}
                >
                  <span className="bp-tag">
                    {flow.showIds && <code>{j.id}</code>}
                    {j.tag && <em>{j.tag}</em>}
                    <span>
                      {j.todo.filter((c) => c.done).length}/{j.todo.length} việc
                    </span>
                  </span>
                  <strong>{j.title}</strong>
                  <span className="bp-desc">
                    {flow.fields
                      .filter((x) => j.data[x.id])
                      .slice(0, 5)
                      .map((x) => x.name + ": " + j.data[x.id])
                      .join(" · ") || j.note}
                  </span>
                  <span className="bp-meta">
                    <Face id={j.owner} />
                    {display(j.owner)}
                    <span>
                      {closed(j.stage) ? s.name : remaining(j.due, now)}
                    </span>
                  </span>
                </button>
              ))}
              {!list.length && <div className="bp-none">Chưa có nhiệm vụ</div>}
              {!i && manager && !flow.closed && (
                <button className="bp-quick" onClick={() => open("new")}>
                  <Plus size={16} />
                  Tạo nhiệm vụ
                </button>
              )}
            </div>
          </article>
        );
      })}
    </section>
  );
}
function List() {
  const { pane, query, go, filtered, flow, user, now, open, manager } =
      useDesk(),
    [selected, pick] = useState<string[]>([]);
  const ids = filtered.map((t) => t.id).filter((id) => selected.includes(id));
  return (
    <div className="bp-page">
      <h2>
        {tabs[pane]} · {filtered.length}
      </h2>
      {pane === "list" && (
        <div className="bp-line">
          {Object.entries({
            "": "Nhiệm vụ",
            done: "Hoàn thành",
            open: "Đang xử lý",
            failed: "Thất bại",
            late: "Quá hạn",
          }).map(([k, n]) => (
            <button
              className={(query.get("stateJob") || "") === k ? "chosen" : ""}
              key={k}
              onClick={() => go({ stateJob: k })}
            >
              {n}
            </button>
          ))}
          {manager && !flow.closed && ids.length > 0 && (
            <>
              <button onClick={() => open("next", ids[0], ids)}>
                Chuyển bước ({ids.length})
              </button>
              <button onClick={() => open("back", ids[0], ids)}>
                Chuyển về
              </button>
            </>
          )}
        </div>
      )}
      {pane === "todo" ? (
        filtered.flatMap((t) =>
          t.todo
            .filter((c) => c.by === user)
            .map((c, i) => (
              <button
                key={t.id + i}
                className="bp-row"
                onClick={() => go({ job: t.id })}
              >
                <ListChecks size={16} />
                {c.title} · {t.title}
                <b>{c.done ? "Đã xong" : "Cần làm"}</b>
              </button>
            )),
        )
      ) : (
        <div className="bp-grid">
          <table>
            <thead>
              <tr>
                <th></th>
                {[
                  "Nhiệm vụ",
                  "Giai đoạn",
                  "Trạng thái",
                  "Đã giao cho",
                  "Thời hạn",
                  "Còn lại",
                  "Công việc",
                  "Người tạo",
                  "Thời gian cập nhật",
                  ...flow.fields.map((x) => x.name),
                ].map((h, i) => (
                  <th key={i}>{h}</th>
                ))}
              </tr>
            </thead>
            <tbody>
              {filtered.map((t) => (
                <tr key={t.id}>
                  <td>
                    {manager &&
                      !flow.closed &&
                      pane === "list" &&
                      active(t) && (
                        <input
                          type="checkbox"
                          aria-label={"Chọn " + t.id}
                          checked={ids.includes(t.id)}
                          onChange={(e) =>
                            pick(
                              e.target.checked
                                ? [...ids, t.id]
                                : ids.filter((id) => id !== t.id),
                            )
                          }
                        />
                      )}
                  </td>
                  <td>
                    <button
                      onClick={() =>
                        t.draft && manager && !flow.closed
                          ? open("edit", t.id)
                          : go({ job: t.id })
                      }
                    >
                      <FileText size={15} />
                      {t.title}
                    </button>
                  </td>
                  <td>{byStep(flow, t.stage).name}</td>
                  <td className={late(t, now) ? "danger" : ""}>
                    {status(t, now)}
                  </td>
                  <td>{display(t.owner)}</td>
                  <td>{time(t.due)}</td>
                  <td>{remaining(t.due, now)}</td>
                  <td>{t.todo.length}</td>
                  <td>{display(t.by)}</td>
                  <td>{time(t.modified)}</td>
                  {flow.fields.map((x) => (
                    <td key={x.id}>
                      {t.data[x.id] ||
                        t.files[x.id]?.map((a) => a.name).join(", ") ||
                        "—"}
                    </td>
                  ))}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
      {!filtered.length && (
        <div className="bp-empty">
          {pane === "draft" ? "Chưa có bản nháp nào" : "Không có kết quả"}
        </div>
      )}
    </div>
  );
}
