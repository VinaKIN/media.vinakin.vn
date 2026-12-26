import { useRef, useState, type ReactNode } from "react";
import { createPortal } from "react-dom";
import { type Form, kinds, type Summary, type Kind } from "./types";
import {
  defaultMessages,
  example,
  templateError,
  templateKey,
  templateKinds,
  templateVariables,
  fillTemplate,
  defaultTemplates,
  formLabels,
  sheetLabels,
  type Templates,
  type TemplateKind,
} from "./template-options";
import { useHr } from "./ui";
import { stamp } from "./logic/calendar";

const categories = ["Mẫu nhập Excel", "Mẫu thông báo", "Phiếu công", "Văn bản đơn", "Mẫu xuất"];
import { sheetLine } from "./logic/handoff";
export { sheetLine };
export const projectColumns = (cols: number[], row: string[]) => cols.map((i) => row[i]);
function Columns({
  labels,
  cols,
  change,
}: {
  labels: string[];
  cols: number[];
  change?: (n: number[]) => void;
}) {
  return (
    <div className="hr-part">
      {cols.map((n, i) => (
        <div key={n} className="h-row">
          <span>
            {i + 1}. {labels[n]}
          </span>
          {change && (
            <div className="h-wrap">
              <button
                type="button"
                disabled={!i}
                aria-label={"Đưa lên " + labels[n]}
                onClick={() => {
                  const next = [...cols];
                  [next[i - 1], next[i]] = [next[i], next[i - 1]];
                  change(next);
                }}
              >
                ↑
              </button>
              <button
                type="button"
                aria-label={"Ẩn " + labels[n]}
                disabled={cols.length === 1}
                onClick={() => change(cols.filter((x) => x !== n))}
              >
                Ẩn
              </button>
            </div>
          )}
        </div>
      ))}
      {change && (
        <div className="h-wrap">
          {labels.map(
            (s, i) =>
              !cols.includes(i) && (
                <button type="button" key={s} onClick={() => change([...cols, i])}>
                  + {s}
                </button>
              ),
          )}
        </div>
      )}
    </div>
  );
}
function Print({ children }: { children: ReactNode }) {
  const [show, set] = useState(false);
  return (
    <>
      <button type="button" onClick={() => set(true)}>
        Xem bản in A4
      </button>
      {show &&
        createPortal(
          <dialog
            className="hp-print"
            ref={(n) => {
              if (n && !n.open) n.showModal();
            }}
            onCancel={() => set(false)}
          >
            <nav>
              <button type="button" onClick={() => window.print()}>
                In
              </button>
              <button type="button" onClick={() => set(false)}>
                Đóng bản in
              </button>
            </nav>
            {children}
          </dialog>,
          document.body,
        )}
    </>
  );
}
function Slip({ t, row, month }: { t: Templates; row: string[]; month: string }) {
  return (
    <article className="hp-sheet">
      {t.logo && (
        <strong>
          <span className="brand-logo" /> VinaKIN
        </strong>
      )}
      <h2>Phiếu công · {month}</h2>
      <p>{t.intro}</p>
      {t.slip.map((i) => (
        <div key={i}>
          <span>{sheetLabels[i]}</span>
          <b>{row[i]}</b>
        </div>
      ))}
      <p>{t.outro}</p>
      <p>{t.sign}</p>
      <small>Bản xem thử · Dữ liệu giả định</small>
    </article>
  );
}
export function MySlip({ row, month }: { row: Summary; month: string }) {
  const { db, me } = useHr();
  if (!db.periods[month]?.locked || row.id !== me.id) return null;
  return (
    <Print>
      <Slip t={db.templates ?? defaultTemplates()} row={sheetLine(row)} month={month} />
    </Print>
  );
}
export function formMessage(f: Form, templates?: Templates, name = "", document = false) {
  const key = templateKey(
    document
      ? "document"
      : f.status === "Đã duyệt"
        ? "approved"
        : f.status === "Từ chối"
          ? "rejected"
          : "submit",
    f.kind,
  );
  const body = templates?.messages[key] ?? (document ? defaultMessages.document : "");
  return fillTemplate(body, {
    loai_don: kinds[f.kind],
    tu_ngay: stamp(f.from),
    den_ngay: stamp(f.to),
    trang_thai: f.status,
    ma_nv: f.employee,
    ho_ten: name,
    ma_don: f.id,
  });
}
export function PrintRequest({ f }: { f: Form }) {
  const { db, label } = useHr();
  return (
    <Print>
      <article className="hp-sheet">
        <strong>VinaKIN</strong>
        <p>{formMessage(f, db.templates, label(f.employee), true)}</p>
        <small>Bản xem thử · Dữ liệu giả định</small>
      </article>
    </Print>
  );
}
export function TemplateCenter({ children }: { children: ReactNode }) {
  const { db, hr, save, busy } = useHr();
  const [tab, select] = useState(0),
    [kind, pick] = useState<Kind>("NGHI_PHEP"),
    [mode, setMode] = useState<TemplateKind>("submit"),
    [draft, set] = useState<Templates>();
  const input = useRef<HTMLTextAreaElement>(null);
  const t = draft ?? db.templates ?? defaultTemplates();
  const edit = (v: Partial<Templates>) => set({ ...t, ...v });
  const type = tab === 3 ? "document" : mode;
  const k = templateKey(type, kind),
    body = t.messages[k] ?? defaultMessages[type];
  const change = (v: string) => edit({ messages: { ...t.messages, [k]: v } });
  const errors = Object.entries(t.messages).filter(([key, v]) => templateError(key, v));
  const sample = fillTemplate(body, { ...example, loai_don: kinds[kind] });
  return (
    <>
      <div className="hr-tabs">
        {categories.map((v, i) => (
          <button type="button" key={v} aria-pressed={tab === i} onClick={() => select(i)}>
            {v}
          </button>
        ))}
      </div>
      {tab === 0 ? (
        children
      ) : tab === 4 ? (
        <div className="hr-rules">
          <section>
            <h4>Bảng công đã khóa</h4>
            <Columns
              labels={sheetLabels}
              cols={t.sheet}
              change={hr ? (sheet) => edit({ sheet }) : undefined}
            />
          </section>
          <section>
            <h4>Danh sách đơn</h4>
            <Columns
              labels={formLabels}
              cols={t.forms}
              change={hr ? (forms) => edit({ forms }) : undefined}
            />
          </section>
        </div>
      ) : tab === 2 ? (
        <div className="hr-rules">
          <section>
            <label className="h-check">
              <input
                type="checkbox"
                disabled={!hr}
                checked={t.logo}
                onChange={(e) => edit({ logo: e.target.checked })}
              />
              Logo VinaKIN
            </label>
            {(
              [
                ["intro", "Lời đầu"],
                ["outro", "Lời cuối"],
                ["sign", "Người ký"],
              ] as const
            ).map(([key, title]) => (
              <label key={key}>
                {title}
                <input
                  value={t[key]}
                  disabled={!hr}
                  maxLength={key === "sign" ? 90 : 300}
                  onChange={(e) => edit({ [key]: e.target.value })}
                />
              </label>
            ))}
            <Columns labels={sheetLabels} cols={t.slip} change={hr ? (slip) => edit({ slip }) : undefined} />
          </section>
          <section>
            <Slip
              t={t}
              month="12/2026"
              row={["NV01", "Nhân viên mẫu", "Văn phòng", "25", "24", "1", "0", "0", "11520", "60", "0", "0"]}
            />
            <Print>
              <Slip
                t={t}
                month="12/2026"
                row={[
                  "NV01",
                  "Nhân viên mẫu",
                  "Văn phòng",
                  "25",
                  "24",
                  "1",
                  "0",
                  "0",
                  "11520",
                  "60",
                  "0",
                  "0",
                ]}
              />
            </Print>
          </section>
        </div>
      ) : (
        <>
          <div className="hr-pair">
            {tab === 1 && (
              <label>
                Sự kiện
                <select value={mode} onChange={(e) => setMode(e.target.value as TemplateKind)}>
                  {Object.entries(templateKinds)
                    .filter(([key]) => key !== "document")
                    .map(([key, v]) => (
                      <option key={key} value={key}>
                        {v}
                      </option>
                    ))}
                </select>
              </label>
            )}
            {k.includes(".") && (
              <label>
                Loại đơn
                <select value={kind} onChange={(e) => pick(e.target.value as Kind)}>
                  {Object.entries(kinds)
                    .filter(([key]) => key !== "DI_MUON_VE_SOM")
                    .map(([key, v]) => (
                      <option key={key} value={key}>
                        {v}
                      </option>
                    ))}
                </select>
              </label>
            )}
          </div>
          <label>
            Nội dung *
            <textarea
              ref={input}
              rows={tab === 1 ? 4 : 8}
              value={body}
              disabled={!hr}
              maxLength={2000}
              onChange={(e) => change(e.target.value)}
            />
          </label>
          {templateError(k, body) && (
            <p className="h-warn" role="alert">
              {templateError(k, body)}
            </p>
          )}
          {hr && (
            <div className="h-wrap">
              {templateVariables(k).map((v) => (
                <button
                  type="button"
                  key={v}
                  onClick={() => {
                    const el = input.current;
                    if (!el) return;
                    const pos = el.selectionStart;
                    change(body.slice(0, pos) + "{" + v + "}" + body.slice(el.selectionEnd));
                    requestAnimationFrame(() => {
                      el.focus();
                      el.setSelectionRange(pos + v.length + 2, pos + v.length + 2);
                    });
                  }}
                >
                  {"{" + v + "}"}
                </button>
              ))}
            </div>
          )}
          <div className="hp-sheet">
            <b>Xem trước · Mô phỏng</b>
            <p>{sample}</p>
          </div>
          {tab === 3 && (
            <Print>
              <article className="hp-sheet">{sample}</article>
            </Print>
          )}
        </>
      )}
      {hr && draft && (
        <div className="h-wrap">
          <button
            className="h-main"
            type="button"
            disabled={busy || !!errors.length}
            onClick={async () => {
              if (await save({ action: "templates", templates: t }, "Đã cập nhật mẫu.", true)) set(undefined);
            }}
          >
            Lưu mẫu
          </button>
          <button type="button" onClick={() => set(undefined)}>
            Bỏ thay đổi
          </button>
          {!!errors.length && <small role="alert">Còn {errors.length} mẫu chưa hợp lệ.</small>}
        </div>
      )}
    </>
  );
}
