import { useState } from "react";
import { readSheets, maxFile, unzip } from "../../../shared/data/logic/sheet";
import { draftFields } from "../logic/assistant";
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

export function DraftAssist() {
  const { book, today } = useDesk();
  const fields = intakeFields(book, today);
  const [source, set] = useState(""),
    [notice, say] = useState(""),
    [busy, wait] = useState(false);
  const suggestions = draftFields(source);
  return (
    <details className="pp-all pq-hint">
      <summary>Trợ lý nhập hồ sơ từ CV</summary>
      <small>
        Gợi ý theo tên trường và nhãn gần giống, xử lý tại máy. Mỗi thông tin
        một dòng, ví dụ “Họ tên · Minh An”. Chỉ dùng hồ sơ giả định. Chưa bật AI
        trực tuyến hoặc OCR.
      </small>
      <input
        type="file"
        aria-label="Đọc CV giả định"
        accept=".txt,.docx,.csv,.xlsx"
        disabled={busy}
        onChange={async (e) => {
          const file = e.target.files?.[0];
          if (!file) return;
          e.target.value = "";
          wait(true);
          say("");
          set("");
          try {
            set((await readDraft(file)).slice(0, 16000));
          } catch {
            say("Không đọc được. Hãy chọn TXT, DOCX, CSV hoặc XLSX có nhãn.");
          } finally {
            wait(false);
          }
        }}
      />
      <textarea
        aria-label="Nội dung CV"
        value={source}
        maxLength={16000}
        onChange={(e) => {
          set(e.target.value);
          say("");
        }}
      />
      {source && (
        <small>
          {suggestions.length} gợi ý · Chọn nội dung muốn điền. Ô đã có dữ liệu
          được giữ nguyên.
        </small>
      )}
      {suggestions.map(([k, v]) => (
        <label key={k + v}>
          <input type="checkbox" data-pick={k} />
          <span>
            {fields.find((f) => f.key === k)?.label} · {v}
          </span>
        </label>
      ))}
      {suggestions.length > 0 && (
        <button
          type="button"
          className="ts-btn"
          onClick={(e) => {
            const form = e.currentTarget.form;
            if (!form) return;
            let n = 0;
            for (const [key, value] of suggestions) {
              const el = form.elements.namedItem(key);
              if (
                !form.querySelector('[data-pick="' + key + '"]:checked') ||
                !(el instanceof HTMLInputElement) ||
                el.value
              )
                continue;
              el.value = value;
              el.dispatchEvent(new Event("change", { bubbles: true }));
              if (el.value) n++;
            }
            say("Đã điền " + n + " ô. Hãy kiểm tra trước khi lưu.");
          }}
        >
          Điền các mục đã chọn
        </button>
      )}
      {notice && <p role="status">{notice}</p>}
    </details>
  );
}
