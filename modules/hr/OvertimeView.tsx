import type { Book, Employee, Form, Summary } from "./types";
import { benefitLabels, limitLabels, type OTPart } from "./overtime-options";
import { checkOvertime } from "./logic/overtime-account";
import { durationText } from "./logic/overtime";
import { Grid } from "./ui";
import { stamp } from "./logic/schedule";

const types = ["Ngày thường", "Ngày nghỉ", "Ngày lễ"];
function rate(factor?: number | null) {
  return factor == null ? "Chưa xác nhận" : factor + "%";
}
export function OvertimeParts({ parts }: { parts: OTPart[] }) {
  if (!parts.length) return null;
  return (
    <div className="h-note ho-result">
      <strong>Làm thêm · {durationText(parts.reduce((sum, r) => sum + r.minutes, 0))}</strong>
      {parts.map((r, i) => (
        <div key={i}>
          <div className="h-row">
            <span>
              {stamp(r.day)} · {types[r.type]}
            </span>
            <b>{r.minutes} phút</b>
          </div>
          <small>
            {r.band ?? (r.night ? "Ban đêm" : "Ban ngày")} · {benefitLabels[r.benefit ?? "pay"]}
            {r.benefit === "comp" ? " · Tỷ lệ 1:1" : " · " + rate(r.factor)}
            {r.raw !== undefined && r.raw !== r.minutes ? " · trước làm tròn " + r.raw + " phút" : ""}
          </small>
        </div>
      ))}
    </div>
  );
}
export function OvertimeForecast({ db, p, f, today }: { db: Book; p: Employee; f: Form; today: string }) {
  if (!f.from || !f.start || !f.end)
    return <small>Nhập giờ để xem số phút dự kiến và kiểm tra hạn mức.</small>;
  if (f.start === f.end) return <p className="h-warn">Giờ bắt đầu phải khác giờ kết thúc.</p>;
  const forecast = checkOvertime(db, p, f, today);
  return (
    <section className="ho-result" aria-live="polite">
      <b>Dự kiến theo đơn{f.start > f.end ? " · Qua đêm" : ""}</b>
      <OvertimeParts parts={forecast.parts} />
      {!forecast.parts.length && (
        <p className="h-warn">Không có phút đủ điều kiện theo quy định đang áp dụng.</p>
      )}
      {forecast.parts.some((r) => r.night && r.factor == null) && (
        <p className="h-warn">Cần xác nhận hệ số ban đêm</p>
      )}
      {forecast.checks
        .filter((x) => x.limit !== null)
        .map((x, i) => (
          <div key={i} className="h-row">
            <small>
              Lũy kế {limitLabels[x.key]} · {stamp(x.day)}
            </small>
            <strong>
              {durationText(x.minutes)} / {durationText(x.limit!)}
            </strong>
          </div>
        ))}
      {forecast.warnings.map((msg, i) => (
        <p key={i} className="h-warn">
          {msg}
        </p>
      ))}
      {forecast.warnings.length > 0 && (
        <b>
          {forecast.blocked
            ? "Không thể gửi. Hãy chỉnh thời gian hoặc lưu nháp."
            : "Vẫn có thể gửi để quản lý xem xét."}
        </b>
      )}
      <small>
        Số dự kiến gồm cả giờ chờ duyệt. Phút thực tế phụ thuộc quy định và tình trạng xác minh mốc.
      </small>
    </section>
  );
}

export const overtimeHeads = ["Mã NV", "Nhân viên", "Loại ngày", "Khung giờ", "Hình thức", "Hệ số", "Phút"];
export function overtimeLines(rows: Summary[]) {
  return rows.flatMap(
    (r) =>
      r.overtimeRows?.map((x) => [
        r.id,
        r.name,
        types[x.type],
        x.band,
        benefitLabels[x.benefit],
        x.benefit === "comp" ? "—" : rate(x.factor),
        String(x.minutes),
      ]) ?? [],
  );
}
export function OvertimeSummary({ rows }: { rows: Summary[] }) {
  const lines = overtimeLines(rows);
  if (!lines.length) return null;
  const total = rows.reduce((s, r) => s + r.ot.reduce((n, t) => n + t, 0), 0);
  const meals = rows.reduce((s, r) => s + (r.otMeals ?? 0), 0);
  const needNight = rows.some((r) => r.overtimeRows?.some((x) => x.night && x.factor === null));
  return (
    <div className="ho-result">
      {needNight && <p className="h-warn">Cần xác nhận hệ số ban đêm</p>}
      <details>
        <summary>
          Làm thêm theo khung giờ · {durationText(total)}
          {meals > 0 ? " · " + meals + " suất ăn" : ""}
        </summary>
        <Grid heads={overtimeHeads} rows={lines} />
      </details>
    </div>
  );
}
