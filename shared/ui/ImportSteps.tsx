import { useState, type ReactNode } from "react";
import { Check, CircleCheck, CloudUpload, FileSpreadsheet, Download } from "lucide-react";
import { importAccept, importHint, mappingProblem, type ChoiceField } from "../data/logic/guided-import";
import type { Sheet } from "../data/logic/guided-import";

const steps = [
  ["Tải tệp lên", "Chọn tệp hoặc tải mẫu phù hợp."],
  ["Ghép dữ liệu", "Ghép cột với các trường VinaKIN."],
  ["Thiết lập tùy chọn", "Đối chiếu và xác nhận dòng hợp lệ."],
  ["Hoàn tất", "Xem kết quả và phiếu kiểm duyệt."],
];
export function ImportSteps({ step, back }: { step: number; back?: (step: number) => void }) {
  return (
    <ol aria-label="Quy trình nhập Excel" className="vi-steps">
      {steps.map(([label, hint], i) => {
        const content = (
          <>
            <span>{i + 1 < step ? <Check size={15} /> : i + 1}</span>
            <div>
              <strong>{label}</strong>
              <small>{hint}</small>
            </div>
          </>
        );
        return (
          <li key={label} aria-current={step === i + 1 ? "step" : undefined} data-past={step > i + 1}>
            {back && i + 1 < step && step !== 4 ? (
              <button type="button" onClick={() => back(i + 1)}>
                {content}
              </button>
            ) : (
              <div>{content}</div>
            )}
          </li>
        );
      })}
    </ol>
  );
}
export function UploadPanel({
  load,
  busy,
  label,
  short,
  full,
  children,
}: {
  load: (f: File) => void;
  busy?: boolean;
  label: string;
  short?: () => void;
  full?: () => void;
  children?: ReactNode;
}) {
  return (
    <div className="vi-upload">
      <label
        className="vi-drop"
        onDragOver={(e) => e.preventDefault()}
        onDrop={(e) => {
          e.preventDefault();
          if (!busy && e.dataTransfer.files[0]) load(e.dataTransfer.files[0]);
        }}
      >
        <CloudUpload size={33} />
        <strong>{busy ? "Đang đọc tệp…" : "Kéo thả tệp hoặc chọn từ máy"}</strong>
        <small>{importHint}</small>
        <input
          type="file"
          aria-label={label}
          accept={importAccept}
          disabled={busy}
          onChange={(e) => {
            const f = e.target.files?.[0];
            e.target.value = "";
            if (f) load(f);
          }}
        />
      </label>
      <small>
        Với tệp .xls cũ, mở trong Excel rồi lưu lại thành .xlsx. Giữ cột mã và điện thoại ở dạng văn bản.
      </small>
      {(short || full) && (
        <div className="vi-templates">
          {[short, full].map(
            (fn, i) =>
              fn && (
                <button type="button" key={i} onClick={fn}>
                  <FileSpreadsheet size={21} />
                  <span>
                    <strong>Tải mẫu {i ? "đầy đủ" : "rút gọn"}</strong>
                    <small>{i ? "Tất cả các trường hỗ trợ" : "Các trường cần thiết"}</small>
                  </span>
                  <Download size={17} />
                </button>
              ),
          )}
        </div>
      )}
      {children}
    </div>
  );
}
export function ColumnMap({
  sheet,
  fields,
  mapping,
  update,
}: {
  sheet: Sheet;
  fields: ChoiceField[];
  mapping: string[];
  update: (next: string[]) => void;
}) {
  const [filter, set] = useState(0);
  const head = sheet.rows[0],
    n = mapping.filter(Boolean).length;
  const error = mappingProblem(fields, mapping);
  return (
    <div className="vi-columns">
      <div className="vi-tabs">
        {["Tất cả", "Đã ghép", "Chưa ghép"].map((name, i) => (
          <button type="button" key={i} aria-pressed={i === filter} onClick={() => set(i)}>
            {name} ({[head.length, n, head.length - n][i]})
          </button>
        ))}
      </div>
      <div className="vi-map">
        <div className="vi-map-head">
          <b>Tiêu đề trong tệp</b>
          <b>Trường VinaKIN</b>
          <b>Ví dụ từ tệp</b>
        </div>
        {head.map((h, j) => {
          const title = h || "Cột " + (j + 1);
          if ((filter === 1 && !mapping[j]) || (filter === 2 && mapping[j])) return null;
          return (
            <div key={j} className="vi-map-row">
              <b>{title}</b>
              <select
                aria-label={"Ghép " + title}
                value={mapping[j] || ""}
                onChange={(e) => {
                  const next = [...mapping];
                  next[j] = e.target.value;
                  update(next);
                }}
              >
                <option value="">Bỏ qua</option>
                {fields.map((f) => (
                  <option key={f.key} value={f.key}>
                    {f.label}
                    {f.required ? " *" : ""}
                  </option>
                ))}
              </select>
              <span>
                {sheet.rows
                  .slice(1, 3)
                  .map((r) => r[j]?.slice(0, 80))
                  .filter(Boolean)
                  .join(" · ") || "—"}
              </span>
            </div>
          );
        })}
      </div>
      <small role="status" className={error ? "vi-warn" : ""}>
        {error || "Đã ghép đủ trường bắt buộc. Cột bỏ qua sẽ không được nhập."}
      </small>
    </div>
  );
}
export function ImportReceipt({
  id,
  amount,
  total,
  children,
}: {
  id: string;
  amount: number;
  total: number;
  children?: ReactNode;
}) {
  return (
    <div className="vi-receipt" role="status">
      <CircleCheck size={26} />
      <div>
        <strong>
          Đã ghi {amount.toLocaleString("vi-VN")} / {total.toLocaleString("vi-VN")}
        </strong>
        <small>Mã lượt nhập · {id}</small>
        {children}
      </div>
    </div>
  );
}
