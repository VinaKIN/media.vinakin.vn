import { useState } from "react";
import { SlidersHorizontal, CalendarRange, Columns3, ScanLine, Smartphone, Ellipsis } from "lucide-react";
import { useHr, num } from "./ui";
import { organs } from "./types";
import { Toggle, control, type TabProps } from "./RuleFields";
import { ancestors } from "./logic/rules";
import { projected, recordRule } from "./logic/regulations";
import { stamp } from "./logic/calendar";
import { LayoutEditor, MachineEditor, AppMethods, OtherSettings } from "./AttendanceTools";

export const tabs = [
  "Chung",
  "Số công chuẩn",
  "Tùy chỉnh bảng công",
  "Máy chấm công",
  "Chấm trên ứng dụng",
  "Khác",
];
const icons = [SlidersHorizontal, CalendarRange, Columns3, ScanLine, Smartphone, Ellipsis];
function General(props: TabProps) {
  const { policy: p, options: o, edit } = props,
    field = control(props);
  return (
    <>
      <section>
        <h4>Quyền của nhân viên</h4>
        {field("register")}
        {field("detail")}
        {field("roster")}
        <Toggle
          title="Cho chấm ngoài khung giờ ca"
          value={p.outside}
          on={edit ? (v) => edit({ outside: v }) : undefined}
        />
        <Toggle
          title="Cho đăng ký làm từ xa"
          value={p.remote}
          on={edit ? (v) => edit({ remote: v }) : undefined}
        />
        {p.remote && field("remoteMode")}
      </section>
      <section>
        <h4>Ghi nhận công</h4>
        {field("trip")}
        {field("partialShift")}
        <output>
          Ca 8 giờ, làm 6 giờ → <b>{o.partialShift === "minutes" ? "0,75" : "0,5"} công</b>
        </output>
        {field("workedHoliday")}
        {field("paidHoliday")}
      </section>
      <section>
        <h4>Phân ca</h4>
        {field("minRest")}
        {o.minRest && (
          <div className="hr-pair">
            {field("restHours", 24, 1)}
            {field("restMode")}
          </div>
        )}
        {field("flex")}
        {o.flex && field("flexMinutes", 720, 1)}
        {field("notifyShift")}
      </section>
      <section>
        <h4>Cập nhật và nhắc giờ</h4>
        {field("refresh")}
        {o.refresh && field("refreshAt")}
        <small>
          Bản thử tính khi mở trang. Giờ chạy chỉ dùng để nhắc cập nhật, chưa có máy chủ chạy nền.
        </small>
        {field("remind")}
        {o.remind && (
          <>
            <div className="hr-pair">
              {field("before")}
              {field("after")}
            </div>
            {field("channel")}
          </>
        )}
      </section>
    </>
  );
}
const levels = {
  unit: "Đơn vị",
  labor: "Tính chất lao động",
  workplace: "Địa điểm",
  title: "Chức danh",
  employee: "Nhân viên",
};
function Standards(props: TabProps) {
  const { db } = useHr(),
    { policy: p, options: o, edit, patch, from, unit } = props,
    field = control(props);
  const [start, change] = useState(1),
    [who, choose] = useState(""),
    [year, setYear] = useState(+from.slice(0, 4));
  const team = db.employees.filter((e) => ancestors(db, e.unit ?? e.org).includes(unit)),
    person = team.find((e) => e.id === who) ?? team[0];
  const preview = {
    ...db,
    regulations: {
      version: 1 as const,
      initial: db.regulations?.initial ?? db.policy,
      history: [...(db.regulations?.history ?? [])],
    },
  };
  let message = "";
  if (patch)
    try {
      recordRule(preview, { policy: p, options: o, unit, from, section: "attendance" }, "preview", from);
    } catch {
      message = "Kiểm tra các trường trước khi xem số mới.";
    }
  const targets = o.targets;
  const optionsFor = (by: keyof typeof levels) => {
    if (by === "unit") return (db.units ?? []).map((u) => [u.id, u.name]);
    if (by === "employee") return team.map((e) => [e.id, e.name]);
    if (by === "workplace")
      return [...Object.entries(organs), ...(db.sites ?? []).map((s) => [s.id, s.name])];
    return [...new Set(team.map((e) => e[by]).filter(Boolean))].map((x) => [x!, x!]);
  };
  return (
    <>
      <section>
        <h4>Chuẩn trong tháng</h4>
        {field("standard")}
        {o.standard === "manual" ? (
          <label>
            Công chuẩn *
            <input
              type="number"
              min={1}
              max={31}
              required
              step="0.5"
              disabled={!edit}
              value={p.standard}
              onChange={(e) => edit?.({ standard: +e.target.value })}
            />
          </label>
        ) : (
          <>
            {field("excludeHolidays")}
            <small>Theo ca làm việc, trừ ngày nghỉ tuần. Ca sáng thứ Bảy tính 0,5 công.</small>
          </>
        )}
        {field("partialMonth")}
        {field("warnStandard")}
      </section>
      <section>
        <h4>Mức công chuẩn riêng</h4>
        <small>Ưu tiên nhân viên, chức danh, địa điểm, tính chất lao động rồi đơn vị.</small>
        {targets.map((row, i) => {
          const update = (next: Partial<typeof row>) =>
            patch?.({ targets: targets.map((t, j) => (i === j ? { ...t, ...next } : t)) });
          const values = optionsFor(row.by);
          return (
            <div className="hr-fields" key={i}>
              <label>
                Phạm vi
                <select
                  disabled={!patch}
                  value={row.by}
                  onChange={(e) => {
                    const by = e.target.value as typeof row.by;
                    update({ by, key: "" });
                  }}
                >
                  {Object.entries(levels).map(([k, v]) => (
                    <option key={k} value={k}>
                      {v}
                    </option>
                  ))}
                </select>
              </label>
              <label>
                Áp dụng *
                {row.by === "labor" ? (
                  <input
                    disabled={!patch}
                    required
                    list="hr-labors"
                    value={row.key}
                    onChange={(e) => update({ key: e.target.value })}
                  />
                ) : (
                  <select
                    required
                    disabled={!patch}
                    value={row.key}
                    onChange={(e) => update({ key: e.target.value })}
                  >
                    <option value="">Chọn</option>
                    {values.map(([k, v]) => (
                      <option key={k} value={k}>
                        {v}
                      </option>
                    ))}
                  </select>
                )}
              </label>
              <label>
                Số công *
                <input
                  required
                  type="number"
                  min={0.5}
                  max={31}
                  step="0.5"
                  disabled={!patch}
                  value={row.days}
                  onChange={(e) => update({ days: +e.target.value })}
                />
              </label>
              {patch && (
                <button type="button" onClick={() => patch({ targets: targets.filter((_, j) => j !== i) })}>
                  Bỏ mức
                </button>
              )}
            </div>
          );
        })}
        <datalist id="hr-labors">
          {optionsFor("labor").map(([id]) => (
            <option key={id}>{id}</option>
          ))}
        </datalist>
        {patch ? (
          <button
            type="button"
            onClick={() => patch({ targets: [...targets, { by: "unit", key: unit, days: p.standard }] })}
          >
            + Thêm mức riêng
          </button>
        ) : (
          !targets.length && <small>Chưa có mức riêng.</small>
        )}
      </section>
      <section className="hr-span">
        <h4>Xem trước 12 tháng</h4>
        <div className="hr-fields">
          <label>
            Nhân viên
            <select value={person?.id ?? ""} onChange={(e) => choose(e.target.value)}>
              {team.map((e) => (
                <option key={e.id} value={e.id}>
                  {e.name}
                </option>
              ))}
            </select>
          </label>
          <label>
            Năm
            <select value={year} onChange={(e) => setYear(+e.target.value)}>
              {[-2, -1, 0, 1, 2].map((n) => (
                <option key={n}>{+from.slice(0, 4) + n}</option>
              ))}
            </select>
          </label>
          <label>
            Kỳ xem thử
            <select value={start} onChange={(e) => change(+e.target.value)}>
              {Array.from({ length: 28 }, (_, i) => (
                <option key={i} value={i + 1}>
                  {i === 0 ? "Từ ngày 1 đến cuối tháng" : i + 1 + " tháng trước – " + i + " tháng này"}
                </option>
              ))}
            </select>
          </label>
        </div>
        {start > 1 && <small>Kỳ lệch chỉ xem thử. Bảng công, xác nhận và khóa vẫn theo tháng.</small>}
        {message ? (
          <p className="h-warn">{message}</p>
        ) : person ? (
          <div className="hr-year">
            {projected(preview, person, year, start).map((r, i) => (
              <div key={r.from}>
                <small>
                  Tháng {i + 1}
                  {r.locked ? " · Đã khóa" : ""}
                </small>
                <b>{num(r.standard)} công</b>
                <small>
                  {stamp(r.from).slice(0, 5)} – {stamp(r.to).slice(0, 5)}
                </small>
              </div>
            ))}
          </div>
        ) : (
          <p>Chưa có nhân viên.</p>
        )}
      </section>
    </>
  );
}
export function AttendanceTabs({
  tab,
  select,
  ...props
}: TabProps & { tab: number; select: (n: number) => void }) {
  const Content =
    [General, Standards, LayoutEditor, MachineEditor, AppMethods, OtherSettings][tab] ?? General;
  return (
    <>
      <div className="hr-tabs" role="group" aria-label="Quy định chấm công">
        {tabs.map((t, i) => {
          const Icon = icons[i];
          return (
            <button type="button" key={t} aria-pressed={i === tab} onClick={() => select(i)}>
              <Icon size={16} />
              {t}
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
