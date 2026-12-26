import { Clock3, CalendarRange, Plus, Trash2 } from "lucide-react";
import { Toggle } from "./RuleFields";
import {
  areas,
  basisLabels,
  benefitLabels,
  limitLabels,
  validateOvertime,
  needsNightRates,
  rateFloors,
  type Band,
  type Overtime,
  type Area,
} from "./overtime-options";
import type { Policy } from "./types";
import { durationText } from "./logic/overtime";

const rateNames = ["Ngày thường", "Ngày nghỉ", "Ngày lễ"];
const keys = Object.keys(areas) as Area[];
const limits = Object.keys(limitLabels) as (keyof Overtime["limits"])[];
const rounding = { off: "Không làm tròn", floor: "Làm tròn xuống", nearest: "Làm tròn gần nhất" };
const duration = (n: number | null) => (n === null ? "Không giới hạn" : durationText(n));
const yes = (v: boolean) => (v ? "Bật" : "Tắt");
function describe(o: Overtime) {
  const info: Record<string, string> = {};
  for (const k of keys) info[areas[k]] = basisLabels[o.basis[k]];
  for (const k of limits) info["Hạn mức " + limitLabels[k]] = duration(o.limits[k]);
  info["Tối thiểu"] = duration(o.minimum);
  info["Khi vượt"] = o.excess === "warn" ? "Chỉ nhắc" : "Chặn gửi đơn";
  info["Giờ ngày nghỉ"] = o.restWindow ? o.restWindow.from + "–" + o.restWindow.to : "Cả ngày";
  info["Trừ nghỉ giữa giờ"] = yes(o.deductBreak);
  info["Tách tại 0 giờ"] = yes(o.split);
  info["Làm tròn"] = rounding[o.rounding] + " · " + o.step + " phút";
  info["Ăn ca ngày nghỉ"] = yes(o.restMeal);
  info["Nhân viên chọn hình thức"] = yes(o.choose);
  o.bands.forEach((b, i) => {
    info["Khung " + (i + 1)] =
      b.from +
      "–" +
      b.to +
      " · " +
      b.rates.map((r) => (r === null ? "Chưa đặt" : r + "%")).join(" / ") +
      " · " +
      benefitLabels[b.benefit];
  });
  return info;
}
export function overtimeChanges(a?: Overtime, b?: Overtime) {
  if (!a || !b) return [];
  const before = describe(a),
    after = describe(b);
  return Object.keys({ ...before, ...after })
    .filter((k) => before[k] !== after[k])
    .map((k) => k + " · " + (before[k] ?? "Chưa có") + " → " + (after[k] ?? "Bỏ khung"));
}
type Props = {
  overtime: Overtime;
  policy: Policy;
  tab: number;
  select: (i: number) => void;
  patch?: (next: Partial<Overtime>) => void;
  edit?: (p: Partial<Policy>) => void;
};
function General({ overtime: o, patch }: Props) {
  return (
    <>
      <section>
        <h4>Căn cứ tính làm thêm</h4>
        {keys.map((k) => (
          <label key={k}>
            {areas[k]}
            <select
              disabled={!patch}
              value={o.basis[k]}
              onChange={(e) => patch?.({ basis: { ...o.basis, [k]: e.target.value } })}
            >
              {Object.entries(basisLabels).map(([v, n]) => (
                <option value={v} key={v}>
                  {n}
                </option>
              ))}
            </select>
          </label>
        ))}
        <label>
          Tối thiểu mỗi đợt (phút) *
          <input
            type="number"
            required
            min={0}
            max={1440}
            disabled={!patch}
            value={o.minimum}
            onChange={(e) => patch?.({ minimum: +e.target.value })}
          />
        </label>
        <small>
          Ca có mức tối thiểu riêng sẽ dùng mức cao hơn. Chỉ đơn đã duyệt và mốc hợp lệ mới đủ điều kiện nghỉ
          bù.
        </small>
      </section>
      <section>
        <h4>Hạn mức đăng ký</h4>
        <small>Nhập số giờ. Để trống nếu không giới hạn. Tuần bắt đầu từ thứ Hai.</small>
        {limits.map((k) => (
          <label key={k} className="ho-limit">
            <span>Giờ / {limitLabels[k]}</span>
            <input
              type="number"
              min="0"
              step="any"
              disabled={!patch}
              value={o.limits[k] === null ? "" : +(o.limits[k] / 60).toFixed(4)}
              placeholder="Không giới hạn"
              onChange={(e) =>
                patch?.({
                  limits: {
                    ...o.limits,
                    [k]: e.target.value === "" ? null : Math.round(+e.target.value * 60),
                  },
                })
              }
            />
          </label>
        ))}
        <label>
          Khi vượt hạn mức
          <select
            disabled={!patch}
            value={o.excess}
            onChange={(e) => patch?.({ excess: e.target.value as Overtime["excess"] })}
          >
            <option value="warn">Chỉ nhắc, vẫn cho gửi</option>
            <option value="block">Không cho gửi đơn</option>
          </select>
        </label>
        <small>Kiểm tra khi gửi. Đơn chờ duyệt được giữ giờ, không tính trùng phút đã ghi nhận.</small>
      </section>
      <section>
        <h4>Làm thêm ngày nghỉ và lễ</h4>
        <label>
          Khoảng được tính
          <select
            disabled={!patch}
            value={o.restWindow ? "range" : "all"}
            onChange={(e) =>
              patch?.({ restWindow: e.target.value === "all" ? null : { from: "08:00", to: "17:30" } })
            }
          >
            <option value="all">Cả ngày</option>
            <option value="range">Trong khung giờ</option>
          </select>
        </label>
        {o.restWindow && (
          <div className="hr-pair">
            {(["from", "to"] as const).map((k) => (
              <label key={k}>
                {k === "from" ? "Từ" : "Đến"} giờ *
                <input
                  type="time"
                  required
                  disabled={!patch}
                  value={o.restWindow![k]}
                  onChange={(e) => patch?.({ restWindow: { ...o.restWindow!, [k]: e.target.value } })}
                />
              </label>
            ))}
          </div>
        )}
        <Toggle
          title="Trừ giờ nghỉ giữa ca theo lịch"
          value={o.deductBreak}
          on={patch ? (v) => patch({ deductBreak: v }) : undefined}
        />
        <Toggle
          title="Tính suất ăn ca làm thêm ngày nghỉ"
          value={o.restMeal}
          on={patch ? (v) => patch({ restMeal: v }) : undefined}
        />
      </section>
      <section>
        <h4>Qua đêm và làm tròn</h4>
        <label>
          Hệ số qua đêm
          <select
            disabled={!patch}
            value={o.split ? "split" : "start"}
            onChange={(e) => patch?.({ split: e.target.value === "split" })}
          >
            <option value="split">Tách từng ngày tại 00:00</option>
            <option value="start">Theo ngày bắt đầu</option>
          </select>
        </label>
        <label>
          Làm tròn
          <select
            disabled={!patch}
            value={o.rounding}
            onChange={(e) => patch?.({ rounding: e.target.value as Overtime["rounding"] })}
          >
            {Object.entries(rounding).map(([k, v]) => (
              <option value={k} key={k}>
                {v}
              </option>
            ))}
          </select>
        </label>
        {o.rounding !== "off" && (
          <label>
            Bước làm tròn
            <select
              value={o.step}
              disabled={!patch}
              onChange={(e) => patch?.({ step: +e.target.value as 15 | 30 })}
            >
              <option value={15}>15 phút</option>
              <option value={30}>30 phút</option>
            </select>
          </label>
        )}
        <small>Áp dụng thời gian tối thiểu trước, sau đó làm tròn một lần cho mỗi đợt liên tục.</small>
      </section>
    </>
  );
}
function Bands({ overtime: o, patch, policy, edit }: Props) {
  const update = (i: number, v: Partial<Band>) =>
    patch?.({ bands: o.bands.map((b, j) => (j === i ? { ...b, ...v } : b)) });
  const missing = needsNightRates(o);
  return (
    <section className="hr-span">
      <h4>Khung giờ và hệ số (%)</h4>
      <small>
        Cho phép qua nửa đêm. Hai khung có thể nối tiếp nhau, không được trùng giờ. Dùng để đối chiếu, chưa
        tính tiền lương.
      </small>
      {missing && (
        <p className="h-warn" role="status">
          Cần xác nhận hệ số ban đêm
        </p>
      )}
      {o.bands.map((band, i) => (
        <div key={i} className="hr-part h-stack">
          <div className="h-row">
            <b>
              Khung {i + 1}
              {band.to < band.from ? " · Qua đêm" : ""}
            </b>
            {patch && (
              <button
                type="button"
                disabled={o.bands.length === 1}
                aria-label={"Bỏ khung " + (i + 1)}
                onClick={() => {
                  if (window.confirm("Bỏ khung " + band.from + "–" + band.to + " khỏi bản đang sửa?"))
                    patch({ bands: o.bands.filter((_, j) => j !== i) });
                }}
              >
                <Trash2 size={15} /> Bỏ
              </button>
            )}
          </div>
          <div className="ho-hours">
            {(["from", "to"] as const).map((k) => (
              <label key={k}>
                {k === "from" ? "Từ" : "Đến"} *
                <input
                  type="time"
                  required
                  disabled={!patch}
                  value={band[k]}
                  onChange={(e) => update(i, { [k]: e.target.value })}
                />
              </label>
            ))}
            <label>
              Hình thức
              <select
                disabled={!patch}
                value={band.benefit}
                onChange={(e) => update(i, { benefit: e.target.value as Band["benefit"] })}
              >
                {Object.entries(benefitLabels).map(([k, t]) => (
                  <option key={k} value={k}>
                    {t}
                  </option>
                ))}
              </select>
            </label>
          </div>
          <div className="ho-rates">
            {band.rates.map((n, j) => (
              <label key={j}>
                {rateNames[j]}
                <input
                  aria-label={"Khung " + (i + 1) + " · " + rateNames[j] + " (%)"}
                  type="number"
                  min={rateFloors[j]}
                  step="0.01"
                  placeholder="Chưa đặt"
                  disabled={!patch}
                  value={n ?? ""}
                  onChange={(e) => {
                    const rates: Band["rates"] = [...band.rates];
                    rates[j] = e.target.value === "" ? null : +e.target.value;
                    update(i, { rates });
                  }}
                />
              </label>
            ))}
          </div>
        </div>
      ))}
      {patch && (
        <button
          type="button"
          onClick={() =>
            patch({ bands: [...o.bands, { from: "", to: "", rates: [null, null, null], benefit: "pay" }] })
          }
        >
          <Plus size={16} /> Thêm khung giờ
        </button>
      )}
      <Toggle
        title="Cho nhân viên chọn hưởng lương hoặc nghỉ bù trên đơn"
        value={o.choose}
        on={patch ? (v) => patch({ choose: v }) : undefined}
      />
      <small>
        Với nghỉ bù, 60 phút làm thêm được xác nhận bằng đơn duyệt và mốc hợp lệ sẽ cộng 60 phút vào quỹ,
        không nhân hệ số lương.
      </small>
      <h4>Hệ số ban ngày ngoài các khung (%)</h4>
      <div className="ho-rates">
        {(["weekday", "rest", "holiday"] as const).map((k, i) => (
          <label key={k}>
            {rateNames[i]} *
            <input
              required
              type="number"
              min={rateFloors[i]}
              disabled={!edit}
              value={policy[k]}
              onChange={(e) => edit?.({ [k]: +e.target.value })}
            />
          </label>
        ))}
      </div>
      <small>Phần ban đêm chưa đặt hệ số sẽ được ghi số phút riêng để Nhân sự kiểm tra.</small>
    </section>
  );
}
export function OvertimeTabs(props: Props) {
  const { tab, select, overtime: o } = props;
  let error = "";
  try {
    validateOvertime(o);
  } catch (e) {
    error =
      e instanceof Error && e.name !== "ZodError" ? e.message : "Kiểm tra giờ và hệ số trong từng khung.";
  }
  return (
    <>
      <div className="hr-tabs ho-tabs" role="group" aria-label="Quy định làm thêm">
        <button type="button" aria-pressed={!tab} onClick={() => select(0)}>
          <Clock3 size={16} />
          Chung
        </button>
        <button type="button" aria-pressed={tab === 1} onClick={() => select(1)}>
          <CalendarRange size={16} />
          Khung giờ và hệ số
        </button>
      </div>
      <div className="hr-rules">{tab === 1 ? <Bands {...props} /> : <General {...props} />}</div>
      {error && (
        <div className="h-warn" role="alert">
          {error}
        </div>
      )}
    </>
  );
}
