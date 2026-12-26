import { useRef, useState } from "react";
import {
  Download,
  FileSpreadsheet,
  FolderKanban,
  History,
  Upload,
  ClipboardList,
  FileCheck2,
} from "lucide-react";
import { readSheets, writeXlsx, type Sheet, maxFile } from "@/shared/data/logic/sheet";
import {
  templates,
  sources,
  fields,
  heading,
  mandatory,
  sourceKeys,
  defaults,
  permitted,
  mapHeaders,
  identify,
  toRows,
  exportRecords,
  expandRoster,
  type Source,
} from "./logic/workbook";
import { previewBatch } from "./logic/commands";
import { vietnam } from "./logic/calendar";
import { type Review } from "./logic/batches";
import type { ImportInput, ImportMode } from "./types";
import { Drawer, Grid, useHr } from "./ui";

function write(name: string, sheets: Sheet[]) {
  const safe = sheets.map((s) => ({
    ...s,
    rows: s.rows.map((row) => row.map((x) => (/^\s*[=+@-]/.test(x) ? "'" + x : x))),
  }));
  const a = document.createElement("a");
  a.href = URL.createObjectURL(
    new Blob([writeXlsx(safe)], {
      type: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
    }),
  );
  a.download = name + ".xlsx";
  a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 2000);
}
export function downloadTemplate(today: string, source?: Source) {
  write(source ? "VinaKIN_" + source : "VinaKIN_HR_Master", templates(today, source ? [source] : sourceKeys));
}
export function download(name: string, rows: string[][]) {
  write(name, [{ name: "VinaKIN", rows }]);
}

export function ExcelTools({ compact = false }: { compact?: boolean }) {
  const { show, page, role } = useHr();
  return (
    <div className="hx-tools">
      {!compact && (
        <button onClick={() => show({ type: "projects" })}>
          <FolderKanban size={16} />
          Công trình
        </button>
      )}
      <button className="hx-excel" aria-label="Nhập Excel" onClick={() => show({ type: "import" })}>
        <FileSpreadsheet size={16} />
        {compact ? "Excel" : "Nhập Excel"}
      </button>
      {!compact &&
        ["home", "logs", "summary", "detail", "reports"].includes(page) &&
        role !== "accountant" && (
          <button onClick={() => show({ type: "reconcile" })}>
            <FileCheck2 size={16} />
            Đối chiếu
          </button>
        )}
    </div>
  );
}
export function BatchHistory() {
  const { db, me, show, role, save, time } = useHr();
  const [confirm, set] = useState("");
  const list = (db.batches ?? []).filter((b) => b.actor === me.id || role === "hr" || role === "director");
  return (
    <Drawer wide title="Lịch sử nhập Excel">
      <div className="h-note">
        Hoàn tác trong 7 ngày cho lô gần nhất của bạn nếu chưa phát sinh thay đổi. Giữ nguyên nhật ký và mốc
        chấm công.
      </div>
      {confirm && (
        <div className="h-warn h-row">
          Khôi phục dữ liệu ngay trước lô này?
          <button type="button" onClick={() => set("")}>
            Hủy
          </button>
          <button
            type="button"
            className="h-main"
            onClick={() => void save({ action: "undoUpload", id: confirm }, "Đã hoàn tác lô nhập.")}
          >
            Xác nhận hoàn tác
          </button>
        </div>
      )}
      <Grid
        heads={["Mã lô", "Thời gian", "Người nhập", "Kết quả", "Trạng thái"]}
        rows={list.map((b) => [
          b.id.slice(0, 8),
          vietnam(b.at).replace("T", " "),
          b.actor,
          <div key={b.id}>
            {b.counts.map((v) => (
              <p key={v}>{v}</p>
            ))}
          </div>,
          b.undone ? (
            "Đã hoàn tác"
          ) : b.actor === me.id && db.rev === b.rev && Date.parse(time) - Date.parse(b.at) <= 7 * 86400000 ? (
            <button type="button" onClick={() => set(b.id)}>
              Hoàn tác
            </button>
          ) : (
            "Đã ghi"
          ),
        ])}
      />
      <button type="button" onClick={() => show({ type: "import" })}>
        Nhập tệp khác
      </button>
    </Drawer>
  );
}
type Choice = {
  original?: Sheet;
  header?: number;
  sheet: Sheet;
  kind: Source;
  map: Record<string, number>;
  enabled: boolean;
};
const choice = (sheet: Sheet, kind: Source, enabled = true): Choice => ({
  sheet,
  kind,
  enabled,
  map: mapHeaders(kind, sheet.rows[0] ?? []),
});
export function ImportWizard3Step() {
  const { db, me, time, today, role, page, save, notice, show, rows, overlay } = useHr();
  const allowed = sourceKeys.filter((k) => permitted(k, role)),
    initial = page === "otYear" ? "OT_DAU_KY" : defaults[page];
  const [source, setSource] = useState<Source>(
    allowed.find((s) => s === overlay?.id) ?? (allowed.includes(initial) ? initial : "DOI_CHIEU"),
  );
  const [choices, setChoices] = useState<Choice[]>([]),
    [index, select] = useState(0),
    [paste, text] = useState(""),
    [step, move] = useState(1);
  const [mode, setMode] = useState<ImportMode>("both"),
    [result, review] = useState<Review[]>([]),
    [errorsOnly, filter] = useState(false);
  const [reading, read] = useState(false),
    [input, ready] = useState<ImportInput>();
  const file = useRef<HTMLInputElement>(null);
  const current = choices[index],
    enabled = choices.filter((v) => v.enabled);
  const errors = result.filter((r) => r.type === "Lỗi");
  const added = result.filter((r) => r.type === "Thêm").length,
    changed = result.filter((r) => r.type === "Sửa").length;
  const key = (x: Choice) => "vk.hr.columns." + x.kind;
  function remember(x: Choice) {
    try {
      const value = JSON.parse(localStorage.getItem(key(x)) || "null");
      if (value && JSON.stringify(value.header) === JSON.stringify(x.sheet.rows[0]))
        return { ...x, map: value.map };
    } catch {}
    return x;
  }
  function chooseHeader(original: Sheet, header: number, kind?: Source) {
    const sheet = expandRoster({ ...original, rows: original.rows.slice(header) });
    return { ...remember(choice(sheet, kind ?? identify(sheet, source))), original, header };
  }
  async function load(data: File) {
    read(true);
    setChoices([]);
    select(0);
    notice("");
    try {
      if (data.size > maxFile) throw Error("Tệp vượt 10 MB.");
      const sheets = (await readSheets(data.name, await data.arrayBuffer())).filter(
        (s) => !/^HUONG_DAN$/i.test(s.name) && s.rows.length > 1,
      );
      if (!sheets.length) throw Error("Chưa có dòng dữ liệu dưới tiêu đề.");
      const items = sheets.map((s) => {
        let header = 0;
        try {
          const saved = JSON.parse(localStorage.getItem("vk.hr.header." + s.name) || "null");
          if (
            saved &&
            saved.index >= 0 &&
            saved.index < s.rows.length - 1 &&
            JSON.stringify(saved.labels) === JSON.stringify(s.rows[saved.index])
          )
            header = saved.index;
        } catch {}
        return chooseHeader(s, header);
      });
      setChoices(items);
      text("");
    } catch (e) {
      notice(
        e instanceof Error && e.message.length < 150
          ? e.message
          : "Không đọc được tệp. Kiểm tra định dạng và dung lượng.",
      );
    } finally {
      read(false);
    }
  }
  function revise(c: Choice) {
    setChoices(choices.map((v, i) => (i === index ? c : v)));
  }
  function check() {
    try {
      for (const x of enabled) {
        const missing = mandatory(x.kind).filter((k) => !(x.map[k] >= 0));
        if (missing.length)
          throw Error(sources[x.kind] + " · Cần ghép " + missing.map((k) => heading(x.kind, k)).join(", "));
      }
      const data = {
        rows: enabled.flatMap((x) => toRows(x.kind, x.sheet.rows, x.map)),
        version: db.rev,
        mode,
      };
      const output = previewBatch(db, data, { actor: me.id, at: time, op: "preview", rev: db.rev });
      ready(data);
      review(output);
      move(3);
      filter(false);
      notice("");
    } catch (e) {
      notice(e instanceof Error ? e.message : "Kiểm tra lại các trang đã chọn.");
    }
  }
  function submit() {
    if (reading) return;
    if (step === 1) {
      if (!enabled.length) return notice("Hãy chọn tệp hoặc dán bảng và chọn ít nhất một trang.");
      move(2);
      select(choices.findIndex((x) => x.enabled));
      notice("");
      return;
    }
    if (step === 2) return check();
    if (!input || errors.length) return notice("Sửa hết lỗi trước khi ghi. Chưa có dòng nào được nhập.");
    if (!added && !changed) return notice("Không có dữ liệu thay đổi. Không ghi thêm bản sao.");
    void save({ action: "upload", input }, "Đã nhập Excel · Thêm " + added + " · Sửa " + changed).then(
      (next) => {
        if (next)
          for (const x of enabled)
            try {
              if (x.original)
                localStorage.setItem(
                  "vk.hr.header." + x.original.name,
                  JSON.stringify({ index: x.header, labels: x.original.rows[x.header ?? 0] }),
                );
              localStorage.setItem(key(x), JSON.stringify({ header: x.sheet.rows[0], map: x.map }));
            } catch {}
      },
    );
  }
  const edit = (row: Review["row"]) => {
    const at = choices.findIndex(
      (c) =>
        c.kind === row.sheet &&
        c.enabled &&
        JSON.stringify(toRows(c.kind, c.sheet.rows, c.map).find((r) => r.line === row.line)?.values) ===
          JSON.stringify(row.values),
    );
    if (at >= 0) select(at);
    move(2);
    notice("Sửa dòng " + row.line + " trong bảng bên dưới rồi kiểm tra lại.");
  };
  const options = allowed.map((k) => (
    <option key={k} value={k}>
      {sources[k]}
    </option>
  ));
  return (
    <Drawer
      wide
      title="Nhập Excel · Nhân sự"
      submit={
        step === 1
          ? "Ghép trường"
          : step === 2
            ? "Kiểm tra dữ liệu"
            : "Ghi " +
              added +
              " mới · " +
              changed +
              " sửa · " +
              (result.length - added - changed - errors.length) +
              " bỏ qua"
      }
      onSubmit={submit}
    >
      <div className="hx-steps">
        {["Chọn dữ liệu", "Ghép cột", "Kiểm tra"].map((s, i) => (
          <button
            key={s}
            type="button"
            disabled={step < i + 1}
            aria-current={step === i + 1 ? "step" : undefined}
            onClick={() => {
              move(i + 1);
              notice("");
            }}
          >
            {i + 1}. {s}
          </button>
        ))}
      </div>
      {step === 1 && (
        <>
          <div className="h-row">
            <label>
              Nguồn dữ liệu
              <select value={source} onChange={(e) => setSource(e.target.value as Source)}>
                {options}
              </select>
            </label>
            <button type="button" onClick={() => show({ type: "batches" })}>
              <History size={16} />
              Lịch sử nhập
            </button>
          </div>
          <div className="h-wrap">
            <button type="button" onClick={() => write(source, templates(today, [source]))}>
              <Download size={15} />
              Tải mẫu Excel
            </button>
            <button type="button" onClick={() => write("VinaKIN_HR_Master", templates(today))}>
              Tải mẫu tổng hợp
            </button>
            <button
              type="button"
              onClick={() =>
                write(source + "_nguon", [
                  { name: source, rows: exportRecords(source, db, rows, me.id, role, today) },
                ])
              }
            >
              Xuất dữ liệu nguồn
            </button>
          </div>
          <p className="h-note">
            Chỉ dùng dữ liệu giả. Mỗi lô tối đa 10 MB, 2.000 dòng. Mốc từ Excel dùng để đối chiếu. Xuất bảng
            công chính thức ở kỳ đã khóa.
          </p>
          <div
            className="h-drop"
            onDragOver={(e) => e.preventDefault()}
            onDrop={(e) => {
              e.preventDefault();
              if (!reading && e.dataTransfer.files[0]) void load(e.dataTransfer.files[0]);
            }}
          >
            <Upload size={24} />
            <b>Thả tệp Excel vào đây</b>
            <button type="button" disabled={reading} onClick={() => file.current?.click()}>
              Chọn tệp .xlsx, .csv, .tsv
            </button>
            <input
              type="file"
              hidden
              ref={file}
              accept=".xlsx,.csv,.tsv"
              aria-label="Tệp dữ liệu"
              onChange={(e) => {
                const f = e.currentTarget.files?.[0];
                if (f) void load(f);
                e.currentTarget.value = "";
              }}
            />
          </div>
          <details>
            <summary>Dán bảng từ Excel</summary>
            <textarea
              rows={4}
              aria-label="Dán dữ liệu"
              placeholder="Dán cả hàng tiêu đề…"
              value={paste}
              onChange={(e) => text(e.target.value)}
            />
            <button
              type="button"
              disabled={!paste || reading}
              onClick={() => void load(new File([paste], "bang.tsv"))}
            >
              <ClipboardList size={16} />
              Đọc bảng đã dán
            </button>
          </details>
          {reading && <p role="status">Đang đọc tệp…</p>}
          {choices.map((c, i) => (
            <label key={i} className="h-check">
              <input
                type="checkbox"
                checked={c.enabled}
                onChange={() =>
                  setChoices(choices.map((v, j) => (i === j ? { ...v, enabled: !v.enabled } : v)))
                }
              />
              {c.sheet.name} · {c.sheet.rows.length - 1} dòng → {sources[c.kind]}
              {!allowed.includes(c.kind) && " · Không có quyền"}
            </label>
          ))}
        </>
      )}
      {step === 2 && current && (
        <>
          <div className="h-fields">
            <label>
              Trang tính
              <select value={index} onChange={(e) => select(+e.target.value)}>
                {choices.map(
                  (c, i) =>
                    c.enabled && (
                      <option key={i} value={i}>
                        {c.sheet.name} · {sources[c.kind]}
                      </option>
                    ),
                )}
              </select>
            </label>
            <label>
              Nhập vào
              <select
                value={current.kind}
                onChange={(e) =>
                  revise({ ...current, ...remember(choice(current.sheet, e.target.value as Source)) })
                }
              >
                {!allowed.includes(current.kind) && <option value={current.kind}>Không có quyền</option>}
                {options}
              </select>
            </label>
            <label>
              Chế độ cho cả lô
              <select value={mode} onChange={(e) => setMode(e.target.value as ImportMode)}>
                <option value="both">Thêm và cập nhật</option>
                <option value="create">Chỉ thêm mới</option>
                <option value="update">Chỉ cập nhật</option>
              </select>
            </label>
            {current.original && (
              <label>
                Dòng tiêu đề
                <select
                  value={current.header ?? 0}
                  onChange={(e) => revise(chooseHeader(current.original!, +e.target.value, current.kind))}
                >
                  {current.original.rows
                    .slice(0, -1)
                    .slice(0, 100)
                    .map((row, i) => (
                      <option key={i} value={i}>
                        {i + 1} · {row.slice(0, 2).join(" · ").slice(0, 54)}
                      </option>
                    ))}
                </select>
              </label>
            )}
            <button
              type="button"
              onClick={() => revise({ ...current, ...choice(current.sheet, current.kind) })}
            >
              Tự động ghép lại
            </button>
          </div>
          <p className="h-note">
            Kiểm tra tất cả {enabled.length} trang đã chọn. Giữ mã dạng văn bản. Đơn nhập chỉ lưu nháp của
            người lập. Ô tùy chọn để trống giữ dữ liệu cũ.
          </p>
          <div className="h-fields">
            {fields(current.kind).map((k) => (
              <label key={k}>
                {heading(current.kind, k)}
                {mandatory(current.kind).includes(k) ? " *" : ""}
                <select
                  value={current.map[k] ?? -1}
                  onChange={(e) => revise({ ...current, map: { ...current.map, [k]: +e.target.value } })}
                >
                  <option value={-1}>Chưa ghép</option>
                  {current.sheet.rows[0].map((h, i) => (
                    <option key={i} value={i}>
                      {h || "Cột " + (i + 1)}
                    </option>
                  ))}
                </select>
                {current.map[k] >= 0 && (
                  <small>
                    {current.sheet.rows
                      .slice(1, 4)
                      .map((row) => row[current.map[k]] || "—")
                      .join(" · ")}
                  </small>
                )}
              </label>
            ))}
          </div>
          <b>Sửa dữ liệu trong bản xem trước</b>
          <Grid
            key={index}
            heads={["Dòng", ...current.sheet.rows[0]]}
            rows={current.sheet.rows.slice(1).map((line, i) => [
              i + 2,
              ...current.sheet.rows[0].map((h, j) => (
                <input
                  className="hx-cell"
                  aria-label={h + " dòng " + (i + 2)}
                  key={j}
                  value={line[j] ?? ""}
                  onChange={(e) => {
                    const next = current.sheet.rows.slice();
                    next[i + 1] = line.slice();
                    next[i + 1][j] = e.target.value;
                    revise({ ...current, sheet: { ...current.sheet, rows: next } });
                  }}
                />
              )),
            ])}
          />
        </>
      )}
      {step === 3 && (
        <>
          <div className="h-wrap">
            <b>Thêm {added}</b> · Sửa {changed} · Bỏ qua {result.length - added - changed - errors.length} ·
            Lỗi {errors.length}
          </div>
          {errors.length > 0 && (
            <div className="h-warn h-row">
              Chưa ghi dữ liệu
              <button type="button" onClick={() => filter(!errorsOnly)}>
                {errorsOnly ? "Tất cả" : "Chỉ lỗi"}
              </button>
              <button
                type="button"
                onClick={() =>
                  write(
                    "VinaKIN_HR_loi",
                    sourceKeys
                      .filter((k) => errors.some((r) => r.row.sheet === k))
                      .map((k) => ({
                        name: k,
                        rows: [
                          [...fields(k).map((f) => heading(k, f)), "Dòng", "Lý do lỗi"],
                          ...errors
                            .filter((r) => r.row.sheet === k)
                            .map((r) => [
                              ...fields(k).map((f) => r.row.values[f] ?? ""),
                              String(r.row.line),
                              r.info,
                            ]),
                        ],
                      })),
                  )
                }
              >
                Tải lỗi Excel
              </button>
            </div>
          )}
          <Grid
            key={String(errorsOnly)}
            heads={["Trang", "Dòng", "Xử lý", "Chi tiết"]}
            rows={(errorsOnly ? errors : result).map(({ row, type, info }) => [
              row.sheet,
              <button type="button" key={row.line} onClick={() => edit(row)}>
                {row.line} · Sửa
              </button>,
              type,
              <span className="hx-msg" key="info">
                {info}
              </span>,
            ])}
          />
          <small>
            Hoàn tác lô mới nhất trong 7 ngày khi chưa có thay đổi tiếp theo. Dữ liệu gốc chấm công, thiết bị
            và quyền duyệt được giữ nguyên.
          </small>
        </>
      )}
    </Drawer>
  );
}
