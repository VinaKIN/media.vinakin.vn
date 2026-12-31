import { PersonImage } from "../../../shared/ui/PersonImage";
import { photoOf } from "../logic/personal";
import { SplitView } from "./Operations";
import { ExcelAction } from "./Documents";
import { phoneKey, intakeFields, missingApplication } from "../logic/intake";
import { useState, useRef, useEffect } from "react";
import {
  Search,
  SlidersHorizontal,
  List,
  LayoutGrid,
  Columns3,
  FileDown,
  Columns2,
  Plus,
  Minus,
  ArrowRight,
  ChevronsUpDown,
} from "lucide-react";
import { fold, units } from "../logic/model";
import { intakeStages, exitStages, offices } from "../logic/people-data";
import { at, type Row } from "../logic/directory";
import { useDesk, Empty, Status, Identity, initials, dt } from "./Desk";
import { download } from "../Forms";
export const labels = [
  "Tổng nhân sự",
  "Đang làm việc",
  "Sắp hết hạn HĐ",
  "Thiếu hồ sơ",
];
export const metrics = [
  () => true,
  (p: Row) => p.active,
  (p: Row) => !p.left && p.due !== undefined && p.due >= 0 && p.due <= 30,
  (p: Row) => !!p.missing.length,
];
import {ReviewState,StaffDrawer,StaffActions,Supervisor,GroupLink,type StaffTool} from "./RosterTools";
import {MemberName,MemberQuick} from "./Groups";
import {circleList} from "../logic/groups";
export const columns: Record<string, (p: Row) => string> = {
  "Mã nhân viên": (p) => p.id,
  "Họ và tên": (p) => p.name,
  "Đơn vị công tác": (p) => p.department,
  "Vị trí công việc": (p) => p.position,
  "Chức danh": (p) => p.title,
  "Loại hợp đồng": (p) => p.contract?.kind ?? "Chưa có",
  "Ngày vào làm": (p) => dt(p.joined),
  "Trạng thái": (p) => p.status,
  "Chi nhánh": (p) => p.branch,
  "Hoàn thiện": (p) => p.percent + "%",
  "Số hợp đồng": (p) => p.contract?.number ?? "—",
  "Ngày hết hạn": (p) => dt(p.contract?.end),
  "Biến động": (p) => p.info.orders.at(-1)?.kind ?? "—",
  "Ngày hiệu lực": (p) => dt(p.info.orders.at(-1)?.on),
  "Đã cấp": (p) => String(p.info.gear.reduce((n, g) => n + g.qty, 0)),
  "Cần thu hồi": (p) => String(p.debt.reduce((n, g) => n + g.qty, 0)),
  "Số điện thoại": (p) => p.info.details?.phone || "—",
  "Email cơ quan": (p) => p.info.details?.workEmail || "—",
};
export const tableRows = (
  rows: Row[],
  cols = Object.keys(columns).slice(0, 8),
) => [cols, ...rows.map((p) => cols.map((k) => columns[k](p)))];
function choices(items: string[]) {
  return Array.from(new Set(items)).map((x) => <option key={x}>{x}</option>);
}
function saved(key: string, defaultCols: string[],available:string[]) {
  try {
    const a: unknown = JSON.parse(localStorage.getItem(key) || "null");
    if (
      Array.isArray(a) &&
      a.length >= 2 &&
      a.every(
        (x: unknown) => typeof x === "string" && available.includes(x),
      )
    )
      return a.filter((x): x is string => typeof x === "string");
  } catch {}
  return defaultCols;
}
export function DirectoryList({ tab }: { tab: string }) {
  const {
    rows,
    open,
    editor,
    save,
    go,
    params,
    role,
    edit,
    demo,
    book,
    today,
  } = useDesk();
  const panel =
    tab === "contracts"
      ? 1
      : tab === "changes"
        ? 2
        : tab === "equipment"
          ? 3
          : 0;
  const [search, find] = useState(""),
    [page, setPage] = useState(1),
    [size, limit] = useState(20),
    [sort, order] = useState(""),
    [dir, direction] = useState(1),

    [mode, show] = useState("table"),
    [selected, check] = useState<string[]>([]),
    [more, expand] = useState(false);
  const {d}=useDesk();
  const [tool,showTool]=useState<StaffTool>();
  const teams=circleList(d).filter(g=>editor||g.members.includes(role));
  const people=new Map(rows.filter(r=>r.active).map(r=>[r.id,r.name]));
  const names=(p:Row)=>p.active?teams.filter(g=>g.members.includes(p.id)).map(g=>g.name):[];
  const main=(p:Row)=>people.get(p.manager)||p.manager||"Chưa chỉ định";
  const peers=(p:Row)=>(d.partners?.[p.id]||[]).filter(id=>id!==p.manager&&people.has(id)).map(id=>people.get(id));
  const fields:typeof columns=panel?columns:{...columns,"Quản lý":p=>[main(p),...peers(p)].join(", "),"Nhóm":p=>names(p).join(", ")};
  const defaults = Object.keys(fields),
    key = "vk.people.columns." + tab + "." + role + (panel?"":".six");
  const [cols, change] = useState(() =>
    saved(key, !panel?[defaults[1],"Email cơ quan","Quản lý","Nhóm",defaults[7]]:[
      ...defaults.slice(0, 2),
      ...defaults.slice(
        panel === 1 ? 10 : panel === 2 ? 12 : panel === 3 ? 14 : 2,
        panel === 1 ? 12 : panel === 2 ? 14 : panel === 3 ? 16 : 6,
      ),
      ...(panel ? [defaults[2], defaults[5]] : []),
      defaults[6],
      defaults[7],
    ],panel?defaults:defaults.filter(k=>k!==defaults[0]&&k!==defaults[2])),
  );
  const [widths, width] = useState<Record<string, number>>({});
  const filter = (k: string) => params.get(k) ?? "";
  const patch = (v: Record<string, string>) => {
    go(v);
    setPage(1);
    check([]);
  };
  const metric = Number(filter("metric")) || 0;
  const base = rows.filter(
    (p) =>
      (panel||!d.rosterBin?.some(x=>x.id===p.id))&&
      (!filter("circle")||(p.active&&teams.some(g=>g.id===filter("circle")&&g.members.includes(p.id))))&&
      (!filter("org") || filter("org") === p.org) &&
      (!filter("contact") ||
        (filter("contact") === "shift"
          ? !p.shift
          : filter("contact") === "workEmail"
            ? !p.info.details?.workEmail &&
              !["Không áp dụng", "Đã thu hồi"].includes(
                p.info.details?.emailStatus ?? "",
              )
            : filter("contact") === "application"
              ? !editor || missingApplication(p.info.details).length > 0
              : !p.info.details?.[filter("contact")])) &&
      (!filter("position") || filter("position") === p.position) &&
      (!filter("branch") || filter("branch") === p.branch) &&
      (!filter("title") || filter("title") === p.title) &&
      (!filter("status") || p.status === filter("status")) &&
      (!filter("type") || columns["Loại hợp đồng"](p) === filter("type")) &&
      (!filter("month") || p.joined.startsWith(filter("month"))) &&
      (!filter("left") || p.quit?.on.startsWith(filter("left"))) &&
      (!filter("assets") || p.debt.length) &&
      (!filter("contractMonth") ||
        p.contract?.end.startsWith(filter("contractMonth"))) &&
      (!filter("year") || p.joined.startsWith(filter("year"))) &&
      (!filter("from") || p.joined >= filter("from")) &&
      (!filter("to") || p.joined <= filter("to")) &&
      (!search ||
        fold(
          [
            p.id,
            p.name,
            p.department,
            p.team,...names(p),main(p),...peers(p),
            p.branch,
            p.position,
            p.title,
            p.info.details?.skills,
            p.info.personal?.about?.skills,
            p.info.standard?.specialization,
            p.info.standard?.skillGrade,
            p.info.standard?.site,
            ...p.info.courses.flatMap((c) => [c.name, c.certificate, c.issuer]),
            p.info.details?.workEmail,
            p.info.details?.phone,
            p.info.details?.candidateCode,
            p.info.details?.personalEmail,
            p.contract?.number,
          ].join(" "),
        ).includes(fold(search)) ||
        (!!phoneKey(search) &&
          p.info.details?.phone?.includes(phoneKey(search)))),
  );
  const matching = base.filter(metrics[metric] ?? metrics[0]);
  const needs =
    editor && !panel
      ? [
          {id:"group",label:"Chưa có nhóm",match:(p:Row)=>p.active&&!names(p).length},
          {id:"withoutLead",label:"Nhóm thiếu trưởng nhóm",match:(p:Row)=>p.active&&teams.some(g=>g.members.includes(p.id)&&!people.has(g.lead))},
          {
            id: "branch",
            label: "Thiếu chi nhánh",
            match: (p: Row) => !p.left && p.branch === "Chưa xác định",
          },
          {
            id: "shift",
            label: "Thiếu ca",
            match: (p: Row) => !p.left && !p.shift,
          },
          {
            id: "manager",
            label: "Thiếu quản lý",
            match: (p: Row) =>
              !p.left && !p.manager && !p.info.standard?.managerException,
          },
        ].map((item) => ({
          ...item,
          count: matching.filter(item.match).length,
        }))
      : [];
  const activeNeed = needs.find((n) => n.id === filter("gap"));
  const filtered = (
    activeNeed ? matching.filter(activeNeed.match) : matching
  ).sort((a, b) =>
    sort
      ? dir *
        (sort === "Ngày vào làm"
          ? a.joined.localeCompare(b.joined)
          : fields[sort](a).localeCompare(fields[sort](b), "vi", {
              numeric: true,
            }))
      : 0,
  );
  const pages = Math.max(1, Math.ceil(filtered.length / size)),
    current = Math.min(pages, page),
    start = (current - 1) * size,
    list = filtered.slice(start, start + size);
  const chosen = filtered.filter((p) => selected.includes(p.id));
  function update(next: string[]) {
    change(next);
    localStorage.setItem(key, JSON.stringify(next));
  }
  const filterKey = "vk.people.filters." + role + "." + tab + "." + demo;
  const keys = [
    "branch",
    "title",
    "type",
    "org",
    "metric",
    "status",
    "month",
    "left",
    "from",
    "to",
    "assets",
    "year",
    "contractMonth",
    "contact",
    "position",
    "gap","circle",
  ];
  const [remember, setRemember] = useState(
    () => localStorage.getItem(filterKey) || "",
  );
  const { message } = useDesk();
  const peek=(quick:string)=>go({quick});
  const person=rows.find(r=>r.id===params.get("quick"));
  return (
    <>
      {!panel && (
        <div className="pp-kpis nm-kpis">
          {labels.map((name, i) => (
            <button
              key={name}
              aria-pressed={metric === i}
              onClick={() =>
                patch({ metric: i && i !== metric ? String(i) : "" })
              }
            >
              <span>{name}</span>
              <strong>{base.filter(metrics[i]).length}</strong>
              <small>
                {
                  [
                    "Trong phạm vi lọc",
                    "Đã nhận việc",
                    "Trong 30 ngày",
                    "Cần bổ sung",
                  ][i]
                }
              </small>
            </button>
          ))}
        </div>
      )}
      {!panel&&tool&&<StaffDrawer tool={tool} close={()=>showTool(undefined)}/>}
      {person&&<MemberQuick key={person.id} p={person} close={()=>peek("")}/>}
      <section title={editor && tab === "list" ? "Thả tệp XLSX, CSV vào bảng hoặc chọn Thêm nhân viên để nhập" : undefined} className={"pp-box pp-list"+(!panel?" nm-list":"")+(more?" nm-expanded":"")}>
        <div className="pp-bar">
          <label className="pp-search">
            <Search size={16} />
            <input
              type="search"
              placeholder="Mã, tên, điện thoại, email…"
              aria-label="Tìm nhân viên"
              value={search}
              onChange={(e) => {
                find(e.target.value);
                setPage(1);
                check([]);
              }}
            />
          </label>
          {!panel&&<select aria-label="Lọc nhóm" value={filter("circle")} onChange={e=>patch({circle:e.target.value})}><option value="">Tất cả nhóm</option>{teams.map(g=><option key={g.id} value={g.id}>{g.name}</option>)}</select>}
          <select
            aria-label="Trạng thái"
            value={filter("status")}
            onChange={(e) => patch({ status: e.target.value })}
          >
            <option value="">Tất cả trạng thái</option>
            {choices(rows.map((p) => p.status))}
          </select>
          <button
            className="ts-btn"
            aria-label="Bộ lọc"
            aria-expanded={more}
            onClick={() => expand(!more)}
          >
            <SlidersHorizontal size={16} />
            Bộ lọc{(filter("title")||filter("type")||filter("org")||filter("status")||filter("circle"))?" •":""}
          </button>
          <button
            className="pp-link nm-clear"
            onClick={() => {
              find("");
              patch(Object.fromEntries(keys.map((k) => [k, ""])));
            }}
          >
            Bỏ lọc
          </button>
        </div>
        {more && (
          <div className="pp-bar pp-info">
          <select
            aria-label="Chức danh"
            value={filter("title")}
            onChange={(e) => patch({ title: e.target.value })}
          >
            <option value="">Tất cả chức danh</option>
            {choices(rows.map((p) => p.title))}
          </select>
          <select
            aria-label="Loại hợp đồng"
            value={filter("type")}
            onChange={(e) => patch({ type: e.target.value })}
          >
            <option value="">Loại hợp đồng</option>
            {choices(rows.map(columns["Loại hợp đồng"]))}
          </select>

            <select
              aria-label="Chi nhánh"
              value={filter("branch")}
              onChange={(e) => patch({ branch: e.target.value })}
            >
              <option value="">Tất cả chi nhánh</option>
              {choices([...offices, "Chưa xác định"])}
            </select>
            <select
              aria-label="Vị trí"
              value={filter("position")}
              onChange={(e) => patch({ position: e.target.value })}
            >
              <option value="">Tất cả vị trí</option>
              {choices(rows.map((p) => p.position))}
            </select>
            <select
              aria-label="Thông tin cần bổ sung"
              value={filter("contact")}
              onChange={(e) => patch({ contact: e.target.value })}
            >
              <option value="">Thông tin cần bổ sung</option>
              <option value="phone">Thiếu điện thoại</option>
              <option value="workEmail">Thiếu email cơ quan</option>
              {editor && (
                <option value="application">Thiếu thông tin ứng tuyển</option>
              )}
              <option value="emergencyPhone">Thiếu liên hệ khẩn cấp</option>
              <option value="shift">Chờ xếp ca</option>
            </select>
            {["from", "to"].map((k, i) => (
              <label key={k}>
                {i ? "Đến" : "Vào từ"}{" "}
                <input
                  type="date"
                  value={filter(k)}
                  onChange={(e) => patch({ [k]: e.target.value })}
                />
              </label>
            ))}
            <button
              className="ts-btn"
              onClick={() => {
                const s = JSON.stringify(keys.map(filter));
                localStorage.setItem(filterKey, s);
                setRemember(s);
                message("Đã lưu bộ lọc trên máy này");
              }}
            >
              Lưu bộ lọc
            </button>
            {remember && (
              <button
                className="ts-btn"
                onClick={() => {
                  try {
                    const data: unknown = JSON.parse(remember);
                    if (
                      Array.isArray(data) &&
                      data.every((x: unknown) => typeof x === "string")
                    )
                      patch(
                        Object.fromEntries(keys.map((k, i) => [k, data[i]])),
                      );
                  } catch {
                    message("Không đọc được bộ lọc");
                  }
                }}
              >
                Dùng bộ lọc đã lưu
              </button>
            )}
          </div>
        )}
        {(activeNeed || needs.some((n) => n.count > 0)) && (
          <div
            className="pp-bar pp-needs"
            role="group"
            aria-label="Việc cần bổ sung"
          >
            <strong>Cần bổ sung</strong>
            <span>Đang xét {matching.length} hồ sơ</span>
            {needs
              .filter((n) => n.count || n === activeNeed)
              .map((n) => (
                <button
                  className="pp-chip"
                  type="button"
                  key={n.id}
                  aria-pressed={n === activeNeed}
                  onClick={() => patch({ gap: n === activeNeed ? "" : n.id })}
                >
                  {n.label} · {n.count}
                </button>
              ))}
            {activeNeed && (
              <button
                className="pp-link"
                type="button"
                onClick={() => patch({ gap: "" })}
              >
                Bỏ lọc thiếu thông tin
              </button>
            )}
          </div>
        )}
        <div className="pp-bar pp-tools">
          {!panel?<select aria-label="Đơn vị công tác" value={filter("org")} onChange={e=>patch({org:e.target.value})}><option value="">Tất cả đơn vị</option>{Object.entries(units).map(([k,label])=><option key={k} value={k}>{label} · {rows.filter(r=>r.org===k).length}</option>)}</select>:Object.entries(units).map(([k, label]) => (
            <button
              className="pp-chip"
              key={k}
              aria-pressed={filter("org") === k}
              onClick={() => patch({ org: filter("org") === k ? "" : k })}
            >
              {label} · {rows.filter((r) => r.org === k).length}
            </button>
          ))}
          {["month", "left", "year", "assets", "contractMonth"].map(
            (k) =>
              filter(k) && (
                <button
                  className="pp-chip"
                  key={k}
                  onClick={() => patch({ [k]: "" })}
                >
                  {
                    {
                      month: "Vào",
                      left: "Nghỉ",
                      year: "Năm vào",
                      assets: "Đang giữ tài sản",
                      contractMonth: "Hết hạn",
                    }[k]
                  }{" "}
                  {filter(k)} ×
                </button>
              ),
          )}
          <span className="pp-grow" />
          {!panel&&editor&&<button className="pp-link" onClick={()=>showTool({mode:"bin"})}>Thùng rác{d.rosterBin?.length?" · "+d.rosterBin.length:""}</button>}
          <div className="pp-bar">
            {!panel && (
              <button
                className="ts-btn"
                aria-pressed={mode === "split"}
                onClick={() => show("split")}
              >
                <Columns2 size={16} />
                Hai ngăn
              </button>
            )}
            {[List, LayoutGrid, Columns2].map((Icon, i) => (
              <button
                key={i}
                aria-label={["Bảng", "Thẻ", "Kanban"][i]}
                aria-pressed={mode === ["table", "cards", "kanban"][i]}
                className="ts-btn"
                onClick={() => show(["table", "cards", "kanban"][i])}
              >
                <Icon size={17} />
              </button>
            ))}
          </div>
          {mode === "table" && (
            <details>
              <summary className="ts-btn">
                <Columns3 size={16} />
                Cột
              </summary>
              <div className="pp-menu">
                {defaults.slice(2).filter(k=>panel||k!==defaults[2]).map((k) => (
                  <label key={k}>
                    <input
                      type="checkbox"
                      checked={cols.includes(k)}
                      onChange={() =>
                        update(
                          cols.includes(k)
                            ? cols.filter((c) => c !== k)
                            : [...cols, k],
                        )
                      }
                    />
                    {k}
                  </label>
                ))}
              </div>
            </details>
          )}
          {editor && (
            <button
              disabled={!filtered.length}
              className="ts-btn"
              onClick={async () => {
                const s = chosen.length ? chosen : filtered;
                if (await save("", { kind: "export", count: s.length }))
                  download("Nhan-su", [
                    ["Dữ liệu giả định", "Người xuất · Nhân sự"],
                    cols,...s.map(r=>cols.map(k=>fields[k](r))),
                  ]);
              }}
            >
              <FileDown size={16} />
              Xuất Excel {chosen.length || ""}
            </button>
          )}
          {!panel && editor && (
            <button
              className="ts-btn"
              disabled={!filtered.length}
              onClick={async () => {
                const subset = chosen.length ? chosen : filtered;
                const template = intakeFields(book, today, true);
                if (await save("", { kind: "export", count: subset.length }))
                  download("Cap-nhat-ho-so", [
                    ["Dữ liệu giả định", "Người xuất · Nhân sự"],
                    template.map((f) => f.label),
                    ...subset.map((p) =>
                      template.map((f) =>
                        f.key === "id"
                          ? p.id
                          : f.key === "birthday"
                            ? p.info.birthday
                            : (p.info.extra?.[f.key] ??
                              p.info.details?.[f.key] ??
                              ""),
                      ),
                    ),
                  ]);
              }}
            >
              <FileDown size={16} />
              Xuất để cập nhật
            </button>
          )}
        </div>
        {!panel && editor && more && (
          <details className="px-more">
            <summary>Mẫu nhập khác</summary>
            <div className="pp-bar">
              {[
                ["assets", "Tài sản"],
                ["papers", "Giấy tờ"],
                ["courses", "Đào tạo"],
              ].map(([key, title]) => (
                <span key={key}>
                  {title} <ExcelAction topic={key} />
                </span>
              ))}
            </div>
          </details>
        )}
        {!filtered.length ? (
          <Empty />
        ) : mode === "split" ? (
          <SplitView list={list} />
        ) : mode === "kanban" ? (
          <Board subset={filtered} />
        ) : mode === "cards" ? (
          <div className="pp-cards">
            {list.map((p) => (
              <section className="pp-box" key={p.id}>
                <Identity p={p} panel={panel} />
                <p>
                  {p.id} · {p.title}
                </p>
                <small>
                  {p.department} · {p.branch}
                </small>
                <Status p={p} />
                <progress value={p.percent} max={100} />
                <button className="pp-link" onClick={() => open(p.id, panel)}>
                  Mở hồ sơ →
                </button>
              </section>
            ))}
          </div>
        ) : (
          <div className={"pp-scroll"+(!panel?" nm-table":"")}>
            <table>
              <thead>
                <tr>
                  {editor && (
                    <th>
                      <input
                        type="checkbox"
                        aria-label="Chọn cả trang"
                        checked={list.every((r) => selected.includes(r.id))}
                        onChange={(e) =>
                          check(e.target.checked ? list.map((p) => p.id) : [])
                        }
                      />
                    </th>
                  )}
                  {cols.map((k, i) => (
                    <th
                      key={k}
                      draggable={i > 1}
                      style={{ minWidth: widths[k] }}
                      onDragStart={(e) => e.dataTransfer.setData("column", k)}
                      onDragOver={(e) => e.preventDefault()}
                      onDrop={(e) => {
                        const x = e.dataTransfer.getData("column");
                        if (i > 1 && cols.indexOf(x) > 1) {
                          const next = cols.filter((c) => c !== x);
                          next.splice(i, 0, x);
                          update(next);
                        }
                      }}
                    >
                      <button
                        onClick={() => {
                          direction(sort === k ? -dir : 1);
                          order(k);
                        }}
                      >
                        {!panel&&k===defaults[7]?"Trạng thái xác minh":k}{" "}
                        {sort === k ? (
                          dir === 1 ? (
                            "↑"
                          ) : (
                            "↓"
                          )
                        ) : (
                          <ChevronsUpDown size={12} />
                        )}
                      </button>
                      {i > 1 && (
                        <span
                          role="separator"
                          aria-label={"Độ rộng " + k}
                          tabIndex={0}
                          onKeyDown={(e) =>
                            width({
                              ...widths,
                              [k]: Math.max(
                                98,
                                (widths[k] ?? 160) +
                                  (e.key === "ArrowRight" ? 20 : -20),
                              ),
                            })
                          }
                          onPointerDown={(e) => {
                            e.currentTarget.setPointerCapture(e.pointerId);
                            e.stopPropagation();
                          }}
                          onPointerMove={(e) => {
                            if (e.currentTarget.hasPointerCapture(e.pointerId))
                              width({
                                ...widths,
                                [k]: Math.max(
                                  98,
                                  e.clientX -
                                    (e.currentTarget.parentElement?.getBoundingClientRect()
                                      .left ?? 0),
                                ),
                              });
                          }}
                        />
                      )}
                    </th>
                  ))}
                  {(!panel||editor)&&<th>Thao tác</th>}
                </tr>
              </thead>
              <tbody>
                {list.map((p) => (
                  <tr key={p.id} onClick={() => open(p.id, panel)}>
                    {editor && (
                      <td onClick={(e) => e.stopPropagation()}>
                        <input
                          aria-label={"Chọn " + p.id}
                          type="checkbox"
                          checked={selected.includes(p.id)}
                          onChange={(e) =>
                            check(
                              e.target.checked
                                ? [...selected, p.id]
                                : selected.filter((x) => x !== p.id),
                            )
                          }
                        />
                      </td>
                    )}
                    {cols.map((k) => (
                      <td data-field={k} key={k} className={k === defaults[0] ? "pp-pin" : ""}>
                        {k === defaults[1] ? (
                        panel ? <Identity p={p} panel={panel}/> : (
                          <MemberName p={p} quick={()=>peek(p.id)}
                            showCode={search.trim().toUpperCase() === p.id.toUpperCase()} />
                        )
                        ) : k==="Nhóm"?(
                          <button className="nm-tags" onClick={e=>{e.stopPropagation();if(editor&&p.active)showTool({mode:"teams",person:p});else peek(p.id)}} title={names(p).join(", ")}>{names(p)[0]||"—"}{names(p).length>1&&<b> +{names(p).length-1}</b>}</button>
                        ) : k==="Quản lý"?(
                          <Supervisor p={p} open={()=>peek(p.id)}/>
                        ) : k === defaults[7] ? (
                          panel?<Status p={p}/>:<div className="vk-status"><ReviewState p={p}/><GroupLink p={p} show={showTool}/></div>
                        ) : (
                          columns[k](p)
                        )}
                      </td>
                    ))}
                    {!panel&&<td><StaffActions p={p} show={showTool} peek={()=>peek(p.id)}/></td>}
                    {panel > 0 && editor && (
                      <td>
                        <button
                          className="pp-link"
                          onClick={(e) => {
                            e.stopPropagation();
                            edit({
                              id: p.id,
                              action:
                                panel === 1
                                  ? "contract"
                                  : panel === 2
                                    ? "order"
                                    : "gear",
                            });
                          }}
                        >
                          {panel === 1
                            ? "Lập hợp đồng"
                            : panel === 2
                              ? "Quyết định"
                              : "Cấp phát"}
                        </button>
                      </td>
                    )}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
        {mode !== "kanban" && (
          <div className="pp-bar pp-pages">
            <span>
              {filtered.length ? start + 1 : 0}–{start + list.length} /{" "}
              {filtered.length} hồ sơ
            </span>
            <span className="pp-grow" />
            <select
              aria-label="Số dòng mỗi trang"
              value={size}
              onChange={(e) => {
                limit(Number(e.target.value));
                setPage(1);
              }}
            >
              {[10, 20, 50, 100].map((n) => (
                <option key={n} value={n}>
                  {n} dòng
                </option>
              ))}
            </select>
            <button
              className="ts-btn"
              disabled={current === 1}
              onClick={() => setPage(current - 1)}
            >
              ‹
            </button>
            {current} / {pages}
            <button
              className="ts-btn"
              disabled={current === pages}
              onClick={() => setPage(current + 1)}
            >
              ›
            </button>
          </div>
        )}
      </section>
    </>
  );
}
export function Board({
  exit = false,
  subset,
}: {
  exit?: boolean;
  subset?: Row[];
}) {
  const { rows, open, editor, edit, today, message } = useDesk();
  const stages = exit ? exitStages : intakeStages;
  const group = (subset ?? rows).filter((p) => !!p.quit === exit);
  const [all, set] = useState(!!subset);
  const step = (r: Row) => (exit ? r.info.exit : r.info.stage);
  const visible = all
    ? group
    : group.filter((r) => step(r) < stages.length - 1);
  function advance(p: Row) {
    edit({ id: p.id, action: exit ? "quit" : "stage" });
  }
  return (
    <section className="pp-box">
      <div className="pp-bar">
        <h3>{visible.length} hồ sơ</h3>
        <button className="ts-btn" onClick={() => set(!all)}>
          {all ? "Ẩn đã xong" : "Hiện đã xong"}
        </button>
        {exit && editor && (
          <button
            className="ts-btn"
            onClick={() => edit({ id: "", action: "order", kind: "Nghỉ việc" })}
          >
            Ghi nhận nghỉ việc
          </button>
        )}
      </div>
      {!visible.length && <Empty>Không có hồ sơ đang chờ.</Empty>}
      <div className="pp-board">
        {stages.map((s, i) => {
          const items = visible.filter((r) => step(r) === i);
          return (
            <section
              key={s}
              onDragOver={(e) => {
                e.preventDefault();
                e.currentTarget.classList.add("pp-over");
              }}
              onDragLeave={(e) => e.currentTarget.classList.remove("pp-over")}
              onDrop={(e) => {
                e.preventDefault();
                e.currentTarget.classList.remove("pp-over");
                const p = visible.find(
                  (r) => r.id === e.dataTransfer.getData("stage"),
                );
                if (editor && p && step(p) + 1 === i) advance(p);
                else message("Chỉ chuyển sang bước kế tiếp.");
              }}
            >
              <b>
                {s} · {items.length}
              </b>
              {items.map((p) => (
                <article
                  key={p.id}
                  draggable={editor}
                  onDragStart={(e) => e.dataTransfer.setData("stage", p.id)}
                >
                  <Identity p={p} />
                  <small>
                    {p.id} · {p.info.owner}
                  </small>
                  <progress max={stages.length - 1} value={i} />
                  <small>
                    {Math.max(
                      0,
                      Math.floor(
                        (Date.parse(today) - Date.parse(p.info.since)) /
                          86400000,
                      ),
                    )}{" "}
                    ngày chờ · Hạn {dt(p.info.due)}
                  </small>
                  {!!p.missing.length && !exit && (
                    <small>Thiếu {p.missing.length} giấy tờ</small>
                  )}
                  <div className="pp-bar">
                    <button className="pp-link" onClick={() => open(p.id)}>
                      Hồ sơ
                    </button>
                    {editor && i < stages.length - 1 && (
                      <button className="ts-btn" onClick={() => advance(p)}>
                        Chuyển bước <ArrowRight size={14} />
                      </button>
                    )}
                  </div>
                </article>
              ))}
            </section>
          );
        })}
      </div>
    </section>
  );
}
export function Structure() {
  const { rows, editor, d, edit, open, today, book } = useDesk();
  const [q, find] = useState(""),
    [scale, zoom] = useState(1),
    [date, pick] = useState(today),
    [expanded, set] = useState(false);
  const ref = useRef<HTMLDivElement>(null);
  const staff = book.staff
    .map((p) => at(p, d, date))
    .filter((p) => !p.left && p.joined <= date);
  const match = staff.filter((p) =>
    fold(p.name + " " + p.id).includes(fold(q)),
  );
  const hit = q ? match[0]?.id : "";
  useEffect(() => {
    if (hit)
      ref.current
        ?.querySelector<HTMLElement>(".pp-hit")
        ?.scrollIntoView({ block: "nearest", inline: "nearest" });
  }, [hit, q]);
  function tree(group: Row[], level: number): React.ReactNode {
    const key = (["branch", "org", "department", "team"] as const)[level];
    if (!key)
      return (
        <div className="pp-members">
          {group.map((p) => (
            <button
              key={p.id}
              draggable={editor && date === today}
              className={hit === p.id ? "pp-hit" : ""}
              title={p.title}
              onDragStart={(e) => e.dataTransfer.setData("person", p.id)}
              onClick={() => open(p.id)}
            >
              <span className="pp-avatar">
                <PersonImage token={photoOf(p, "avatar")?.file.key}>
                  {initials(p.name)}
                </PersonImage>
              </span>
              {p.name}
              <small>
                {p.title} · Quản lý{" "}
                {rows.find((r) => r.id === p.manager)?.name || "—"}
              </small>
            </button>
          ))}
        </div>
      );
    return [...new Set(group.map((r) => r[key]))].map((value) => {
      const sub = group.filter((p) => p[key] === value),
        target = sub[0];
      return (
        <details
          key={value}
          open={!!q || expanded || level < 2}
          onDragOver={(e) => e.preventDefault()}
          onDrop={(e) => {
            e.preventDefault();
            e.stopPropagation();
            const id = e.dataTransfer.getData("person");
            const source = rows.find((r) => r.id === id);
            if (editor && date === today && source)
              edit({
                id,
                action: "order",
                to: {
                  ...source.info.base,
                  position: source.position,
                  title: source.title,
                  branch: target.branch,
                  org: target.org,
                  department: target.department,
                  team: target.team,
                  manager: target.manager,
                },
              });
          }}
        >
          <summary>
            {key === "org" ? units[target.org] : value} · {sub.length}{" "}
            {key === "org" &&
              " / " +
                (d.targets[target.branch + "-" + target.org] ??
                  "Chưa cấu hình")}
          </summary>
          {tree(sub, level + 1)}
        </details>
      );
    });
  }
  return (
    <section className="pp-box">
      <div className="pp-bar">
        <input
          type="search"
          value={q}
          placeholder="Tìm nhân viên…"
          onChange={(e) => find(e.target.value)}
        />
        <input
          aria-label="Xem tại ngày"
          type="date"
          max={today}
          value={date}
          onChange={(e) => pick(e.target.value || today)}
        />
        <button className="ts-btn" onClick={() => set(!expanded)}>
          {expanded ? "Thu gọn" : "Mở rộng"}
        </button>
        <button
          className="ts-btn"
          aria-label="Thu nhỏ"
          onClick={() => zoom(Math.max(0.6, scale - 0.1))}
        >
          <Minus size={16} />
        </button>
        {Math.round(scale * 100)}%
        <button
          className="ts-btn"
          aria-label="Phóng to"
          onClick={() => zoom(Math.min(2, scale + 0.1))}
        >
          <Plus size={16} />
        </button>
        <button
          className="ts-btn"
          onClick={() => {
            set(true);
            requestAnimationFrame(() => window.print());
          }}
        >
          In sơ đồ
        </button>
      </div>
      <p>
        Thuộc đơn vị theo quyết định đã ghi nhận. Kéo nhân viên thả vào tổ để
        xem trước điều chuyển.
      </p>
      <div
        className="pp-tree"
        ref={ref}
        onPointerDown={(e) => {
          if (e.target === e.currentTarget)
            e.currentTarget.setPointerCapture(e.pointerId);
        }}
        onPointerMove={(e) => {
          if (e.currentTarget.hasPointerCapture(e.pointerId))
            e.currentTarget.scrollBy(-e.movementX, -e.movementY);
        }}
      >
        <div style={{ zoom: scale }}>
          <h3>VinaKIN Group · {match.length}</h3>
          {tree(match, 0)}
          {!match.length && <Empty />}
        </div>
      </div>
    </section>
  );
}
