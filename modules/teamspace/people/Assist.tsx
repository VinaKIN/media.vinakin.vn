import { useState } from "react";
import { readSheets, maxFile, unzip } from "../../../shared/data/logic/sheet";
import { reviewDraft, type Suggestion } from "../logic/insights";
import { useDesk } from "./Desk";
import { intakeFields } from "../logic/intake";
export async function readDraft(file: File) {
  if (!file.size || file.size > maxFile) throw Error();
  if (/\.txt$/i.test(file.name)) return file.text();
  if (/\.docx$/i.test(file.name)) {
    const raw = await (
      await unzip(await file.arrayBuffer())
    )("word/document.xml");
    if (!raw || /<!DOCTYPE/i.test(raw)) throw Error();
    const xml = new DOMParser().parseFromString(raw, "application/xml");
    return Array.from(
      xml.getElementsByTagNameNS("*", "p"),
      (p) => p.textContent,
    ).join("\n");
  }
  if (!/\.(csv|xlsx)$/i.test(file.name)) throw Error();
  const [sheet] = await readSheets(file.name, await file.arrayBuffer());
  return sheet.rows.map((row) => row.join(" · ")).join("\n");
}

function localReader() {
  if (typeof window === "undefined" || window.location.hostname !== "127.0.0.1")
    return;
  return document.querySelector<HTMLMetaElement>('meta[name="people-local"]')
    ?.content;
}
export function DraftAssist() {
  const { book, today, editor } = useDesk();
  const [source, set] = useState(""),
    [notice, say] = useState(""),
    [busy, wait] = useState(false);
  const [ocr, result] = useState<{
    language: string;
    pages: number;
    suggestions: Suggestion[];
  }>();
  const [picked, choose] = useState<Record<string, number>>({});
  if (!editor) return null;
  const fields = intakeFields(book, today),
    token = localReader();
  const suggestions = ocr?.suggestions ?? reviewDraft(source);
  function reset(text = "") {
    set(text);
    choose({});
    result(undefined);
    say("");
  }
  async function scan(file: File) {
    reset();
    wait(true);
    try {
      if (!/\.(pdf|png|jpe?g)$/i.test(file.name)) {
        set((await readDraft(file)).slice(0, 16000));
        return;
      }
      if (!token) {
        say(
          "Để đọc ảnh hoặc PDF trên Windows, mở scripts/people-lab.cmd trong thư mục dự án. Anh chị cũng có thể dán văn bản bên dưới.",
        );
        return;
      }
      if (file.size > 10485760 || !file.size) {
        say("Cần tệp từ 1 byte đến 10 MB.");
        return;
      }
      const response = await fetch("/recognize", {
        method: "POST",
        headers: { "X-People-Local": token },
        body: file,
        cache: "no-store",
        credentials: "omit",
        redirect: "error",
        signal: AbortSignal.timeout(40000),
      });
      const data = await response.json();
      if (!response.ok) {
        say(
          data.error === "BUSY"
            ? "Đang đọc tệp khác. Vui lòng thử lại."
            : data.error === "PAGES"
              ? "Mỗi PDF tối đa 3 trang."
              : data.error === "DISABLED"
                ? "Máy chưa có bộ nhận dạng chữ phù hợp."
                : "Không đọc được ảnh hoặc PDF. Kiểm tra nội dung, độ phân giải và mật khẩu tệp.",
        );
        return;
      }
      result(data);
    } catch {
      say(
        "Không đọc được tệp. Kiểm tra định dạng hoặc dán văn bản để tiếp tục.",
      );
    } finally {
      wait(false);
    }
  }
  return (
    <details className="pp-all pq-hint">
      <summary>Trợ lý nhập hồ sơ từ CV</summary>
      <small>
        Chỉ dùng CV giả định. Đọc TXT, DOCX, CSV, XLSX hoặc dán từng dòng có
        nhãn. Hệ thống không tự lưu.
      </small>
      <div className="pc-ocr">
        <b>
          {token
            ? "OCR trên máy · JPG, PNG, PDF"
            : "Đọc ảnh và PDF trên Windows"}
        </b>
        <small>
          {token
            ? "Tối đa 10 MB, PDF tối đa 3 trang. Kiểm tra dấu tiếng Việt và số điện thoại trước khi dùng."
            : "Mở scripts/people-lab.cmd trên máy có bộ mã nguồn để dùng OCR. Trang tĩnh vẫn nhận văn bản."}
        </small>
        <label className="pc-select">
          {busy ? "Đang đọc tài liệu…" : "Chọn tệp CV"}
          <input
            type="file"
            aria-label="Đọc CV giả định"
            accept={
              ".txt,.docx,.csv,.xlsx" + (token ? ",.png,.jpg,.jpeg,.pdf" : "")
            }
            disabled={busy}
            onChange={(e) => {
              const f = e.target.files?.[0];
              e.target.value = "";
              if (f) void scan(f);
            }}
          />
        </label>
      </div>
      <textarea
        aria-label="Nội dung CV"
        placeholder="Hoặc dán nội dung, mỗi dòng một trường như Họ tên · Minh An"
        disabled={busy}
        value={source}
        onChange={(e) => reset(e.target.value)}
      />
      {busy && <p role="status">Đang phân tích tài liệu trên máy…</p>}
      {ocr && (
        <small>
          OCR · {ocr.language} · {ocr.pages} trang. Kết quả dưới đây chỉ là gợi
          ý.
        </small>
      )}
      {(source || ocr) && (
        <p aria-live="polite">
          {suggestions.length
            ? suggestions.length + " gợi ý · Chỉ điền ô trống."
            : "Chưa tìm thấy thông tin phù hợp. Kiểm tra ảnh hoặc nhập từng dòng có nhãn."}
        </p>
      )}
      {suggestions.map(({ key, value, line, conflict, inferred }, i) => (
        <label key={i + key + value} className="pc-pick">
          <input
            type="checkbox"
            data-pick={key}
            checked={picked[key] === i}
            onChange={(e) =>
              choose({ ...picked, [key]: e.target.checked ? i : -1 })
            }
          />
          <span>
            <b>{fields.find((f) => f.key === key)?.label}</b> · {value}
            <small>
              Dòng {line} ·{" "}
              {conflict
                ? "Có nhiều giá trị, chọn một"
                : inferred
                  ? "Suy ra từ định dạng"
                  : "Nhận diện theo nhãn"}
            </small>
          </span>
        </label>
      ))}
      <div className="pp-bar">
        {suggestions.length > 0 && (
          <button
            type="button"
            className="ts-btn ts-main"
            disabled={!Object.values(picked).some((n) => n >= 0)}
            onClick={(e) => {
              const form = e.currentTarget.form;
              if (!form) return;
              let count = 0,
                kept = 0;
              suggestions.forEach(({ key, value }, i) => {
                if (picked[key] !== i) return;
                const el = form.elements.namedItem(key);
                if (!(el instanceof HTMLInputElement)) return;
                if (el.value) {
                  kept++;
                  return;
                }
                Object.getOwnPropertyDescriptor(
                  HTMLInputElement.prototype,
                  "value",
                )?.set?.call(el, value);
                el.dispatchEvent(new Event("input", { bubbles: true }));
                if (el.value) count++;
              });
              choose({});
              say(
                "Đã điền " +
                  count +
                  " ô, giữ nguyên " +
                  kept +
                  " ô có sẵn. Kiểm tra và sửa trong biểu mẫu trước khi lưu.",
              );
            }}
          >
            Điền các mục đã chọn
          </button>
        )}
        {(source || ocr) && (
          <button type="button" className="pp-link" onClick={() => reset()}>
            Bỏ gợi ý
          </button>
        )}
      </div>
      {notice && <p role="status">{notice}</p>}
    </details>
  );
}
