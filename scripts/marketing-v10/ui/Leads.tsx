import { receiptLabel } from "../period";
import { localMoment } from "../operations";
import { useState, type ReactNode, useRef, useEffect } from "react";
import {
  Plus,
  Users,
  UserRoundCheck,
  Timer,
  Inbox,
  UploadCloud,
  ArrowDownUp,
  ChevronLeft,
  ChevronRight,
  Columns3,
  Download,
  Filter,
  Search,
  Star,
  X,
  ArrowUp,
  ArrowDown,
  GripVertical,
  ArrowRight,
  Check,
  ArrowUpRight,
} from "lucide-react";
import {
  type Lead,
  type Criteria,
  stages,
  products,
  regions,
  owners,
  channels,
  filterRows,
} from "./logic";
import { leadMetrics } from "./metrics";
import { writeXlsx } from "../../../shared/data/logic/sheet";
export function Drawer({
  title,
  children,
  close,
  wide = false,
}: {
  title: string;
  children: ReactNode;
  close: () => void;
  wide?: boolean;
}) {
  const ref = useRef<HTMLDialogElement>(null);
  useEffect(() => {
    const d = ref.current!,
      last = document.activeElement;
    d.showModal();
    return () => {
      d.close();
      if (last instanceof HTMLElement) last.focus();
    };
  }, []);
  return (
    <dialog
      ref={ref}
      className={wide ? "wide" : ""}
      onCancel={(e) => {
        e.preventDefault();
        close();
      }}
      onClick={(e) => {
        if (
          e.target === e.currentTarget &&
          e.clientX < e.currentTarget.getBoundingClientRect().left
        )
          close();
      }}
      aria-label={title}
    >
      <div className="dhead">
        <h2>{title}</h2>
        <button className="icon" aria-label="Đóng" onClick={close}>
          <X />
        </button>
      </div>
      <div className="dmain">{children}</div>
    </dialog>
  );
}
export function Pill({ row: r }: { row: Lead }) {
  return (
    <span
      className={
        "badge " + (r.stage >= 6 ? "green" : r.stage >= 4 ? "purple" : "")
      }
    >
      {r.callAt
        ? "Hẹn " + localMoment(r.callAt)
        : "rework" in r && r.rework
          ? "Cần bổ sung"
          : stages[r.stage]}
    </span>
  );
}
export function Item({ r, select }: { r: Lead; select: () => void }) {
  return (
    <button className="item" onClick={select}>
      <span>
        <b>{r.name}</b>
        <small>
          {r.id} · {r.brand} · {r.owner}
        </small>
      </span>
      <span className="push">
        {r.late ? (
          <span className="badge amber">Quá hạn</span>
        ) : (
          <Pill row={r} />
        )}
      </span>
      <ChevronRight size={16} />
    </button>
  );
}
export function Blank({ reset }: { reset?: () => void }) {
  return (
    <div className="blank">
      <Search />
      <h3>{reset ? "Không có kết quả phù hợp" : "Chưa có dữ liệu"}</h3>
      {reset ? (
        <button onClick={reset} className="link">
          Bỏ lọc và xem lại
        </button>
      ) : (
        <p>Hồ sơ sẽ xuất hiện khi có yêu cầu mới.</p>
      )}
    </div>
  );
}
export function remembered<T>(
  name: string,
  defaultValue: T,
  guard: (data: unknown) => data is T,
) {
  try {
    const v: unknown = JSON.parse(
      localStorage.getItem("vk.v8." + name) || "null",
    );
    if (guard(v)) return v;
  } catch {}
  return defaultValue;
}
export function save(name: string, value: unknown) {
  try {
    localStorage.setItem("vk.v8." + name, JSON.stringify(value));
    return true;
  } catch {
    return false;
  }
}
const cols = {
  brand: "Thương hiệu",
  source: "Nguồn",
  region: "Địa bàn",
  stage: "Giai đoạn",
  owner: "Phụ trách",
  day: "Ngày nhận",
  points: "Điểm",
  interest: "Nhu cầu",
};
type Col = keyof typeof cols;
const keys = Object.keys(cols).filter((k): k is Col => Object.hasOwn(cols, k));
const defaultCols = keys.slice(0, 6);
const safeColumns = (c: unknown): c is Col[] =>
  Array.isArray(c) &&
  c.length > 0 &&
  new Set(c).size === c.length &&
  c.every((k) => keys.includes(k));
const choices = {
  brand: products,
  source: [...channels, "Khác"],
  stage: stages,
  owner: [...owners, "Chờ phân công", "Chưa phân công"],
  region: [...regions, "Chưa có địa bàn"],
};
function cell(k: Col, r: Lead) {
  return k === "day"
    ? receiptLabel(r)
    : k === "stage"
      ? r.callAt
        ? "Hẹn " + localMoment(r.callAt)
        : stages[r.stage]
      : k === "points" && !r.points
        ? "—"
        : String(r[k]);
}
type Saved = { label: string; f: Criteria };
function presets(v: unknown): v is Saved[] {
  return (
    Array.isArray(v) &&
    v.every(
      (t) =>
        typeof t?.label === "string" &&
        t.f &&
        typeof t.f === "object" &&
        Object.values(t.f).every(
          (w) => typeof w === "string" || typeof w === "boolean",
        ),
    )
  );
}
export function Table({
  data,
  f,
  apply,
  select,
  canExport,
  saveKey,
  notify,
  sales,
  create,
  upload,
}: {
  create?: () => void;
  upload?: () => void;
  data: Lead[];
  f: Criteria;
  apply: (f: Criteria) => void;
  select: (r: Lead) => void;
  canExport: boolean;
  saveKey: string;
  notify: (m: string) => void;
  sales: boolean;
}) {
  const [page, move] = useState(0),
    [size, limit] = useState(20),
    [panel, setPanel] = useState(""),
    [draft, edit] = useState(f),
    [name, rename] = useState(""),
    [saved, store] = useState(() =>
      remembered("filters" + saveKey, [], presets),
    ),
    [columns, setCols] = useState<Col[]>(() =>
      remembered("cols" + saveKey, defaultCols, safeColumns),
    ),
    [sort, order] = useState<{ key: Col | "name"; dir: number }>({
      key: "day",
      dir: -1,
    });
  const items = filterRows(data, f).sort((a, b) => {
    const x = a[sort.key],
      y = b[sort.key];
    return (
      sort.dir *
      (typeof x === "number" && typeof y === "number"
        ? x - y
        : String(x).localeCompare(String(y), "vi"))
    );
  });
  const i = Math.min(page, Math.max(0, Math.ceil(items.length / size) - 1)),
    start = i * size;
  function update(next: Criteria) {
    move(0);
    apply(next);
  }
  function changeCols(next: Col[]) {
    if (!next.length) return;
    setCols(next);
    save("cols" + saveKey, next);
  }
  function shift(k: Col, d: number) {
    const a = columns.slice(),
      j = a.indexOf(k);
    a.splice(j, 1);
    a.splice(j + d, 0, k);
    changeCols(a);
  }
  function download() {
    const sheets = [
      {
        name: "Danh sách",
        rows: [
          ["Mã", "Tên", ...columns.map((k) => cols[k]), "Quá hạn"],
          ...items.map((r) => [
            r.id,
            r.name,
            ...columns.map((k) => cell(k, r)),
            r.late ? "Có" : "Không",
          ]),
        ],
      },
      {
        name: "Theo bước",
        rows: [
          ["Giai đoạn", "Số Lead", "Quá hạn"],
          ...stages.map((t, j) => [
            t,
            String(items.filter((r) => r.stage === j).length),
            String(items.filter((r) => r.stage === j && r.late).length),
          ]),
        ],
      },
    ];
    const url = URL.createObjectURL(
        new Blob([writeXlsx(sheets)], {
          type: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
        }),
      ),
      a = document.createElement("a");
    a.download = "VinaKIN-Lead.xlsx";
    a.href = url;
    a.click();
    setTimeout(() => URL.revokeObjectURL(url), 2500);
    notify("Đã tạo tệp Excel · " + items.length + " hồ sơ");
  }
  function th(k: Col | "name") {
    return (
      <th
        key={k}
        aria-sort={
          sort.key !== k ? "none" : sort.dir === 1 ? "ascending" : "descending"
        }
      >
        <button
          onClick={() => order({ key: k, dir: sort.key === k ? -sort.dir : 1 })}
        >
          {k === "name" ? "Liên hệ" : cols[k]}
          {sort.key !== k ? (
            <ArrowDownUp size={13} />
          ) : sort.dir === 1 ? (
            <ArrowUp size={13} />
          ) : (
            <ArrowDown size={13} />
          )}
        </button>
      </th>
    );
  }
  return (
    <>
      <section className="kpis leadKpis" aria-label="Chỉ số Lead trong phạm vi">
        {leadMetrics(data, sales).map(({ label, total, filter }, index) => {
          const Icon = [Users, UserRoundCheck, Timer, Inbox][index];
          const active = Object.keys({ ...f, ...filter }).every(
            (key) => Reflect.get(f, key) === Reflect.get(filter, key),
          );
          return (
            <button
              key={label}
              className={"card metric m" + index}
              aria-pressed={active}
              onClick={() => update(active ? {} : filter)}
            >
              <span className="flex">
                <i className="mark">
                  <Icon size={17} />
                </i>
                {label}
              </span>
              <strong className="number">{total}</strong>
            </button>
          );
        })}
      </section>
      <article className="card gridcard">
        <div className="rowtitle">
          <h2 className="flex">
            <Users size={18} />
            {sales ? "Bàn giao Kinh doanh" : "Danh sách Lead"}
            <small>{items.length} kết quả</small>
          </h2>
          <div className="tools">
            {upload && (
              <button className="btn" onClick={upload}>
                <UploadCloud />
                Nhập khẩu
              </button>
            )}
            {canExport && (
              <button
                className="btn"
                disabled={!items.length}
                onClick={download}
              >
                <Download />
                Xuất Excel
              </button>
            )}
            {create && (
              <button className="btn primary" onClick={create}>
                <Plus />
                Tạo Lead
              </button>
            )}
          </div>
        </div>
        <div className="tools">
          <label className="search">
            <Search />
            <input
              aria-label="Tìm Lead"
              value={f.query || ""}
              placeholder="Tên, mã, nhu cầu, địa bàn…"
              onChange={(e) => update({ ...f, query: e.target.value })}
            />
          </label>
          <button
            className="btn"
            onClick={() => {
              edit(f);
              setPanel("Bộ lọc nâng cao");
            }}
          >
            <Filter />
            Bộ lọc
          </button>
          <button className="btn" onClick={() => setPanel("Tùy chỉnh cột")}>
            <Columns3 />
            Cột
          </button>
          <button
            className="btn"
            onClick={() => {
              rename("");
              setPanel("Bộ lọc đã lưu");
            }}
          >
            <Star />
            Lưu bộ lọc
          </button>
        </div>
        <div className="tools filters">
          <button
            className={"chip " + (!Object.values(f).some(Boolean) ? "on" : "")}
            onClick={() => update({})}
          >
            Tất cả {data.length}
          </button>
          <button
            className={"chip " + (f.late ? "on" : "")}
            aria-pressed={!!f.late}
            onClick={() => update({ ...f, late: !f.late })}
          >
            Chỉ quá hạn
          </button>
          {Object.entries(f).map(
            ([k, v]) =>
              v &&
              k !== "late" &&
              k !== "query" && (
                <button
                  key={k}
                  className="chip on"
                  onClick={() => update({ ...f, [k]: undefined })}
                >
                  {k === "stage"
                    ? stages[+v]
                    : k === "focus"
                      ? "Đã bàn giao"
                      : k === "day"
                        ? v + "/12"
                        : k === "days"
                          ? v + " ngày"
                          : v}
                  <X size={14} />
                </button>
              ),
          )}
          {saved.map((t) => (
            <button className="chip" key={t.label} onClick={() => update(t.f)}>
              <Star size={13} />
              {t.label}
            </button>
          ))}
        </div>
        {items.length ? (
          <div className="scrollTable">
            <table>
              <thead>
                <tr>
                  {th("name")}
                  {columns.map(th)}
                  <th aria-label="Chi tiết" />
                </tr>
              </thead>
              <tbody>
                {items.slice(start, start + size).map((r) => (
                  <tr key={r.id} onClick={() => select(r)}>
                    <td>
                      <button className="name">
                        <span aria-hidden="true" className="leadAvatar">
                          {r.name
                            .trim()
                            .split(/\s+/)
                            .slice(-2)
                            .map((word) => word[0])
                            .join("")}
                        </span>
                        <b>{r.name}</b>
                        <small>
                          {r.id}
                          {r.late && <em> · Quá hạn</em>}
                        </small>
                      </button>
                    </td>
                    {columns.map((k) => (
                      <td key={k}>
                        {k === "stage" ? <Pill row={r} /> : cell(k, r)}
                      </td>
                    ))}
                    <td>
                      <ArrowUpRight size={16} />
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        ) : (
          <Blank reset={() => update({})} />
        )}
        <div className="foottools">
          <small>
            {items.length ? start + 1 : 0} –{" "}
            {Math.min(start + size, items.length)} / {items.length} hồ sơ
          </small>
          <select
            aria-label="Số dòng"
            value={size}
            onChange={(e) => {
              limit(Number(e.target.value));
              move(0);
            }}
          >
            {[10, 20, 50].map((n) => (
              <option key={n} value={n}>
                {n} dòng
              </option>
            ))}
          </select>
          <button
            aria-label="Trang trước"
            disabled={!i}
            className="icon"
            onClick={() => move(i - 1)}
          >
            <ChevronLeft />
          </button>
          {i + 1}
          <button
            aria-label="Trang sau"
            disabled={start + size >= items.length}
            className="icon"
            onClick={() => move(i + 1)}
          >
            <ChevronRight />
          </button>
        </div>
      </article>
      {panel && (
        <Drawer title={panel} close={() => setPanel("")}>
          {panel === "Bộ lọc nâng cao" ? (
            <>
              <p>Các điều kiện được kết hợp đồng thời.</p>
              {Object.entries(choices).map(([k, values]) => {
                const field = k as keyof typeof choices;
                return (
                  <label className="field" key={k}>
                    {cols[field]}
                    <select
                      value={draft[field] || ""}
                      onChange={(e) =>
                        edit({ ...draft, [field]: e.target.value })
                      }
                    >
                      <option value="">Tất cả</option>
                      {values.map((v, j) =>
                        k === "owner" &&
                        !data.some((r) => r.owner === v) ? null : (
                          <option value={k === "stage" ? String(j) : v} key={v}>
                            {v}
                          </option>
                        ),
                      )}
                    </select>
                  </label>
                );
              })}
              <label className="flex">
                <input
                  type="checkbox"
                  checked={!!draft.late}
                  onChange={(e) => edit({ ...draft, late: e.target.checked })}
                />{" "}
                Chỉ quá hạn
              </label>
              <div className="actions">
                <button className="btn" onClick={() => edit({})}>
                  Đặt lại
                </button>
                <button
                  className="btn primary"
                  onClick={() => {
                    update(draft);
                    setPanel("");
                  }}
                >
                  Áp dụng · {filterRows(data, draft).length} hồ sơ
                </button>
              </div>
            </>
          ) : panel === "Tùy chỉnh cột" ? (
            <>
              <p>
                Cột Liên hệ và nút mở hồ sơ luôn được ghim. Dùng mũi tên hoặc
                kéo để đổi vị trí các cột đang hiện.
              </p>
              {[...columns, ...keys.filter((k) => !columns.includes(k))].map(
                (k) => {
                  const j = columns.indexOf(k);
                  return (
                    <div
                      className="colLine"
                      key={k}
                      draggable={j >= 0}
                      onDragStart={(e) =>
                        e.dataTransfer.setData("text/plain", k)
                      }
                      onDragOver={(e) => e.preventDefault()}
                      onDrop={(e) => {
                        e.preventDefault();
                        const src = columns.find(
                          (x) => x === e.dataTransfer.getData("text/plain"),
                        );
                        if (src && j >= 0) shift(src, j - columns.indexOf(src));
                      }}
                    >
                      <GripVertical size={16} />
                      <label className="flex">
                        <input
                          type="checkbox"
                          checked={j !== -1}
                          disabled={columns.length === 1 && j === 0}
                          onChange={() =>
                            changeCols(
                              j === -1
                                ? [...columns, k]
                                : columns.filter((c) => c !== k),
                            )
                          }
                        />
                        {cols[k]}
                      </label>
                      {j !== -1 && (
                        <>
                          <button
                            className="icon push"
                            aria-label={"Lên " + cols[k]}
                            disabled={!j}
                            onClick={() => shift(k, -1)}
                          >
                            <ArrowUp />
                          </button>
                          <button
                            className="icon"
                            aria-label={"Xuống " + cols[k]}
                            disabled={j === columns.length - 1}
                            onClick={() => shift(k, 1)}
                          >
                            <ArrowDown />
                          </button>
                        </>
                      )}
                    </div>
                  );
                },
              )}
              <div className="actions">
                <button className="btn" onClick={() => changeCols(defaultCols)}>
                  Mặc định
                </button>
                <button className="btn primary" onClick={() => setPanel("")}>
                  <Check />
                  Xong
                </button>
              </div>
            </>
          ) : (
            <>
              <p>
                Lưu điều kiện hiện tại trên trình duyệt theo vai trò. Dùng tên
                khác cho mỗi bộ lọc.
              </p>
              <label className="field">
                Tên bộ lọc
                <input
                  value={name}
                  maxLength={38}
                  onChange={(e) => rename(e.target.value)}
                  placeholder="Ví dụ · Khách GERTIO quá hạn"
                />
              </label>
              <button
                className="btn primary"
                disabled={
                  !name.trim() || saved.some((t) => t.label === name.trim())
                }
                onClick={() => {
                  const next = [...saved, { label: name.trim(), f }];
                  store(next);
                  notify(
                    save("filters" + saveKey, next)
                      ? "Đã lưu bộ lọc"
                      : "Chỉ lưu trong phiên",
                  );
                  setPanel("");
                }}
              >
                Lưu điều kiện
              </button>
              {saved.map((t) => (
                <div className="colLine" key={t.label}>
                  <button
                    className="link"
                    onClick={() => {
                      update(t.f);
                      setPanel("");
                    }}
                  >
                    {t.label} <ArrowRight size={16} />
                  </button>
                  <button
                    className="icon push"
                    aria-label={"Bỏ bộ lọc " + t.label}
                    onClick={() => {
                      const next = saved.filter((v) => v !== t);
                      store(next);
                      save("filters" + saveKey, next);
                    }}
                  >
                    <X />
                  </button>
                </div>
              ))}
            </>
          )}
        </Drawer>
      )}
    </>
  );
}
