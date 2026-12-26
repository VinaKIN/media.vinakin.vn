import { useState } from "react";
import {
  CalendarRange,
  CalendarDays,
  SlidersHorizontal,
  ListChecks,
  Plus,
  Download,
  Upload,
} from "lucide-react";
import { readSheets, maxFile } from "@/shared/data/logic/sheet";
import { download } from "./ImportWizard3Step";
import { fold } from "./logic/import";
import { Toggle } from "./RuleFields";
import {
  blankHoliday,
  defaultWeek,
  holidayFrame,
  weekLabels,
  type LeaveOptions,
  type LeaveType,
  type Week,
  type Holiday,
} from "./leave-options";
import { holidayHeaders, readHolidays, copyHolidays } from "./logic/holiday-import";
import { stamp } from "./logic/schedule";
import type { Policy } from "./types";
import { useHr } from "./ui";

type Props = {
  o: LeaveOptions;
  policy: Policy;
  from: string;
  tab: number;
  select: (i: number) => void;
  patch?: (p: Partial<LeaveOptions>) => void;
  edit?: (p: Partial<Policy>) => void;
};
const names = {
  enabled: "Tự động cộng phép",
  trigger: "Điều kiện cộng",
  creditDay: "Ngày cộng hằng tháng",
  threshold: "Công hưởng lương cần đủ",
  split: "Cách chia",
  start: "Bắt đầu tính",
  months: "Số tháng sau ngày vào",
  cutoff: "Vào trước ngày",
  officialOnly: "Chỉ dùng phép khi đã chính thức",
  maternity: "Tính khi thai sản",
  unpaid: "Tính khi nghỉ không lương",
  lastMonth: "Tính tháng nghỉ việc",
  forecast: "Dự tính đến tháng trên đơn",
  advance: "Cho ứng phép",
  advanceDays: "Ứng tối đa (ngày)",
  seniority: "Cộng theo thâm niên",
  years: "Cứ mỗi (năm)",
  extra: "Cộng thêm (ngày/năm)",
  carry: "Chuyển phép sang năm sau",
  carryMax: "Chuyển tối đa (ngày)",
  carryDays: "Hạn từ 01/01 (ngày)",
  expire: "Hủy phép tháng chưa dùng",
  expireDays: "Hạn sau khi cộng (ngày)",
  expireComp: "Hủy phút nghỉ bù quá hạn",
  compDays: "Hạn sau ngày làm thêm (ngày)",
  showToday: "Cho nhân viên xem ai nghỉ hôm nay",
};
const choices: Record<string, Record<string, string>> = {
  trigger: { date: "Ngày cố định hằng tháng", paid: "Đủ công hưởng lương" },
  split: { equal: "Chia đều 12 tháng", first: "Mỗi tháng 1 ngày, dư vào tháng đầu" },
  start: { joined: "Ngày vào", official: "Ngày chính thức", after: "Sau N tháng kể từ ngày vào" },
};
const state = (v: boolean) => (v ? "Bật" : "Tắt");
const proof = { yes: "Cần", no: "Không", unset: "Chưa đặt" };
const val = (v: number | null, suffix = "") => (v === null ? "Chưa đặt" : v + suffix);
const desc = (o: LeaveOptions) => {
  const info: Record<string, string> = {};
  for (const k of Object.keys(names) as (keyof typeof names)[]) {
    const v = o[k];
    info[names[k]] = typeof v === "boolean" ? state(v) : (choices[k]?.[String(v)] ?? String(v ?? "Chưa đặt"));
  }
  for (const t of o.types)
    info[t.code] = [
      t.name,
      state(t.active),
      t.title || "Tất cả",
      val(t.pay, "%"),
      t.unlimited ? "Không giới hạn" : val(t.max, " ngày/lần") + " · " + val(t.yearMax, " ngày/năm"),
      "Tối thiểu " + val(t.min),
      "Trừ phép " + state(t.deduct),
      "Chứng từ " + proof[t.proof],
      "Báo trước " + val(t.notice),
    ].join(" · ");
  o.weeks.forEach(
    (w, i) =>
      (info["Lịch tuần " + (i + 1)] = [
        w.title || "Mọi chức danh",
        stamp(w.anchor),
        ...[...w.first, ...(w.alternate ? w.second : [])].map((x) => weekLabels[x]),
      ].join(" · ")),
  );
  o.holidays.forEach(
    (h, i) =>
      (info["Lễ " + (i + 1)] = [
        h.name,
        h.year,
        h.title || "Tất cả",
        stamp(h.from),
        stamp(h.to),
        h.substitute && "Bù " + stamp(h.substitute),
        h.note,
        h.confirmed ? "Đã xác nhận" : "Chờ xác nhận",
      ]
        .filter(Boolean)
        .join(" · ")),
  );
  return info;
};
export function leaveChanges(a?: LeaveOptions, b?: LeaveOptions) {
  if (!a || !b) return [];
  const x = desc(a),
    y = desc(b);
  return Object.keys({ ...x, ...y })
    .filter((k) => x[k] !== y[k])
    .map((k) => k + " · " + (x[k] ?? "Chưa có") + " → " + (y[k] ?? "Đã bỏ"));
}
function General({ o, policy, edit, patch, from }: Props) {
  function field(k: keyof typeof names) {
    const v = o[k],
      title = names[k];
    if (typeof v === "boolean")
      return <Toggle title={title} value={v} on={patch ? (b) => patch({ [k]: b }) : undefined} />;
    const required = !["threshold", "months"].includes(k) || o.enabled;
    const max =
      k === "creditDay" || k === "threshold"
        ? 31
        : k === "cutoff"
          ? 32
          : ["advanceDays", "extra", "carryMax", "carryDays"].includes(k)
            ? 366
            : 3650;
    const integer = !["threshold", "advanceDays", "extra", "carryMax"].includes(k);
    const invalid =
      v === null
        ? required
        : typeof v === "number" && (v <= 0 || v > max || (integer && !Number.isInteger(v)));
    return (
      <label>
        {title}
        {required ? " *" : ""}
        {typeof v === "string" ? (
          <select disabled={!patch} value={v} onChange={(e) => patch?.({ [k]: e.target.value })}>
            {Object.entries(choices[k]).map(([id, s]) => (
              <option key={id} value={id}>
                {s}
              </option>
            ))}
          </select>
        ) : (
          <input
            type="number"
            required={required}
            min={integer ? 1 : 0}
            max={max}
            step={integer ? 1 : "any"}
            aria-invalid={invalid}
            placeholder="Chưa đặt"
            value={v ?? ""}
            disabled={!patch}
            onChange={(e) => patch?.({ [k]: e.target.value ? +e.target.value : null })}
          />
        )}
        {invalid && (
          <small className="h-warn" role="alert">
            Nhập {integer ? "số nguyên " : ""}lớn hơn 0 và tối đa {max}.
          </small>
        )}
      </label>
    );
  }
  return (
    <>
      <section>
        <h4>Cộng phép năm</h4>
        {field("enabled")}
        <div className="hr-pair">
          <label>
            Phép mẫu (ngày/năm) *
            <input
              required
              type="number"
              step=".5"
              min={0}
              max={365}
              disabled={!edit}
              value={policy.annual}
              onChange={(e) => edit?.({ annual: +e.target.value })}
            />
          </label>
          <label>
            Nhắc vắng (ngày) *
            <input
              required
              type="number"
              min={1}
              max={31}
              disabled={!edit}
              value={policy.longAbsence}
              onChange={(e) => edit?.({ longAbsence: +e.target.value })}
            />
          </label>
        </div>
        <output>
          {o.enabled
            ? "Tính từ " + stamp(from) + " theo quy định của từng tháng."
            : "Đang tắt tích lũy. Hồ sơ mới lấy số phép mẫu."}{" "}
          Giữ nguyên số dư đầu kỳ đã nhập.
        </output>
        {field("trigger")}
        {field(o.trigger === "date" ? "creditDay" : "threshold")}
        {field("split")}
        <small>
          Nếu ngày cộng vượt cuối tháng, lấy ngày cuối tháng. Nếu ngày vào đủ điều kiện tháng đầu nhưng đã qua
          ngày cộng, tính từ ngày đủ điều kiện. Công hưởng lương lấy từ bảng công trong tháng.
        </small>
      </section>
      <section>
        <h4>Thời điểm và điều kiện</h4>
        {field("start")}
        {o.start === "after" && field("months")}
        {field("cutoff")}
        <small>Nhập 32 để tính cả tháng đầu dù vào ngày cuối tháng.</small>
        {field("officialOnly")}
        {field("maternity")}
        {field("unpaid")}
        {field("lastMonth")}
        {field("forecast")}
        <small>Khi tắt dự tính, đơn tương lai dùng số phép đến hôm nay. Ngày nghỉ vẫn phải còn hạn.</small>
      </section>
      <section>
        <h4>Ứng và chuyển phép</h4>
        {field("advance")}
        {o.advance && field("advanceDays")}
        {field("seniority")}
        {o.seniority && (
          <div className="hr-pair">
            {field("years")}
            {field("extra")}
          </div>
        )}
        {field("carry")}
        {o.carry && (
          <div className="hr-pair">
            {field("carryMax")}
            {field("carryDays")}
          </div>
        )}
      </section>
      <section>
        <h4>Hạn sử dụng và quyền xem</h4>
        {field("expire")}
        {o.expire && field("expireDays")}
        {field("expireComp")}
        {o.expireComp && field("compDays")}
        <small>
          Quỹ nghỉ bù dùng phút còn hạn ngắn nhất trước. Mỗi phút làm thêm đủ điều kiện đổi một phút nghỉ.
        </small>
        {field("showToday")}
        <small>Chỉ hiển thị tên và ngày của người có đơn đã duyệt trong phạm vi bật chia sẻ.</small>
      </section>
    </>
  );
}
function Target({ value, set }: { value: string; set?: (title: string) => void }) {
  const { db } = useHr();
  return (
    <label>
      Chức danh
      <select value={value} disabled={!set} onChange={(e) => set?.(e.target.value)}>
        <option value="">Tất cả trong phạm vi</option>
        {Array.from(new Set([value, ...db.employees.map((e) => e.title)]))
          .filter(Boolean)
          .map((x) => (
            <option key={x}>{x}</option>
          ))}
      </select>
    </label>
  );
}
function useLeaveList<T>(
  items: T[],
  file: string,
  headers: string[],
  cells: (x: T) => string[],
  status: (x: T) => string,
) {
  const [q, search] = useState(""),
    [filter, choose] = useState(""),
    [at, go] = useState(0),
    [size, limit] = useState(10);
  const [selected, select] = useState<number[]>([]),
    [error, fail] = useState("");
  const matches = items
    .map((x, i) => ({ x, i }))
    .filter(({ x }) => (!filter || status(x) === filter) && fold(cells(x).join(" ")).includes(fold(q)));
  const pages = Math.max(1, Math.ceil(matches.length / size)),
    page = Math.min(at, pages - 1);
  const rows = matches.slice(page * size, (page + 1) * size),
    checked = matches.filter(({ i }) => selected.includes(i));
  function reset(index = 0) {
    go(Math.floor(index / size));
    search("");
    choose("");
    select([]);
    fail("");
  }
  function tick(i: number, name: string) {
    return (
      <input
        type="checkbox"
        aria-label={"Chọn " + name}
        checked={selected.includes(i)}
        onClick={(e) => e.stopPropagation()}
        onChange={(e) => select(e.target.checked ? [...selected, i] : selected.filter((k) => k !== i))}
      />
    );
  }
  function exportRows() {
    try {
      const data = checked.length ? checked : matches;
      download(file, [headers, ...data.map(({ x }) => cells(x))]);
      fail("");
    } catch {
      fail("Không tạo được tệp Excel. Kiểm tra dữ liệu và thử lại.");
    }
  }
  const controls = items.length > 0 && (
    <>
      <div className="hr-fields">
        <label>
          Tìm kiếm
          <input
            type="search"
            placeholder="Tên, mã, chức danh…"
            value={q}
            onChange={(e) => {
              search(e.target.value);
              go(0);
              select([]);
            }}
          />
        </label>
        <label>
          Bộ lọc
          <select
            value={filter}
            onChange={(e) => {
              choose(e.target.value);
              go(0);
              select([]);
            }}
          >
            <option value="">Tất cả</option>
            {Array.from(new Set([...items.map(status), filter]))
              .filter(Boolean)
              .map((s) => (
                <option key={s}>{s}</option>
              ))}
          </select>
        </label>
        <label>
          Dòng mỗi trang
          <select
            value={size}
            onChange={(e) => {
              limit(+e.target.value);
              go(0);
            }}
          >
            {[5, 10, 20].map((n) => (
              <option key={n}>{n}</option>
            ))}
          </select>
        </label>
      </div>
      <div className="h-wrap">
        <button type="button" disabled={!matches.length} onClick={exportRows}>
          <Download size={16} />
          Xuất Excel ({checked.length || matches.length})
        </button>
        {selected.length > 0 && (
          <button type="button" onClick={() => select([])}>
            Bỏ chọn
          </button>
        )}
        {pages > 1 && (
          <>
            <button type="button" disabled={!page} onClick={() => go(page - 1)}>
              Trước
            </button>
            <small>
              Trang {page + 1}/{pages}
            </small>
            <button type="button" disabled={page + 1 === pages} onClick={() => go(page + 1)}>
              Sau
            </button>
          </>
        )}
      </div>
      {error && (
        <small className="h-warn" role="alert">
          {error}
        </small>
      )}
      {!rows.length && (
        <p>
          Không có dòng phù hợp.{" "}
          <button type="button" onClick={() => reset()}>
            Xóa bộ lọc
          </button>
        </p>
      )}
    </>
  );
  return { rows, controls, tick, reset };
}
const typeCols = [
  "Tên và mã",
  "Tối đa/lần",
  "Tối đa/năm",
  "Tối thiểu",
  "Hưởng",
  "Đối tượng",
  "Trừ phép",
  "Chứng từ",
  "Báo trước",
  "Trạng thái",
];
const typeStatus = (x: LeaveType) => (x.active ? "Đang dùng" : "Đã ngừng");
const typeCells = (x: LeaveType) => [
  x.name + " · " + x.code,
  x.unlimited ? "Không giới hạn" : val(x.max),
  x.unlimited ? "Không giới hạn" : val(x.yearMax),
  val(x.min),
  val(x.pay, "%"),
  x.title || "Tất cả",
  x.deduct ? "Có" : "Không",
  proof[x.proof],
  val(x.notice, " ngày"),
  typeStatus(x),
];
function Types({ o, patch }: Props) {
  const view = useLeaveList(o.types, "Loai-nghi", typeCols, typeCells, typeStatus);
  const [code, pick] = useState<LeaveType["code"]>("NGHI_PHEP");
  const t = o.types.find((x) => x.code === code)!;
  const update = (v: Partial<LeaveType>) =>
    patch?.({ types: o.types.map((x) => (x === t ? { ...t, ...v } : x)) });
  const fixed = ["KET_HON", "CON_KET_HON"].includes(t.code);
  const number = (k: "max" | "yearMax" | "min" | "pay" | "notice", label: string, locked = false) => (
    <label>
      {label}
      <input
        type="number"
        step="any"
        disabled={!patch || locked}
        min={k === "pay" || k === "notice" ? 0 : 0.001}
        max={k === "pay" ? 100 : k === "notice" ? 90 : 366}
        value={t[k] ?? ""}
        placeholder="Chưa đặt"
        onChange={(e) => update({ [k]: e.target.value ? +e.target.value : null })}
      />
      {t[k] !== null &&
        (t[k] < 0 ||
          t[k] > (k === "pay" ? 100 : k === "notice" ? 90 : 366) ||
          (k === "notice" && !Number.isInteger(t[k])) ||
          (!["pay", "notice"].includes(k) && !t[k])) && (
          <small className="h-warn" role="alert">
            Giá trị ngoài giới hạn.
          </small>
        )}
    </label>
  );
  return (
    <section className="hr-span">
      <h4>Danh mục nghỉ · {o.types.length} loại</h4>
      <small>
        Chọn dòng để xem chi tiết. Chưa đặt tỷ lệ, hạn mức cần thiết hoặc chứng từ thì đơn vẫn qua quản lý và
        chờ Nhân sự trước khi tính công.
      </small>
      {view.controls}
      <div className="hl-scroll" tabIndex={0}>
        <table>
          <thead>
            <tr>
              {typeCols.map((h) => (
                <th key={h}>{h}</th>
              ))}
            </tr>
          </thead>
          <tbody>
            {view.rows.map(({ x, i }) => (
              <tr key={x.code} aria-selected={x === t} onClick={() => pick(x.code)}>
                <td>
                  {view.tick(i, x.name)}
                  <button type="button" className="h-link" onClick={() => pick(x.code)}>
                    {x.name}
                  </button>
                  <small>{x.code}</small>
                </td>
                {typeCells(x)
                  .slice(1)
                  .map((s, j) => (
                    <td key={j}>{s}</td>
                  ))}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <div className="hr-part">
        <h4>
          {t.code} · {t.name}
        </h4>
        <div className="hr-fields">
          <label>
            Tên loại nghỉ *
            <input
              required
              disabled={!patch}
              maxLength={150}
              value={t.name}
              onChange={(e) => update({ name: e.target.value })}
            />
            {!t.name.trim() && <small role="alert">Nhập tên loại nghỉ.</small>}
          </label>
          <Target value={t.title} set={patch ? (title) => update({ title }) : undefined} />
        </div>
        <div className="hr-fields">
          {number("max", "Tối đa/lần", fixed || t.unlimited)}
          {number("yearMax", "Tối đa/năm", t.unlimited)}
          {number("min", "Tối thiểu (ngày)")}
          {number("pay", "Hưởng lương (%)", fixed)}
          {number("notice", "Báo trước (ngày làm việc)")}
        </div>
        <label>
          Chứng từ
          <select
            disabled={!patch}
            value={t.proof}
            onChange={(e) => update({ proof: e.target.value as LeaveType["proof"] })}
          >
            {Object.entries(proof).map(([v, n]) => (
              <option value={v} key={v}>
                {n}
              </option>
            ))}
          </select>
        </label>
        <div className="h-wrap">
          <Toggle
            title="Đang sử dụng"
            value={t.active}
            on={patch ? (active) => update({ active }) : undefined}
          />
          <Toggle
            title="Trừ quỹ phép năm"
            value={t.deduct}
            on={
              patch && !fixed && !["BU", "NGHI_PHEP"].includes(t.code)
                ? (deduct) => update({ deduct })
                : undefined
            }
          />
          {!fixed && (
            <Toggle
              title="Không giới hạn số ngày"
              value={t.unlimited}
              on={patch ? (unlimited) => update({ unlimited, max: null, yearMax: null }) : undefined}
            />
          )}
        </div>
      </div>
    </section>
  );
}
function Weeks({ o, patch, from }: Props) {
  const labels = ["CN", "T2", "T3", "T4", "T5", "T6", "T7"];
  const status = (w: Week) => (w.alternate ? "Cách tuần" : "Hằng tuần");
  const view = useLeaveList(
    o.weeks,
    "Nghi-tuan",
    ["Chức danh", "Chu kỳ", "Mốc tuần A", "Tuần A", "Tuần B"],
    (w) => [
      w.title || "Tất cả",
      status(w),
      w.anchor,
      ...[w.first, w.alternate ? w.second : []].map((days) =>
        days.map((x, i) => labels[i] + " " + weekLabels[x]).join(", "),
      ),
    ],
    status,
  );
  return (
    <section className="hr-span">
      <h4>Nghỉ theo tuần</h4>
      <p>
        Thông thường nghỉ chiều thứ Bảy và cả Chủ nhật. Lịch riêng của chức danh được ưu tiên trong đơn vị đã
        chọn.
      </p>
      {!o.weeks.length && <small>Đang dùng lịch mặc định theo ca.</small>}
      {view.controls}
      {view.rows.map(({ x: w, i }) => {
        const update = (v: Partial<Week>) =>
          patch?.({ weeks: o.weeks.map((x) => (x === w ? { ...w, ...v } : x)) });
        return (
          <div key={i} className="hr-part">
            <label className="h-check">
              {view.tick(i, w.title || "tất cả chức danh")}Chọn lịch {i + 1}
            </label>
            <Target value={w.title} set={patch ? (title) => update({ title }) : undefined} />
            {o.weeks.some((x) => x !== w && x.title === w.title) && (
              <small className="h-warn" role="alert">
                Trùng lịch. Chọn chức danh khác.
              </small>
            )}
            <Toggle
              title="Nghỉ cách tuần"
              value={w.alternate}
              on={patch ? (alternate) => update({ alternate }) : undefined}
            />
            {w.alternate && (
              <label>
                Ngày thuộc tuần A *
                <input
                  required
                  type="date"
                  disabled={!patch}
                  value={w.anchor}
                  onChange={(e) => update({ anchor: e.target.value })}
                />
              </label>
            )}
            {(["first", "second"] as const).slice(0, w.alternate ? 2 : 1).map((key) => (
              <div key={key}>
                {w.alternate && <h4>Tuần {key === "first" ? "A" : "B"}</h4>}
                <div className="hr-fields">
                  {[1, 2, 3, 4, 5, 6, 0].map((d) => (
                    <label key={d}>
                      {labels[d]}
                      <select
                        disabled={!patch}
                        value={w[key][d]}
                        onChange={(e) =>
                          update({ [key]: w[key].map((v, j) => (d === j ? e.target.value : v)) })
                        }
                      >
                        {Object.entries(weekLabels).map(([k, v]) => (
                          <option key={k} value={k}>
                            {v}
                          </option>
                        ))}
                      </select>
                    </label>
                  ))}
                </div>
              </div>
            ))}
            {patch && (
              <button
                type="button"
                onClick={() => {
                  if (window.confirm("Bỏ 1 lịch nghỉ tuần riêng khỏi bản đang sửa?")) {
                    view.reset();
                    patch({ weeks: o.weeks.filter((x) => x !== w) });
                  }
                }}
              >
                Bỏ lịch riêng
              </button>
            )}
          </div>
        );
      })}
      {patch && (
        <button
          type="button"
          onClick={() => {
            view.reset(o.weeks.length);
            patch({ weeks: [...o.weeks, defaultWeek(from)] });
          }}
        >
          <Plus size={16} />
          Thêm lịch riêng
        </button>
      )}
    </section>
  );
}
function Holidays({ o, from, patch }: Props) {
  const [year, choose] = useState(+from.slice(0, 4)),
    [message, notify] = useState("");
  const { db } = useHr();
  const list = o.holidays.filter((h) => h.year === year);
  const status = (h: Holiday) => (h.confirmed ? "Đã xác nhận" : "Chờ Nhân sự xác nhận");
  const view = useLeaveList(
    list,
    "Nghi-le-" + year,
    [...holidayHeaders, "Trạng thái"],
    (h) => [h.name, h.from, h.to, h.substitute, h.title, h.note, status(h)],
    status,
  );
  const replace = (h: Holiday, v: Partial<Holiday>) =>
    patch?.({ holidays: o.holidays.map((x) => (x === h ? { ...h, confirmed: false, ...v } : x)) });
  function add(rows: Holiday[]) {
    if (!rows.length) return notify("Không có dòng mới để thêm.");
    view.reset(list.length);
    patch?.({ holidays: [...o.holidays, ...rows] });
    notify(
      "Đã thêm " + rows.length + " dòng vào bản đang sửa. Kiểm tra và xác nhận từng ngày trước khi lưu.",
    );
  }
  async function upload(file: File) {
    try {
      if (file.size > maxFile) throw Error("Tệp vượt 10 MB.");
      const sheets = await readSheets(file.name, await file.arrayBuffer());
      if (sheets.length !== 1) throw Error("Dùng một trang tính theo mẫu ngày lễ.");
      add(
        readHolidays(
          sheets[0].rows,
          year,
          o.holidays,
          db.employees.map((p) => p.title),
        ),
      );
    } catch (e) {
      notify((e as Error).message);
    }
  }
  const pending = list.filter((h) => !h.confirmed).length;
  return (
    <section className="hr-span">
      <h4>Lịch nghỉ lễ và nghỉ bù</h4>
      <label>
        Năm
        <select
          value={year}
          onChange={(e) => {
            choose(+e.target.value);
            view.reset();
            notify("");
          }}
        >
          {Array.from(
            new Set([
              ...o.holidays.map((h) => h.year),
              ...Array.from({ length: 9 }, (_, i) => +from.slice(0, 4) + i - 3),
            ]),
          )
            .sort()
            .map((y) => (
              <option key={y}>{y}</option>
            ))}
        </select>
      </label>
      <output>
        {list.length - pending}/{list.length} đã xác nhận · Chỉ áp dụng từ {stamp(from)}. Ngày bù chỉ tính nếu
        lễ trùng nghỉ tuần.
      </output>
      {patch && (
        <>
          <div className="h-wrap">
            <button type="button" onClick={() => add([blankHoliday(year)])}>
              <Plus size={16} />
              Thêm ngày lễ
            </button>
            <button
              type="button"
              onClick={() => add(holidayFrame(year).filter((h) => !list.some((x) => x.name === h.name)))}
            >
              Tạo khung ngày lễ
            </button>
            <button type="button" onClick={() => add(copyHolidays(o.holidays, year))}>
              Sao chép từ năm trước
            </button>
            <button
              type="button"
              onClick={() =>
                download("Mau-ngay-le-" + year, [
                  holidayHeaders,
                  ["Lễ mẫu", year + "-01-01", year + "-01-01", "", "", "Thay bằng dữ liệu mẫu cần kiểm tra"],
                ])
              }
            >
              <Download size={16} />
              Tải mẫu Excel
            </button>
          </div>
          <label>
            <span>
              <Upload size={16} /> Nhập Excel · Chỉ dùng dữ liệu mẫu
            </span>
            <input
              type="file"
              accept=".xlsx,.csv,.tsv"
              onChange={(e) => {
                const f = e.target.files?.[0];
                e.target.value = "";
                if (f) void upload(f);
              }}
            />
          </label>
        </>
      )}
      {message && (
        <div className="h-note" role="status">
          {message}
        </div>
      )}
      {!list.length && <p>Chưa có lịch nghỉ lễ năm {year}.</p>}
      {view.controls}
      {view.rows.map(({ x: h, i }) => (
        <details
          className="hr-part hl-detail"
          key={year + "-" + i}
          ref={(el) => {
            if (el && !h.name) el.open = true;
          }}
        >
          <summary>
            {view.tick(i, h.name || "ngày lễ mới")} <b>{h.name || "Ngày lễ mới"}</b> ·{" "}
            {h.from ? stamp(h.from) + (h.to !== h.from ? " – " + stamp(h.to) : "") : "Chưa đặt"}{" "}
            <span className={h.confirmed ? "h-note" : "h-warn"}>
              {h.confirmed ? "Đã xác nhận" : "Chờ Nhân sự xác nhận"}
            </span>
          </summary>
          <div className="h-stack">
            <label>
              Tên ngày lễ *
              <input
                required
                maxLength={150}
                disabled={!patch}
                value={h.name}
                onChange={(e) => replace(h, { name: e.target.value })}
              />
              {!h.name.trim() && <small role="alert">Nhập tên ngày lễ.</small>}
            </label>
            <div className="hr-fields">
              {(["from", "to", "substitute"] as const).map((k, j) => (
                <label key={k}>
                  {["Từ ngày", "Đến ngày", "Ngày nghỉ bù"][j]}
                  {k !== "substitute" && (h.from || h.to || h.substitute) ? " *" : ""}
                  <input
                    type="date"
                    value={h[k]}
                    disabled={!patch}
                    onChange={(e) =>
                      replace(h, {
                        [k]: e.target.value,
                        ...(k === "from" && (!h.to || h.to === h.from) ? { to: e.target.value } : {}),
                      })
                    }
                  />
                </label>
              ))}
            </div>
            {(!!h.from !== !!h.to ||
              h.from > h.to ||
              (h.from && !h.from.startsWith(year + "-")) ||
              (h.to && !h.to.startsWith(year + "-")) ||
              (h.substitute && (!h.to || h.substitute <= h.to))) && (
              <small className="h-warn" role="alert">
                Điền đủ ngày trong năm đã chọn. Ngày bù phải sau ngày kết thúc.
              </small>
            )}
            <Target value={h.title} set={patch ? (title) => replace(h, { title }) : undefined} />
            <label>
              Ghi chú
              <input
                value={h.note}
                disabled={!patch}
                onChange={(e) => replace(h, { note: e.target.value })}
              />
            </label>
            {h.from && h.from < from && <small>Ngày trước hiệu lực giữ nguyên lịch cũ.</small>}
            <div className="h-wrap">
              <Toggle
                title="Nhân sự xác nhận ngày lễ và ngày bù"
                value={h.confirmed}
                on={patch && h.from && h.to && h.name ? (confirmed) => replace(h, { confirmed }) : undefined}
              />
              {patch && (
                <button
                  type="button"
                  onClick={() => {
                    if (window.confirm("Xóa 1 dòng nghỉ lễ “" + h.name + "” khỏi bản đang sửa?")) {
                      view.reset();
                      patch({ holidays: o.holidays.filter((x) => x !== h) });
                    }
                  }}
                >
                  Xóa ngày lễ
                </button>
              )}
            </div>
          </div>
        </details>
      ))}
    </section>
  );
}
export function LeaveTabs(props: Props) {
  const { tab, select } = props;
  const Content = [General, Types, Weeks, Holidays][tab] ?? General;
  return (
    <>
      <div className="hr-tabs hl-tabs" role="group" aria-label="Quy định nghỉ">
        {["Chung", "Loại nghỉ", "Nghỉ tuần", "Nghỉ lễ"].map((s, i) => {
          const Icon = [SlidersHorizontal, ListChecks, CalendarRange, CalendarDays][i];
          return (
            <button key={s} type="button" aria-pressed={i === tab} onClick={() => select(i)}>
              <Icon size={16} />
              {s}
            </button>
          );
        })}
      </div>
      <div className="hr-rules">
        <Content {...props} />
      </div>
    </>
  );
}
