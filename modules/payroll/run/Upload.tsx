import { ReceiveSheet } from "../../../shared/ui/SheetDrop";
import { useRef, useState } from "react";
import {
  maxFile,
  readSheets,
  type Sheet,
} from "../../../shared/data/logic/sheet";

export function Upload({
  onRows,
  valuesOnly = false,
}: {
  onRows: (rows: string[][]) => void;
  valuesOnly?: boolean;
}) {
  const seq = useRef(0);
  const [busy, wait] = useState(false),
    [error, warn] = useState(""),
    [sheets, set] = useState<Sheet[]>([]),
    [index, choose] = useState(0);
  function take(all: Sheet[], i: number) {
    choose(i);
    warn("");
    const rows = all[i]?.rows;
    if (!rows || rows.length < 2 || rows.length > 201) {
      onRows([]);
      warn("Cần tiêu đề và từ 1 đến 200 dòng dữ liệu.");
      return;
    }
    onRows(rows);
  }
  async function load(file: File) {
      const id = ++seq.current;
      wait(true);
      warn("");
      set([]);
      onRows([]);
      try {
        if (file.size > maxFile) throw Error("Tệp vượt 10 MB.");
        const all = await readSheets(
          file.name,
          await file.arrayBuffer(),
          valuesOnly,
        );
        if (id !== seq.current) return;
        if (!all.length) throw Error("Không có trang tính.");
        set(all);
        take(all, 0);
      } catch (e) {
        if (id === seq.current) warn((e as Error).message);
      } finally {
        if (id === seq.current) wait(false);
      }
  }
  return (
    <div className="rk-upload">
      <ReceiveSheet read={load} />
      <label className="rk-field">
        Đọc Excel hoặc CSV
        <input
          type="file"
          accept=".xlsx,.csv,.tsv,.txt"
          onChange={(e) => {
            const file = e.target.files?.[0];
            if (file) void load(file);
            e.target.value = "";
          }}
        />
      </label>
      {sheets.length > 1 && (
        <label className="rk-field">
          Trang tính
          <select value={index} onChange={(e) => take(sheets, +e.target.value)}>
            {sheets.map((s, i) => (
              <option key={i} value={i}>
                {s.name}
              </option>
            ))}
          </select>
        </label>
      )}
      {busy && <p role="status">Đang đọc bảng…</p>}
      {error && <p role="alert">{error}</p>}
    </div>
  );
}
export function clipboard(rows: string[][]) {
  return rows
    .map((r) => r.map((v) => '"' + v.replaceAll('"', '""') + '"').join("\t"))
    .join("\n");
}
