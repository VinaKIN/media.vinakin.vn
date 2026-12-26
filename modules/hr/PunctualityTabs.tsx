import { useState } from "react";
import { SlidersHorizontal, Calculator, ListChecks, ClipboardCheck } from "lucide-react";
import { useHr, num } from "./ui";
import {
  bandError,
  outcomes,
  permitChoices,
  reasons,
  rounding,
  type Punctuality,
  type ReasonGroup,
  type Edge,
  type Permit,
} from "./punctuality-options";
import { assessMinutes, graceFor, trial } from "./logic/punctuality";
import { clock, mins } from "./logic/calendar";

const edges: Edge[] = ["late", "early"];
const labels = { late: "Đi trễ", early: "Về sớm" };
const tabs = [
  ["Dung sai", SlidersHorizontal],
  ["Đơn đã duyệt", ClipboardCheck],
  ["Mức xử lý", ListChecks],
  ["Tính thử", Calculator],
] as const;
const items = (obj: Record<string, string>) =>
  Object.entries(obj).map(([k, v]) => (
    <option key={k} value={k}>
      {v}
    </option>
  ));
const bandTitle = (b: Punctuality["bands"][number]) =>
  b.from +
  "–" +
  (b.to ?? "∞") +
  " phút · " +
  outcomes[b.outcome] +
  (b.outcome === "fixed" ? " " + b.days + " công" : "");
function fields(o: Punctuality) {
  return {
    "Trễ / sớm": [o.late ?? "Chung", o.early ?? "Chung"].join(" / "),
    "Khi vượt": o.mode === "excess" ? "Phần vượt" : "Toàn bộ",
    "Làm tròn": rounding[o.round] + (o.round === "off" ? "" : " · " + o.step + " phút"),
    "Nhóm lý do": (Object.keys(reasons) as ReasonGroup[])
      .map((k) => reasons[k] + " · " + permitChoices[o.permits[k]])
      .join(", "),
    "Theo ca":
      o.shifts.map((s) => s.id + " " + (s.late ?? "–") + " / " + (s.early ?? "–")).join(", ") ||
      "Theo đơn vị",
    "Mức xử lý": o.bands.map(bandTitle).join(", ") || "Theo thực tế",
    "Nhắc nhân viên": o.notify ? (o.channel === "bell" ? "Chuông" : "VINAKIN CHAT · Mô phỏng") : "Tắt",
  };
}
export function punctualityChanges(old?: Punctuality, next?: Punctuality) {
  if (!old || !next) return [];
  const a = fields(old),
    b = fields(next);
  return (Object.keys(a) as (keyof typeof a)[]).flatMap((k) =>
    a[k] === b[k] ? [] : [k + " · " + a[k] + " → " + b[k]],
  );
}

type Props = {
  o: Punctuality;
  tolerance: number;
  tab: number;
  select: (i: number) => void;
  partial?: "minutes" | "half";
  patch?: (v: Partial<Punctuality>) => void;
  common?: (n: number) => void;
};
export function PunctualityTabs({ o, tolerance, tab, select, patch, common, partial }: Props) {
  const { db } = useHr();
  const [id, pick] = useState(db.shifts[0]?.id);
  const shift = db.shifts.find((s) => s.id === id) ?? db.shifts[0];
  const [short, half] = useState(false),
    [arrival, arrive] = useState(shift ? clock((mins(shift.start) + 13) % 1440) : ""),
    [departure, depart] = useState(shift?.end ?? "");
  const [group, choose] = useState<ReasonGroup | "">(""),
    [minutes, tryMinutes] = useState("13");
  const disabled = !patch;
  const bands = o.bands;
  const update = (i: number, values: Partial<(typeof bands)[number]>) =>
    patch?.({ bands: bands.map((b, n) => (n === i ? { ...b, ...values } : b)) });
  const trialResult =
    shift && trial(o, tolerance, shift, short, arrival, departure, group || undefined, partial);
  const example = Number(minutes);
  const valid = minutes !== "" && Number.isInteger(example) && example >= 0 && example <= 1440;
  const grace = (edge: Edge, code?: string) => {
    const item = code ? o.shifts.find((s) => s.id === code) : o;
    const s = db.shifts.find((x) => x.id === code);
    const placeholder = s
      ? String(graceFor({ ...o, shifts: [] }, tolerance, edge, s))
      : "Chung · " + tolerance;
    return (
      <label key={edge}>
        {labels[edge]} (phút)
        <input
          aria-label={(s ? s.name + " · " : "") + labels[edge] + " (phút)"}
          type="number"
          min={0}
          max={180}
          value={item?.[edge] ?? ""}
          placeholder={placeholder}
          disabled={disabled}
          onChange={(e) => {
            const value = e.target.value === "" ? null : e.target.valueAsNumber;
            if (!code) return patch?.({ [edge]: value });
            const v = { id: code, late: null, early: null, ...item, [edge]: value };
            patch?.({
              shifts: [
                ...o.shifts.filter((x) => x.id !== code),
                ...(v.late === null && v.early === null ? [] : [v]),
              ],
            });
          }}
        />
      </label>
    );
  };
  return (
    <div className="h-stack">
      <div className="hr-tabs hp-tabs">
        {tabs.map(([title, Icon], i) => (
          <button key={title} type="button" aria-pressed={tab === i} onClick={() => select(i)}>
            <Icon size={16} />
            {title}
          </button>
        ))}
      </div>
      {tab === 0 && (
        <>
          <div className="hr-rules">
            <section>
              <h4>Dung sai mỗi đầu ca</h4>
              <label>
                Chung cho hai đầu ca (phút) *
                <input
                  type="number"
                  min={0}
                  max={180}
                  disabled={disabled}
                  required
                  value={tolerance}
                  onChange={(e) => common?.(+e.target.value)}
                />
              </label>
              <div className="hr-fields">{edges.map((edge) => grace(edge))}</div>
              <small>Để trống dùng mức chung. Nhập 0 để tính từ phút đầu.</small>
            </section>
            <section>
              <h4>Khi vượt dung sai</h4>
              <label>
                Cách tính phút
                <select
                  disabled={disabled}
                  value={o.mode}
                  onChange={(e) => patch?.({ mode: e.target.value as Punctuality["mode"] })}
                >
                  <option value="excess">Chỉ tính phần vượt</option>
                  <option value="all">Tính toàn bộ</option>
                </select>
              </label>
              <div className="hr-fields">
                <label>
                  Làm tròn
                  <select
                    disabled={disabled}
                    value={o.round}
                    onChange={(e) => patch?.({ round: e.target.value as Punctuality["round"] })}
                  >
                    {items(rounding)}
                  </select>
                </label>
                {o.round !== "off" && (
                  <label>
                    Bước (phút) *
                    <input
                      required
                      type="number"
                      min={1}
                      max={1440}
                      value={o.step}
                      disabled={disabled}
                      onChange={(e) => patch?.({ step: +e.target.value })}
                    />
                  </label>
                )}
              </div>
              <small>Áp dụng dung sai trước khi làm tròn. Công mặc định theo phút làm thực tế.</small>
            </section>
          </div>
          <div className="hs-example">
            <label>
              Thử số phút trễ hoặc về sớm sau khi trừ thời gian đã duyệt
              <input
                type="number"
                min={0}
                max={1440}
                step={1}
                value={minutes}
                onChange={(e) => tryMinutes(e.target.value)}
              />
            </label>
            <output>
              {valid
                ? edges
                    .map(
                      (k) => labels[k] + " " + assessMinutes(example, graceFor(o, tolerance, k), o) + " phút",
                    )
                    .join(" · ")
                : "Nhập từ 0 đến 1.440 phút"}
            </output>
          </div>
          <details>
            <summary>Ưu tiên theo ca · {db.shifts.length} ca</summary>
            <p>Mức riêng của ca ưu tiên trước đơn vị, sau đó đến công ty. Ô trống hiển thị mức kế thừa.</p>
            <div className="hr-rules">
              {db.shifts.map((s) => (
                <section key={s.id}>
                  <h4>{s.name}</h4>
                  <div className="hr-fields">{edges.map((edge) => grace(edge, s.id))}</div>
                </section>
              ))}
            </div>
          </details>
          <div className="hr-pair">
            <label className="h-check">
              <input
                type="checkbox"
                disabled={disabled}
                checked={o.notify}
                onChange={(e) => patch?.({ notify: e.target.checked })}
              />
              Báo nhân viên khi có lượt trễ hoặc sớm
            </label>
            {o.notify && (
              <label>
                Kênh nhắc
                <select
                  disabled={disabled}
                  value={o.channel}
                  onChange={(e) => patch?.({ channel: e.target.value as Punctuality["channel"] })}
                >
                  <option value="bell">Chuông</option>
                  <option value="chat">VINAKIN CHAT · Mô phỏng</option>
                </select>
              </label>
            )}
          </div>
        </>
      )}
      {tab === 1 && (
        <>
          <div className="h-note">
            Chỉ áp dụng cho khoảng giờ đã được duyệt đủ cấp. Phần vượt thời gian xin phép vẫn được đối chiếu.
          </div>
          <div className="hr-rules">
            {(Object.keys(reasons) as ReasonGroup[]).map((key) => (
              <section key={key}>
                <label>
                  {reasons[key]}
                  <select
                    value={o.permits[key]}
                    disabled={disabled}
                    onChange={(e) => patch?.({ permits: { ...o.permits, [key]: e.target.value as Permit } })}
                  >
                    {items(permitChoices)}
                  </select>
                </label>
              </section>
            ))}
          </div>
          <div className="hr-part">
            <h4>Ví dụ · Làm 7 giờ, xin trễ 1 giờ trong ca 8 giờ</h4>
            <small>Không dung sai, chưa đặt mức xử lý riêng</small>
            <p>Đủ công · 1 công · 0 lượt</p>
            <p>Theo thực tế, đếm lượt · 0,875 công · 1 lượt</p>
            <p>Theo thực tế, không đếm lượt · 0,875 công · 0 lượt</p>
          </div>
        </>
      )}
      {tab === 2 && (
        <>
          <p>
            Áp dụng riêng từng đầu ca theo phút sau dung sai và làm tròn. Không trừ tiền. Không trừ hai lần
            cho cùng khoảng thời gian.
          </p>
          {!bands.length && (
            <div className="h-note">Chưa đặt mức xử lý. Tính công theo thời gian làm thực tế.</div>
          )}
          {bands.map((b, i) => (
            <div className="hr-part" key={i}>
              <div className="h-row">
                <b>Mức {i + 1}</b>
                {patch && (
                  <button type="button" onClick={() => patch({ bands: bands.filter((_, n) => i !== n) })}>
                    Bỏ mức {i + 1}
                  </button>
                )}
              </div>
              <div className="hr-fields">
                <label>
                  Từ phút *
                  <input
                    type="number"
                    min={1}
                    max={1440}
                    required
                    value={b.from}
                    disabled={disabled}
                    onChange={(e) => update(i, { from: +e.target.value })}
                  />
                </label>
                <label>
                  Đến phút
                  <input
                    type="number"
                    min={1}
                    max={1440}
                    placeholder="Trở lên"
                    value={b.to ?? ""}
                    disabled={disabled}
                    onChange={(e) => update(i, { to: e.target.value ? +e.target.value : null })}
                  />
                </label>
                <label>
                  Kết quả
                  <select
                    disabled={disabled}
                    value={b.outcome}
                    onChange={(e) => update(i, { outcome: e.target.value as typeof b.outcome, days: null })}
                  >
                    {items(outcomes)}
                  </select>
                </label>
                {b.outcome === "fixed" && (
                  <label>
                    Số công *
                    <input
                      type="number"
                      min={0.0001}
                      step="any"
                      required
                      disabled={disabled}
                      value={b.days ?? ""}
                      onChange={(e) => update(i, { days: e.target.value ? +e.target.value : null })}
                    />
                  </label>
                )}
              </div>
              {bandError(bands, i) && (
                <small role="alert" className="h-warn">
                  {bandError(bands, i)}
                </small>
              )}
            </div>
          ))}
          {patch && (
            <button
              type="button"
              disabled={!!bands.length && (!bands.at(-1)?.to || bands.at(-1)?.to === 1440)}
              onClick={() =>
                patch({
                  bands: [
                    ...bands,
                    { from: (bands.at(-1)?.to ?? 0) + 1, to: null, outcome: "record", days: null },
                  ],
                })
              }
            >
              Thêm mức
            </button>
          )}
          <small>
            Đặt phút kết thúc trước khi thêm mức kế tiếp. Chỉ ghi nhận và đếm lượt không trừ công trong khoảng
            áp dụng.
          </small>
        </>
      )}
      {tab === 3 && shift && (
        <>
          <div className="hr-pair">
            <label>
              Ca làm việc
              <select
                value={shift.id}
                onChange={(e) => {
                  const s = db.shifts.find((x) => x.id === e.target.value)!;
                  pick(s.id);
                  arrive(s.start);
                  depart(s.end);
                  half(false);
                }}
              >
                {db.shifts.map((s) => (
                  <option key={s.id} value={s.id}>
                    {s.name}
                  </option>
                ))}
              </select>
            </label>
            <label>
              Thời lượng
              <select
                value={short ? "short" : "full"}
                onChange={(e) => {
                  const v = e.target.value === "short";
                  half(v);
                  depart(v ? shift.sat : shift.end);
                }}
              >
                <option value="full">Cả ca</option>
                {(shift.saturday ?? "short") === "short" && <option value="short">Sáng thứ Bảy</option>}
              </select>
            </label>
            <label>
              Giờ vào
              <input type="time" value={arrival} onChange={(e) => arrive(e.target.value)} />
            </label>
            <label>
              Giờ ra
              <input type="time" value={departure} onChange={(e) => depart(e.target.value)} />
            </label>
          </div>
          <label>
            Đơn cho phần trễ hoặc sớm
            <select value={group} onChange={(e) => choose(e.target.value as ReasonGroup | "")}>
              <option value="">Không có đơn đã duyệt</option>
              {Object.entries(reasons).map(([k, v]) => (
                <option value={k} key={k}>
                  Đã duyệt · {v}
                </option>
              ))}
            </select>
          </label>
          <div className="hp-result" aria-live="polite">
            <strong>
              Ca {shift.start} – {short ? shift.sat : shift.end}
            </strong>
            {trialResult ? (
              <>
                <div className="hp-numbers">
                  {edges.map((e) => (
                    <div key={e}>
                      {labels[e]}
                      <b>{trialResult[e].value} phút</b>
                    </div>
                  ))}
                  <div>
                    Được tính<b>{num(trialResult.worked)} công</b>
                  </div>
                </div>
                <small>
                  {o.mode === "all" ? "Tính toàn bộ khi vượt" : "Chỉ tính phần vượt"} · {rounding[o.round]}
                  {o.round !== "off" && " " + o.step + " phút"}
                </small>
                {edges.map((edge) => {
                  const r = trialResult[edge];
                  return (
                    <small key={edge}>
                      {labels[edge]} · dung sai {r.grace} phút{r.outcome ? " · " + outcomes[r.outcome] : ""}
                      {r.covered ? " · " + permitChoices[r.permit] : ""}
                    </small>
                  );
                })}
              </>
            ) : (
              <p>Kiểm tra giờ vào và giờ ra trong ca.</p>
            )}
          </div>
          <small>Thử trên ca mẫu, không ghi mốc. Không bao gồm làm bù linh hoạt hoặc làm thêm.</small>
        </>
      )}
    </div>
  );
}
