import { useState, useRef } from "react";
import {
  Bell,
  Bookmark,
  Maximize2,
  Presentation,
  Undo2,
  History,
  Filter,
  Rows3,
  ArrowUpRight,
  MessageCircle,
  SquarePen,
  ListPlus,
  FileSearch,
  Check,
  Layers3,
  Keyboard,
} from "lucide-react";
import { type Desk, type Change, fold } from "./Review";
import { canSee, measured, people, manager, type Goal } from "./logic/model";
import { period, groupName, findAreas } from "./GoalForms";
import { issues, Exceptions } from "./GoalInsights";
export const filters = [
  "owner",
  "area",
  "filter",
  "sort",
  "face",
  "isolate",
  "group",
  "compare",
  "pick",
  "pg",
  "term",
  "panel",
];
export const reset = Object.fromEntries(filters.map((k) => [k, ""]));
export const scopeList = (g: Goal) => [
  g.axis + " · " + groupName(g),
  ...findAreas(g).map((v) => "Phòng ban · " + v),
  "Tên · " + groupName(g),
];
export function nameRole(user: number) {
  if (user === 9) return "Toàn công ty";
  return (
    [
      "Quản lý đội Vận hành",
      "Việc cần cập nhật",
      "Toàn công ty",
      "Việc cần cập nhật",
      "Việc cần cập nhật",
      "Theo dõi đánh giá",
      "Đối soát kết quả",
    ][user] || "Việc cần cập nhật"
  );
}
export function GoalHeader({ d }: { d: Desk }) {
  const { m, user, q, go } = d,
    p = period(d);
  const panel = q.get("panel");
  return (
    <>
      <select
        aria-label="Chu kỳ mục tiêu"
        className="gx-period"
        value={p.id}
        onChange={(e) => go({ ...reset, period: e.target.value })}
      >
        {m.periods.map((x) => (
          <option key={x.id} value={x.id}>
            {x.name}
            {x.locked ? " · Khóa" : ""}
          </option>
        ))}
      </select>
      <button
        className="kg-btn gx-min"
        aria-label="Chế độ tập trung"
        title="Tập trung"
        aria-pressed={!!q.get("focus")}
        onClick={() => go({ focus: q.get("focus") ? "" : "1" })}
      >
        <Maximize2 />
      </button>
      <button
        className="kg-btn gx-min"
        title="Trình chiếu"
        aria-label="Trình chiếu"
        onClick={() => go({ show: "1", panel: "" })}
      >
        <Presentation />
      </button>
      <button
        className="kg-btn gx-min"
        aria-label="Vừa xem"
        title="Vừa xem"
        aria-pressed={panel === "recent"}
        onClick={() => go({ panel: panel === "recent" ? "" : "recent" })}
      >
        <History />
      </button>
      {m.undo?.user === user && m.undo.version === m.version && (
        <button className="kg-btn" onClick={() => d.send({ kind: "undo" })}>
          <Undo2 /> Hoàn tác
        </button>
      )}
    </>
  );
}
export function FindGoal({
  d,
  gs,
  search,
}: {
  d: Desk;
  gs: Goal[];
  search: string;
}) {
  const names: Record<string, string> = {
    home: "Tổng quan",
    mine: "Mục tiêu của tôi",
    company: "Mục tiêu công ty",
    tree: "Cây mục tiêu",
    map: "Bản đồ BSC",
    members: "Thành viên",
    score: "Bảng điểm",
    kr: "Kết quả then chốt",
    checkin: "Check-in",
    review: "Đánh giá",
    ranking: "Xếp hạng",
    reports: "Báo cáo",
    settings: "Thiết lập",
  };
  const matches = (text: string) => fold(text).includes(fold(search));
  const actions = Object.entries(names).filter(
    ([id, name]) =>
      matches(name) &&
      (manager(d.user) || !["members", "ranking", "settings"].includes(id)),
  );
  const results = gs.filter((g) =>
    matches(g.id + " " + g.title + " " + people[g.owner].name),
  );
  return (
    <section className="kg-card gx-pop">
      <div className="kg-row">
        <h2>
          <Keyboard /> Tìm và thao tác nhanh
        </h2>
        <button
          className="kg-link"
          onClick={() => d.go({ panel: "", term: "" })}
        >
          Đóng · Esc
        </button>
      </div>
      <div className="kg-tools">
        {manager(d.user) && matches("Thêm mục tiêu") && (
          <button className="kg-btn" onClick={() => d.open("new", "goal")}>
            Thêm mục tiêu
          </button>
        )}
        {actions.map(([id, name]) => (
          <button
            key={id}
            className="kg-btn"
            onClick={() => d.go({ ...reset, page: id })}
          >
            {name}
          </button>
        ))}
      </div>
      {results.slice(0, 8).map((g) => (
        <button key={g.id} className="kg-line" onClick={() => d.open(g.id)}>
          <b>{g.title}</b>
          {people[g.owner].name}
          <ArrowUpRight />
        </button>
      ))}
      {!actions.length && !results.length && (
        <p>Không tìm thấy kết quả phù hợp.</p>
      )}
    </section>
  );
}
export function GoalPanels({ d, gs }: { d: Desk; gs: Goal[] }) {
  const panel = d.q.get("panel");
  if (panel === "search") return <FindGoal d={d} gs={gs} search={d.query} />;
  if (panel === "issues") return <Exceptions d={d} gs={gs} />;
  if (panel === "recent") {
    let ids: string[] = [];
    try {
      ids = JSON.parse(
        localStorage.getItem("vk.g.recent." + d.user + "." + period(d).id) ||
          "[]",
      );
    } catch {}
    return (
      <section className="kg-card gx-pop">
        <h2>Chỉ tiêu vừa xem</h2>
        {ids
          .flatMap((id) => gs.filter((g) => g.id === id))
          .map((g) => (
            <button key={g.id} className="kg-line" onClick={() => d.open(g.id)}>
              {g.title}
              <ArrowUpRight />
            </button>
          ))}
        {!ids.length && <p>Mở chi tiết một chỉ tiêu để lưu lối tắt.</p>}
      </section>
    );
  }
  return null;
}
export function GoalFilters({ d, gs, n }: { d: Desk; gs: Goal[]; n: number }) {
  const { user, q, go } = d,
    k = "vk.goal.filters." + user + "." + period(d).id + "." + d.page;
  const [saved, set] = useState<{ name: string; fields: Change }[]>(() => {
    try {
      const r = JSON.parse(localStorage.getItem(k) || "[]");
      return Array.isArray(r) ? r : [];
    } catch {
      return [];
    }
  });
  const [title, change] = useState("");
  const panel = q.get("panel");
  const areas = [...new Set(gs.flatMap(scopeList))].sort();
  function persist(value: typeof saved) {
    try {
      localStorage.setItem(k, JSON.stringify(value));
      set(value);
    } catch {
      d.note("Không lưu được bộ lọc.");
    }
  }
  const count = issues(d, gs).length;
  return (
    <>
      <div className="kg-tools gx-filter">
        <select
          aria-label="Người phụ trách"
          value={q.get("owner") || ""}
          onChange={(e) => go({ owner: e.target.value, pg: "", isolate: "" })}
        >
          <option value="">Tất cả phụ trách</option>
          {people.map(
            (p, i) =>
              (canSee(user, i) || gs.some((x) => x.owner === i)) && (
                <option value={i} key={i}>
                  {p.name}
                </option>
              ),
          )}
        </select>
        <select
          aria-label="Phạm vi"
          value={q.get("area") || ""}
          onChange={(e) => go({ area: e.target.value, pg: "", isolate: "" })}
        >
          <option value="">Mọi phạm vi</option>
          {areas.map((v) => (
            <option key={v}>{v}</option>
          ))}
        </select>
        <select
          aria-label="Sắp xếp"
          value={q.get("sort") || ""}
          onChange={(e) => go({ sort: e.target.value, pg: "" })}
        >
          <option value="">Thứ tự chỉ tiêu</option>
          <option value="asc">Tiến độ thấp trước</option>
          <option value="desc">Tiến độ cao trước</option>
          <option value="name">Theo tên</option>
        </select>
        <button
          className="kg-btn"
          aria-pressed={panel === "saved"}
          title="Lưu và mở bộ lọc"
          onClick={() => go({ panel: panel === "saved" ? "" : "saved" })}
        >
          <Bookmark />
          Bộ lọc{saved.length ? " · " + saved.length : ""}
        </button>
        <button className="kg-link" onClick={() => go(reset)}>
          Bỏ lọc
        </button>
        <small>{n} kết quả</small>
        <span className="kg-space" />
        <button
          className="kg-link gx-attn"
          onClick={() => go({ panel: panel === "issues" ? "" : "issues" })}
        >
          <Bell /> Cần xử lý · {count}
        </button>
      </div>
      {panel === "saved" && (
        <section className="kg-card">
          <div className="kg-tools">
            <Filter />
            <input
              aria-label="Tên bộ lọc"
              placeholder="Tên bộ lọc"
              maxLength={50}
              value={title}
              onChange={(e) => change(e.target.value)}
            />
            <button
              className="kg-btn"
              disabled={!title.trim()}
              onClick={() => {
                persist(
                  [
                    {
                      name: title.trim(),
                      fields: Object.fromEntries(
                        filters
                          .filter((v) => v !== "panel")
                          .map((v) => [v, q.get(v) || ""]),
                      ),
                    },
                    ...saved.filter((x) => x.name !== title.trim()),
                  ].slice(0, 12),
                );
                change("");
              }}
            >
              Lưu bộ lọc
            </button>
          </div>
          {saved.map((x) => (
            <div className="kg-line" key={x.name}>
              <button
                className="kg-link"
                onClick={() => go({ ...reset, ...x.fields })}
              >
                {x.name}
              </button>
              <button
                className="kg-link"
                onClick={() => persist(saved.filter((v) => v.name !== x.name))}
              >
                Gỡ
              </button>
            </div>
          ))}
        </section>
      )}
    </>
  );
}
export function Quick({ g, d }: { g: Goal; d: Desk }) {
  const edit = canSee(d.user, g.owner) && !g.locked;
  return (
    <div className="gx-quick" onClick={(e) => e.stopPropagation()}>
      {edit && !g.split && g.id !== "CTM-1" && (
        <button
          title="Cập nhật"
          aria-label={"Cập nhật " + g.title}
          onClick={() => d.open(g.id, "checkin")}
        >
          <SquarePen />
        </button>
      )}
      <button
        title="Xem nguồn"
        aria-label={"Nguồn " + g.title}
        onClick={() => d.open(g.id)}
      >
        <FileSearch />
      </button>
      {edit && (
        <button
          title="Bình luận"
          aria-label={"Bình luận " + g.title}
          onClick={() => d.open(g.id, "comment")}
        >
          <MessageCircle />
        </button>
      )}
      {edit && d.m.connect && g.cycle === "2026-12" && (
        <button
          title="Giao việc"
          aria-label={"Giao việc " + g.title}
          onClick={() => d.open(g.id, "remedy")}
        >
          <ListPlus />
        </button>
      )}
      <button
        title="Lịch sử"
        aria-label={"Lịch sử " + g.title}
        onClick={() => d.open(g.id, "log")}
      >
        <History />
      </button>
    </div>
  );
}
export function Inline({
  g,
  d,
  children,
}: {
  g: Goal;
  d: Desk;
  children: React.ReactNode;
}) {
  const draftKey = "vk.goal.cell." + d.user + "." + g.id;
  const [draft, retain] = useState<{
    n: string;
    reason: string;
    version: number;
  } | null>(() => {
    try {
      return JSON.parse(sessionStorage.getItem(draftKey) || "null");
    } catch {
      return null;
    }
  });
  const [editing, set] = useState(!!draft);
  function discard() {
    try {
      sessionStorage.removeItem(draftKey);
    } catch {}
    retain(null);
    set(false);
  }
  const [version, capture] = useState(draft?.version ?? d.m.version);

  const ref = useRef<HTMLInputElement>(null);
  const ok =
    !g.split && g.id !== "CTM-1" && canSee(d.user, g.owner) && !g.locked;
  if (!ok) return <>{children}</>;
  return editing ? (
    <form
      className="gx-inline"
      onInput={(e) => {
        const fd = new FormData(e.currentTarget);
        try {
          sessionStorage.setItem(
            draftKey,
            JSON.stringify({
              version,
              n: fd.get("n"),
              reason: fd.get("reason"),
            }),
          );
        } catch {
          d.note("Không thể lưu nháp.");
        }
      }}
      onClick={(e) => e.stopPropagation()}
      onKeyDown={(e) => {
        if (e.key === "Escape") discard();
      }}
      onSubmit={(e) => {
        e.preventDefault();
        if (version !== d.m.version) {
          d.note("Bản gốc đã thay đổi. Hãy đối chiếu và nhập lại.");
          return;
        }
        const fd = new FormData(e.currentTarget);
        const val = Number(fd.get("n")),
          reason = String(fd.get("reason") || "").trim();
        if (!reason || (val === g.base && measured(d.m, g))) {
          d.note("Cần kết quả mới và minh chứng.");
          return;
        }
        if (d.send({ kind: "checkin", id: g.id, value: val, reason }))
          discard();
      }}
    >
      <input
        ref={ref}
        aria-label="Số nhập tay"
        name="n"
        type="number"
        min={g.mode === "Nghịch" ? 0 : g.base}
        max={1e12}
        defaultValue={draft?.n ?? g.base}
        required
      />
      <input
        aria-label="Minh chứng nhanh"
        name="reason"
        maxLength={500}
        required
        placeholder="Minh chứng"
        defaultValue={draft?.reason ?? ""}
      />
      <button title="Lưu" aria-label="Lưu nhanh">
        <Check />
      </button>
      <button type="button" onClick={discard}>
        Hủy
      </button>
    </form>
  ) : (
    <button
      className="gx-number"
      title="Nhấp đúp để nhập lũy kế thủ công"
      onClick={(e) => e.stopPropagation()}
      onDoubleClick={() => {
        capture(d.m.version);
        set(true);
        requestAnimationFrame(() => ref.current?.select());
      }}
      onKeyDown={(e) => {
        if (e.key === "Enter") {
          capture(d.m.version);
          set(true);
        }
      }}
    >
      {children}
    </button>
  );
}
export function Bulk({ d, gs }: { d: Desk; gs: Goal[] }) {
  const key = "vk.goal.density." + d.user;
  const [dense, set] = useState(() => {
    try {
      return localStorage.getItem(key) !== "wide";
    } catch {
      return true;
    }
  });
  const [choose, select] = useState(false),
    [selected, mark] = useState<string[]>([]);
  const avail = gs
    .filter(
      (g) =>
        !g.split && g.id !== "CTM-1" && !g.locked && canSee(d.user, g.owner),
    )
    .slice(0, 100);
  const active = avail.filter((g) => selected.includes(g.id));
  return (
    <div className="gx-bulk" data-dense={dense}>
      <button
        className="kg-link"
        onClick={() => {
          try {
            localStorage.setItem(key, dense ? "wide" : "dense");
          } catch {}
          set(!dense);
        }}
      >
        <Rows3 />
        {dense ? "Giãn dòng" : "Thu gọn"}
      </button>
      {avail.length > 0 && (
        <button className="kg-link" onClick={() => select(!choose)}>
          <Layers3 />
          Chọn nhiều
        </button>
      )}
      {choose && (
        <div className="gx-pick">
          <button
            className="kg-link"
            onClick={() =>
              mark(active.length === avail.length ? [] : avail.map((x) => x.id))
            }
          >
            Chọn / bỏ tất cả
          </button>
          {avail.map((g) => (
            <label className="kg-check" key={g.id}>
              <input
                type="checkbox"
                checked={selected.includes(g.id)}
                onChange={(e) =>
                  mark(
                    e.target.checked
                      ? [...selected, g.id]
                      : selected.filter((v) => v !== g.id),
                  )
                }
              />
              {g.title}
            </label>
          ))}
          <button
            className="kg-btn kg-mainbtn"
            disabled={!active.length}
            onClick={() => d.open("grid", active.map((x) => x.id).join(","))}
          >
            Cập nhật {active.length} dòng
          </button>
        </div>
      )}
    </div>
  );
}

export function Brief({ d, gs }: { d: Desk; gs: Goal[] }) {
  const actor = d.user,
    now = period(d);
  const reviewed = gs.filter((g) => g.review || g.locked).length,
    locked = gs.filter((g) => g.locked).length;
  const pending = d.m.proposals.filter(
    (p) =>
      p.state === "Chờ duyệt" &&
      p.user !== actor &&
      gs.some((g) => g.id === p.goal),
  ).length;
  const directors = people[actor].role === "Giám đốc";
  if (people[actor].role === "Nhân viên")
    return (
      <div className="gx-brief">
        <b>Việc của tôi</b>
        <span>
          {gs.filter((g) => !g.self && !g.locked).length} cần tự đánh giá ·{" "}
          {locked} đã khóa
        </span>
        <button className="kg-link" onClick={() => d.tab("review")}>
          Tự đánh giá →
        </button>
      </div>
    );
  if (directors && pending)
    return (
      <div className="gx-brief">
        <b>{pending} công thức chờ bạn duyệt</b>
        <span>{now.name}</span>
        <button className="kg-link" onClick={() => d.tab("settings")}>
          Đối chiếu phiên bản →
        </button>
      </div>
    );
  if (actor === 5)
    return (
      <div className="gx-brief">
        <b>Tiến độ đánh giá</b>
        <span>
          {gs.filter((g) => g.self).length} đã tự đánh giá · {reviewed} đã nhận
          xét · {locked} đã chốt
        </span>
        <button className="kg-link" onClick={() => d.tab("review")}>
          Kiểm tra hồ sơ →
        </button>
      </div>
    );
  if (actor === 6)
    return (
      <div className="gx-brief">
        <b>Đối soát</b>
        <span>
          {locked} đã khóa ·{" "}
          {
            d.m.corrections.filter((c) => gs.some((g) => g.id === c.goal))
              .length
          }{" "}
          điều chỉnh riêng
        </span>
        <button className="kg-link" onClick={() => d.tab("reports")}>
          Xem nguồn →
        </button>
      </div>
    );
  return null;
}
