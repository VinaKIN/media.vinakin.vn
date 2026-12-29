import { useRef, useState } from "react";
import { byUnit } from "./logic/distribution";
import {
  ChartBar,
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  Columns3,
  Download,
  GripVertical,
  ListFilter,
  Search,
  Users,
  Clock3,
  ClipboardList,
  Target,
} from "lucide-react";
import { SalesMetrics } from "../../components/crm/SalesMetrics";
import { DataTable } from "../../components/crm/DataTable";
import { download } from "./Forms";
import { owner, label, status } from "./Details";
import {
  cash,
  dateVN,
  fold,
  intake,
  locked,
  pay,
  scores,
  shifts,
  steps,
  units,
  type Book,
  type App,
} from "./logic/model";

export type View = {
  quick?:string;
  tab: string;
  q: string;
  metric: string;
  view: string;
  period: string;
  role: string;
  unit: string;
};
export type Nav = (patch: Partial<View>) => void;
type Row = {
  id: string;
  cells: string[];
  group: number;
  late: boolean;
  stage: number;
  org: string;
  caption: string;
  rank: number[];
};
export function visible(b: Book, app: App, role: string, period: string) {
  const admin = ["manager", "director", "hr", "finance"].includes(role);
  const active = b.staff.filter((p) => admin || p.id === role);
  const tasks = b.tasks.filter(
    (t) => admin || t.tech === role || t.sales === role,
  );
  const selected = b.entries.filter(
    (e) =>
      e.period === period &&
      (admin || (e.person === role && locked(b, period))),
  );
  return {
    active,
    tasks,
    selected,
    admin,
    ids:
      app === "people"
        ? active.map((p) => p.id)
        : app === "workflow"
          ? tasks.map((t) => t.id)
          : selected.map((e) => e.person),
  };
}
export function Workspace({
  app,
  b,
  v,
  nav,
  today,
  masked,
  notice,
}: {
  app: App;
  b: Book;
  v: View;
  nav: Nav;
  today: string;
  masked: boolean;
  notice: (s: string) => void;
}) {
  const { period, role, tab, q, metric, unit } = v;
  const { active, tasks, selected, admin } = visible(b, app, role, period);
  const people = app === "people",
    work = app === "workflow",
    board = tab === "board";
  const [page, turn] = useState(0),
    [hidden, hide] = useState<number[]>([]),
    [sort, order] = useState(-1),
    [desc, reverse] = useState(false);
  const [picked, select] = useState<string[]>([]);
  const [over, hover] = useState(-1);
  const [chart, showChart] = useState(false);
  const dragged = useRef<string | null>(null);
  const get = (id: string) => b.staff.find((p) => p.id === id)!;
  const show = (n: number) => (masked ? "••••••" : cash(n));
  const headers = people
    ? [
        "Họ và tên",
        "Mã nhân viên",
        "Bộ phận",
        "Chức danh",
        "Ca làm việc",
        "Trạng thái",
      ]
    : work
      ? [
          "Nhiệm vụ",
          "Báo giá",
          "Phụ trách",
          "Hạn bàn giao",
          "KPI",
          "Bước hiện tại",
        ]
      : ["Nhân viên", "Công", "KPI", "Hiệu suất", "Thực nhận", "Trạng thái"];
  const tags = people
    ? ["Tất cả hồ sơ", "Đang làm việc", "Chờ hồ sơ", "Chờ bàn giao"]
    : work
      ? ["Tất cả việc", "Đang xử lý", "Quá hạn", "Hoàn thành"]
      : ["Tổng nhân viên", "Có điểm KPI", "Có tạm ứng", "Dòng lương cần kiểm tra"];
  const rows: Row[] = people
    ? active.map((p) => ({
        id: p.id,
        cells: [
          p.name,
          p.id,
          units[p.org],
          p.title,
          shifts[p.shift],
          intake[p.phase],
        ],
        group: [2, 3, 1][p.phase],
        late: false,
        stage: p.phase,
        org: p.org,
        caption: p.title,
        rank: [],
      }))
    : work
      ? tasks.map((t) => {
          const late = t.due < today && t.stage < 3 && !t.cancel;
          return {
            id: t.id,
            cells: [
              t.name,
              t.id,
              label(b, owner(t)),
              dateVN(t.due),
              String(t.points),
              status(t),
            ],
            group: t.cancel === 3 ? -1 : t.stage === 3 ? 3 : late ? 2 : 1,
            late,
            stage: t.stage,
            org: get(owner(t)).org,
            caption: status(t),
            rank: [0, 0, 0, Date.parse(t.due), t.points],
          };
        })
      : selected.map((e) => {
          const p = get(e.person),
            s = pay(b, e),
            warn = s.net < 0 || s.source === "Chưa cấu hình";
          return {
            id: p.id,
            cells: [
              p.name,
              String(e.days),
              String(s.points),
              show(s.bonus),
              show(s.net),
              warn
                ? "Cần kiểm tra"
                : locked(b, period)
                  ? "Đã chốt"
                  : "Tạm tính",
            ],
            group: warn ? 3 : 0,
            late: warn,
            stage: 0,
            org: p.org,
            caption: p.title,
            rank: [0, e.days, s.points, s.bonus, s.net],
          };
        });
  const numeric = (i: number) => (work ? i === 4 : !people && i > 0 && i < 5);
  function matches(row: Row, i: number) {
    if (!i) return true;
    if (!people && !work && i !== 3)
      return i === 1
        ? row.rank[2] > 0
        : !!selected.find((e) => e.person === row.id)?.advance;
    return row.group === i;
  }
  const term = fold(q);
  const searched = rows.filter((r) =>
    fold([r.id, ...r.cells, r.caption].join(" ")).includes(term),
  );
  const base = searched.filter((r) => !unit || r.org === unit);
  const comparison = chart
    ? byUnit(searched.filter((r) => matches(r, Number(metric))))
    : [];
  const filtered = base.filter((r) => matches(r, Number(metric)));
  if (sort >= 0)
    filtered.sort(
      (a, b) =>
        (desc ? -1 : 1) *
        (numeric(sort) || (work && sort === 3)
          ? a.rank[sort] - b.rank[sort]
          : a.cells[sort].localeCompare(b.cells[sort], "vi", {
              numeric: true,
            })),
    );
  const max = Math.max(1, Math.ceil(filtered.length / 20)),
    current = Math.min(page, max - 1);
  const displayed = filtered.slice(current * 20, current * 20 + 20);
  const columns = headers.map((_, i) => i).filter((i) => !hidden.includes(i));
  const exportRows = filtered.filter(
    (r) => !picked.length || picked.includes(r.id),
  );
  const open = (view: string) => nav({ view });
  const filter = (patch: Partial<View>) => {
    turn(0);
    select([]);
    nav(patch);
  };
  const icons = [
    people ? Users : work ? ClipboardList : Users,
    work ? Clock3 : Target,
    Clock3,
    CheckCircle2,
  ];
  const columnsBoard = people ? intake : steps;
  if (tab === "scores") {
    const members = active.filter(
      (p) =>
        tasks.some((t) => t.tech === p.id) &&
        fold(p.name + " " + p.id).includes(fold(q)),
    );
    return (
      <section className="ts-surface">
        <div className="ts-tools">
          <div className="ts-search">
            <Search size={17} />
            <input
              aria-label="Tìm nhân viên"
              placeholder="Tìm nhân viên"
              value={q}
              onChange={(e) => filter({ q: e.target.value })}
            />
          </div>
          <b>Chỉ tiêu {b.config.target} điểm / tháng</b>
        </div>
        <div className="ts-goals">
          {members.map((p) => {
            const n = scores(b, p.id, period);
            return (
              <div className="ts-box" key={p.id}>
                <div className="ts-between">
                  <b>{p.name}</b>
                  <strong>
                    {n} / {b.config.target} điểm
                  </strong>
                </div>
                <progress
                  aria-label={p.name}
                  value={Math.min(n, b.config.target)}
                  max={b.config.target}
                />
                <small>
                  {Math.round((100 * n) / b.config.target)}% mục tiêu · Mỗi việc
                  tính một lần
                </small>
                {tasks
                  .filter(
                    (t) =>
                      t.tech === p.id && (t.earned === period || !t.earned),
                  )
                  .map((t) => (
                    <button
                      className="ts-job"
                      key={t.id}
                      onClick={() => open(t.id)}
                    >
                      {t.name}
                      <b>
                        {t.cancel === 3
                          ? "Đã hủy"
                          : !t.earned
                            ? "Chưa tính"
                            : t.points + (t.extra === 2 ? 1 : 0) + " điểm"}
                      </b>
                    </button>
                  ))}
              </div>
            );
          })}
          {!members.length && (
            <p>Chưa có nhân viên kỹ thuật trong phạm vi này.</p>
          )}
        </div>
      </section>
    );
  }
  return (
    <>
      <SalesMetrics
        label="Lọc nhanh"
        items={tags.map((title, i) => ({
          title,
          icon: icons[i],
          value: base.filter((r) => matches(r, i)).length,
          pressed: Number(metric) === i,
          select: () =>
            filter({ metric: i === Number(metric) ? "" : String(i) }),
        }))}
      />
      <section className="ts-surface">
        <div className="ts-tools">
          <div className="ts-search">
            <Search size={17} />
            <input
              type="search"
              aria-label="Tìm kiếm"
              value={q}
              placeholder={
                work
                  ? "Tìm việc, báo giá, người nhận…"
                  : "Tìm tên hoặc mã nhân viên…"
              }
              onChange={(e) => filter({ q: e.target.value })}
            />
          </div>
          <label className="ts-select">
            <ListFilter size={16} />
            <select
              aria-label="Lọc bộ phận"
              value={unit}
              onChange={(e) => filter({ unit: e.target.value })}
            >
              <option value="">Tất cả bộ phận</option>
              {Object.entries(units).map(([k, n]) => (
                <option key={k} value={k}>
                  {n}
                </option>
              ))}
            </select>
          </label>
          <button
            type="button"
            className="ts-btn ts-compare"
            aria-label="Biểu đồ theo bộ phận"
            aria-expanded={chart}
            title="Biểu đồ theo bộ phận"
            onClick={() => showChart(!chart)}
          >
            <ChartBar size={17} />
            <span>Biểu đồ</span>
          </button>
          {(q || metric || unit) && (
            <button
              className="ts-btn"
              onClick={() => filter({ q: "", metric: "", unit: "" })}
            >
              Bỏ lọc
            </button>
          )}
          <small>{filtered.length} kết quả</small>
          {!board && (
            <details className="ts-columns">
              <summary className="ts-btn">
                <Columns3 size={16} />
                Cột
              </summary>
              <div>
                {headers.map(
                  (h, i) =>
                    i > 0 && (
                      <label key={h} className="ts-check">
                        <input
                          type="checkbox"
                          checked={!hidden.includes(i)}
                          onChange={(e) =>
                            hide(
                              e.target.checked
                                ? hidden.filter((n) => n !== i)
                                : [...hidden, i],
                            )
                          }
                        />
                        {h}
                      </label>
                    ),
                )}
              </div>
            </details>
          )}
          {admin && (
            <button
              className="ts-btn"
              title={app==="payroll" && masked ? "Hiện số tiền trước khi xuất" : undefined}
              disabled={!exportRows.length || (app==="payroll" && masked)}
              onClick={() =>
                download(app + "-" + period, [
                  columns.map((i) => headers[i]),
                  ...exportRows.map((r) => columns.map((i) => r.cells[i])),
                ])
              }
            >
              <Download size={16} />
              Xuất {picked.length || "Excel"}
            </button>
          )}
        </div>
        {chart && (
          <section className="ts-distribution" aria-label="So sánh các bộ phận">
            <strong>
              {work ? "Nhiệm vụ" : people ? "Hồ sơ" : "Phiếu lương"} theo bộ
              phận
            </strong>
            <small>
              Tất cả bộ phận · {tags[Number(metric)]} · Chọn thanh để lọc
            </small>
            {comparison.map(({ id, name, count }) => (
              <button
                key={id}
                type="button"
                aria-pressed={unit === id}
                onClick={() => filter({ unit: unit === id ? "" : id })}
              >
                <span>{name}</span>
                <i aria-hidden="true">
                  <i
                    style={{
                      width:
                        (100 * count) / Math.max(1, comparison[0].count) + "%",
                    }}
                  />
                </i>
                <b>{count}</b>
              </button>
            ))}
          </section>
        )}
        {!filtered.length ? (
          <div className="ts-empty">
            <Search />
            <b>Chưa có kết quả</b>
            <p>
              {!admin && app === "payroll"
                ? "Phiếu cá nhân hiển thị sau khi chốt kỳ."
                : "Thử bỏ lọc, đổi kỳ hoặc thêm dữ liệu."}
            </p>
          </div>
        ) : board ? (
          <>
            <div className="ts-board" data-size={columnsBoard.length}>
              {columnsBoard.map((s, i) => {
                const group = filtered.filter((r) => r.stage === i);
                return (
                  <section
                    key={s}
                    data-over={over === i}
                    onDragOver={(e) => {
                      e.preventDefault();
                      hover(i);
                    }}
                    onDragLeave={() => hover(-1)}
                    onDrop={(e) => {
                      e.preventDefault();
                      hover(-1);
                      const id = dragged.current;
                      dragged.current = null;
                      if (
                        !id ||
                        e.dataTransfer.getData("application/x-vinakin-card") !==
                          id
                      )
                        return;
                      const r = filtered.find((a) => a.id === id);
                      if (!r || r.stage + 1 !== i)
                        return notice("Chỉ kéo sang bước kế tiếp.");
                      open(r.id);
                    }}
                  >
                    <h3>
                      <i />
                      {s}
                      <small>{group.length}</small>
                    </h3>
                    {group.map((r) => (
                      <button
                        className="ts-card"
                        key={r.id}
                        data-id={r.id}
                        draggable={
                          role !== "director" &&
                          r.stage < columnsBoard.length - 1 &&
                          r.caption !== "Đã hủy"
                        }
                        onDragStart={(e) => {
                          dragged.current = r.id;
                          e.dataTransfer.effectAllowed = "move";
                          e.dataTransfer.setData(
                            "application/x-vinakin-card",
                            r.id,
                          );
                        }}
                        onDragEnd={() => {
                          dragged.current = null;
                          hover(-1);
                        }}
                        onClick={() => open(r.id)}
                      >
                        <span>
                          <small>{r.id}</small>
                          <GripVertical size={15} />
                        </span>
                        <b>{r.cells[0]}</b>
                        <small>
                          {r.cells[2]} ·{" "}
                          {work ? r.cells[4] + " điểm" : r.caption}
                        </small>
                        <span>
                          <span
                            className={"ts-pill" + (r.late ? " ts-late" : "")}
                          >
                            {work
                              ? (r.late ? "Trễ · " : "") + r.cells[3]
                              : r.cells[4]}
                          </span>
                          <ChevronRight size={16} />
                        </span>
                        {work && r.caption !== s && (
                          <strong>{r.caption}</strong>
                        )}
                      </button>
                    ))}
                    {!group.length && <p className="ts-slot">Chưa có thẻ</p>}
                  </section>
                );
              })}
            </div>
            <p className="ts-tip">
              Mở thẻ hoặc kéo sang bước kế tiếp để kiểm tra trước khi xác nhận.
            </p>
          </>
        ) : (
          <>
            <DataTable
              data={{
                heading: tags[0],
                headers: columns.map((i) => headers[i]),
                rows: displayed.map((r) => ({
                  cells: columns.map((i) => r.cells[i]),
                  more: r.caption,
                })),
              }}
              controls={{
                ids: displayed.map((r) => r.id),
                selected: picked,
                numeric: columns.map(numeric),
                sorted: columns.indexOf(sort),
                desc,
                select: admin
                  ? (ids, on) =>
                      select(
                        on
                          ? [...new Set([...picked, ...ids])]
                          : picked.filter((id) => !ids.includes(id)),
                      )
                  : undefined,
                order: (i) => {
                  reverse(columns[i] === sort && !desc);
                  order(columns[i]);
                  turn(0);
                },
                open: (i) => open(displayed[i].id),
                preview: (i) => (
                  <span className="ts-initial">
                    {displayed[i].cells[0]
                      .split(" ")
                      .map((w) => w[0])
                      .slice(-2)
                      .join("")
                      .toUpperCase()}
                  </span>
                ),
                linkedCell: (i, j) => {
                  const r = displayed[i],
                    k = columns[j];
                  return k === 5 ? (
                    <span className={"ts-pill" + (r.late ? " ts-late" : "")}>
                      {r.cells[k]}
                    </span>
                  ) : (
                    r.cells[k]
                  );
                },
              }}
            />
            <div className="ts-pager">
              <small>
                {current * 20 + 1}–{current * 20 + displayed.length} /{" "}
                {filtered.length}
              </small>
              <button
                className="ts-btn"
                aria-label="Trang trước"
                disabled={!current}
                onClick={() => turn(current - 1)}
              >
                <ChevronLeft size={16} />
              </button>
              <button
                className="ts-btn"
                aria-label="Trang sau"
                disabled={current + 1 >= max}
                onClick={() => turn(current + 1)}
              >
                <ChevronRight size={16} />
              </button>
            </div>
          </>
        )}
      </section>
    </>
  );
}
