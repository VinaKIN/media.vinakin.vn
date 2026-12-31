import { ReceiveSheet } from "../ui/SheetDrop";
import { useMemo, useState } from "react";
import { demoNow } from "../../lib/group/demo";
import { Dialog, download } from "../../components/crm/SalesUI";
import { useSales } from "../../components/crm/useSales";
import { ensure } from "../../lib/crm/sales-calc";
import { reps } from "../../lib/crm/presentation";
import {
  readSheets,
  parseText,
  writeXlsx,
  type Sheet,
} from "../data/logic/sheet";
import {
  canUpdate,
  columnsOf,
  fileRow,
  guess,
  importKinds,
  leaderOnly,
  maxRows,
  newWords,
  plan,
  recordRun,
  rehearsing,
  tally,
  template,
  type ImportKind,
  type ImportOptions,
  type PlanItem,
} from "../data/logic/import-plan";

const statuses = {
  new: "Thêm mới",
  update: "Cập nhật",
  same: "Bỏ qua",
  dup: "Trùng trong tệp",
  error: "Lỗi",
} as const;
const steps = ["Chọn tệp", "Ghép cột", "Tùy chọn", "Kiểm tra"];
const mapKey = "vk.crm.import.v1.";
export function saveFile(name: string, data: BlobPart, type: string) {
  const a = document.createElement("a"),
    url = URL.createObjectURL(new Blob([data], { type }));
  a.href = url;
  a.download = name;
  a.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}
type Columns = ReturnType<typeof columnsOf>;
function remembered(kind: ImportKind, head: string[], cols: Columns) {
  const map = guess(kind, head, cols);
  try {
    const old = JSON.parse(localStorage.getItem(mapKey + kind) ?? "{}");
    for (const c of cols) {
      const at = head.indexOf(String(old[c.key] ?? ""));
      if (at >= 0 && head[at]) map[c.key] = at;
    }
  } catch {}
  return map;
}
export function ImportWizard({ kind, initialText = "", finish }: {
  kind: ImportKind;
  initialText?: string;
  finish?: (saved: boolean) => void;
}) {
  const m = useSales(),
    shared = kind === "lead" && !!m.db.settings.intake?.manual,
    title = importKinds[kind],
    cols = useMemo(() => columnsOf(kind, m.db.settings), [kind, m.db.settings]);
  const [step, go] = useState(0),
    [name, call] = useState(""),
    [sheets, load] = useState<Sheet[]>([]),
    [sheet, choose] = useState(0),
    [text, write] = useState(initialText),
    [busy, work] = useState(false),
    [map, link] = useState<Record<string, number>>({}),
    [rows, fill] = useState<string[][]>([]),
    [options, set] = useState<ImportOptions>({
      mode: canUpdate(kind) ? "both" : "add",
      match: "phone",
      clear: false,
      loose: false,
      rep: shared ? "" : reps[0],
    }),
    // Words no list has: stop the row, take them, or take them into the list.
    [words, treat] = useState<"stop" | "take" | "add">("stop"),
    [items, check] = useState<PlanItem[]>([]),
    [weight, weigh] = useState(0),
    [done, progress] = useState<number>(),
    [view, filter] = useState<PlanItem["status"] | "">(""),
    [page, turn] = useState(0);
  const head = useMemo(() => sheets[sheet]?.rows[0] ?? [], [sheets, sheet]);
  const count = tally(items);
  if (m.role === "sale" && leaderOnly.includes(kind))
    return (
      <Dialog title={"Nhập " + title}>
        <p>Chỉ QLKD và Giám đốc nhập được {title.toLowerCase()} từ tệp.</p>
      </Dialog>
    );
  function open(found: Sheet[], from: string, at = 0) {
    const page = found[at];
    ensure(
      page?.rows.length > 1,
      "Tệp cần dòng tiêu đề và ít nhất một dòng dữ liệu.",
    );
    ensure(
      page.rows.length - 1 <= maxRows,
      "Tối đa " +
        maxRows.toLocaleString("vi-VN") +
        " dòng một lần. Hãy chia nhỏ tệp.",
    );
    call(from);
    load(found);
    choose(at);
    link(remembered(kind, page.rows[0], cols));
    fill(page.rows.slice(1));
    m.warn("");
    go(1);
  }
  async function take(file: File | undefined) {
    if (!file) return;
    work(true);
    try {
      const found = (
        await readSheets(file.name, await file.arrayBuffer())
      ).filter((s) => s.rows.length);
      open(found, file.name);
    } catch (e) {
      m.warn((e as Error).message);
    } finally {
      work(false);
    }
  }
  // Checked in small batches: a big file must not freeze the page.
  async function verify() {
    const now = m.delta!;
    progress(0);
    try {
      const planned = plan({
        db: m.db,
        role: m.role,
        kind,
        rows,
        map,
        options: { ...options, loose: words !== "stop" },
        today: m.today,
      });
      const work = rehearsing(m.base, now, m.role, planned, demoNow);
      for (;;) {
        const part = work.next();
        if (part.done) {
          check(part.value.items);
          weigh(
            JSON.stringify(part.value.next).length -
              JSON.stringify(now).length +
              planned.length * 20 +
              2000,
          );
          break;
        }
        progress(part.value);
        await new Promise((next) => setTimeout(next));
      }
      turn(0);
      go(3);
    } catch (e) {
      m.warn((e as Error).message);
    } finally {
      progress(undefined);
    }
  }
  const failed = items.filter(
    (x) => x.status === "error" || x.status === "dup",
  );
  function save() {
    const ready = items.filter((x) => x.command);
    ensure(ready.length, "Không có dòng nào để nhập.");
    ensure(m.role !== "dealer", "Không có quyền.");
    ensure(
      m.room(weight),
      "Trình duyệt không còn đủ chỗ cho " +
        ready.length.toLocaleString("vi-VN") +
        " dòng này. Chưa ghi gì. Hãy tải bản sao, chia nhỏ tệp hoặc dọn Thùng rác.",
    );
    const lists =
      words === "add" ? newWords(kind, ready, m.db.settings) : undefined;
    const id = "NH-" + m.next("order").slice(3) + "-" + (m.revision + 1);
    if (
      m.run(
        [
          ...(lists
            ? [{ id: "settings", action: "save" as const, data: { lists } }]
            : []),
          ...ready.map((x) => x.command!),
          recordRun(id, kind, name, items, m.role, demoNow),
        ],
        "Đã nhập " +
          (count.new + count.update) +
          " dòng " +
          title.toLowerCase() +
          (failed.length
            ? ", " + (count.error + count.dup) + " dòng chưa nhập."
            : ".") +
          (kind === "stock"
            ? " Trong 7 ngày có thể hoàn tác bằng phiếu đảo ở "
            : " Trong 7 ngày có thể hoàn tác ở ") +
          (m.leader
            ? "Thiết lập › Nhập dữ liệu."
            : "Nhập khẩu Excel › Lịch sử nhập."),
      )
    ) {
      try {
        localStorage.setItem(
          mapKey + kind,
          JSON.stringify(
            Object.fromEntries(
              Object.entries(map).map(([k, i]) => [k, head[i]]),
            ),
          ),
        );
      } catch {}
      if (finish) finish(true);
      else m.set({ op: "", what: "" }, true);
    }
  }
  const next = [
    () => {
      ensure(text.trim(), "Chọn tệp hoặc dán dữ liệu.");
      open([{ name: "Dán", rows: parseText(text) }], "Dán từ bảng tính");
    },
    () => {
      const missing = cols.filter((c) => c.need && map[c.key] === undefined);
      ensure(
        !missing.length,
        "Chưa ghép: " + missing.map((c) => c.label).join(", ") + ".",
      );
      go(2);
    },
    () => {
      ensure(
        kind !== "stock" || options.reason?.trim(),
        "Nhập lý do điều chỉnh tồn kho.",
      );
      void verify();
    },
    save,
  ][step];
  const shown = items.filter((x) => !view || x.status === view),
    size = 50;
  return (
    <Dialog
      wide
      touched={step > 0}
      title={"Nhập " + title.toLowerCase() + " từ Excel"}
      save={
        step === 3
          ? "Nhập " + (count.new + count.update) + " dòng"
          : step === 2
            ? "Kiểm tra"
            : "Tiếp theo"
      }
      onClose={() => finish ? finish(false) : m.set({ op: "", what: "" }, true)}
      onSave={next}
      bar={
        step > 0 && (
          <button type="button" onClick={() => go(step - 1)}>
            Quay lại
          </button>
        )
      }
    >
      <ol className="im-steps" aria-label="Các bước">
        {steps.map((s, i) => (
          <li key={s} aria-current={i === step ? "step" : undefined}>
            <b>{i + 1}</b> {s}
          </li>
        ))}
      </ol>
      {step === 0 && (
        <>
          <div
            className="im-drop"
            onDragOver={(e) => e.preventDefault()}
            onDrop={(e) => {
              e.preventDefault();
              void take(e.dataTransfer.files[0]);
            }}
          >
            <ReceiveSheet read={take} />
            <label>
              <b>{busy ? "Đang đọc tệp…" : "Kéo tệp vào đây hoặc chọn tệp"}</b>
              <input
                type="file"
                aria-label="Chọn tệp"
                accept=".xlsx,.csv,.txt,.tsv"
                disabled={busy}
                onChange={(e) => void take(e.target.files?.[0])}
              />
            </label>
            <small>
              .xlsx hoặc .csv, tối đa 10 MB, {maxRows.toLocaleString("vi-VN")}{" "}
              dòng. Tệp chỉ đọc trên máy này, không gửi đi đâu.
            </small>
          </div>
          <div className="sx-line">
            {[false, true].map((full) => (
              <button
                key={String(full)}
                type="button"
                onClick={() =>
                  saveFile(
                    "Mau-nhap-" + kind + (full ? "-day-du" : "") + ".xlsx",
                    writeXlsx(template(kind, full, cols)),
                    "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
                  )
                }
              >
                Tải tệp mẫu {full ? "đầy đủ" : "rút gọn"}
              </button>
            ))}
          </div>
          <label className="sx-label">
            Hoặc dán từ bảng tính, gồm cả dòng tiêu đề
            <textarea
              rows={5}
              value={text}
              onChange={(e) => write(e.target.value)}
            />
          </label>
          {(kind === "quote" || kind === "order") && (
            <p>
              Các dòng cùng Số phiếu gộp thành một {title.toLowerCase()} nháp.
              Giá lấy theo chính sách hiện tại, không lấy giá trong tệp.
            </p>
          )}
          {kind === "stock" && (
            <p>
              Ghi số tồn thực đếm được. Hệ thống tạo phiếu điều chỉnh cho phần
              chênh lệch, không ghi đè số tồn.
            </p>
          )}
        </>
      )}
      {step === 1 && (
        <>
          <p>
            {name} · {rows.length.toLocaleString("vi-VN")} dòng dữ liệu
          </p>
          {sheets.length > 1 && (
            <label className="sx-label">
              Trang tính
              <select
                value={sheet}
                onChange={(e) => {
                  try {
                    open(sheets, name, Number(e.target.value));
                  } catch (err) {
                    m.warn((err as Error).message);
                  }
                }}
              >
                {sheets.map((s, i) => (
                  <option key={i} value={i}>
                    {s.name}
                  </option>
                ))}
              </select>
            </label>
          )}
          <div className="scroll">
            <table className="im-map">
              <thead>
                <tr>
                  <th>Trường trong CRM</th>
                  <th>Cột trong tệp</th>
                  <th>Ví dụ</th>
                </tr>
              </thead>
              <tbody>
                {cols.map((c) => (
                  <tr key={c.key}>
                    <td>
                      {c.label}
                      {c.need ? " *" : c.asked ? " * khi thêm mới" : ""}
                    </td>
                    <td>
                      <select
                        aria-label={"Cột cho " + c.label}
                        value={map[c.key] ?? ""}
                        onChange={(e) => {
                          const { [c.key]: _old, ...rest } = map;
                          void _old;
                          link(
                            e.target.value === ""
                              ? rest
                              : { ...rest, [c.key]: Number(e.target.value) },
                          );
                        }}
                      >
                        <option value="">Không nhập</option>
                        {head.map((h, i) => (
                          <option key={i} value={i}>
                            {h || "Cột " + (i + 1)}
                          </option>
                        ))}
                      </select>
                    </td>
                    <td>
                      {map[c.key] === undefined
                        ? "—"
                        : (rows.find((r) => r[map[c.key]])?.[map[c.key]] ??
                          "—")}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </>
      )}
      {step === 2 && (
        <div className="sx-fields">
          {canUpdate(kind) ? (
            <label>
              Cách nhập
              <select
                value={options.mode}
                onChange={(e) =>
                  set({
                    ...options,
                    mode: e.target.value as ImportOptions["mode"],
                  })
                }
              >
                <option value="both">Thêm mới và cập nhật</option>
                <option value="add">Chỉ thêm mới, bỏ qua hồ sơ đã có</option>
                <option value="update">Chỉ cập nhật hồ sơ đã có</option>
              </select>
            </label>
          ) : (
            <p>
              {kind === "stock"
                ? "Mỗi mã và kho tạo một phiếu điều chỉnh."
                : "Loại này chỉ thêm mới ở trạng thái nháp hoặc đang mở."}
            </p>
          )}
          {(kind === "customer" || kind === "lead") &&
            options.mode !== "add" && (
              <label>
                Nhận ra hồ sơ cũ theo
                <select
                  value={options.match}
                  onChange={(e) =>
                    set({
                      ...options,
                      match: e.target.value as ImportOptions["match"],
                    })
                  }
                >
                  <option value="phone">Điện thoại</option>
                  {kind === "customer" && (
                    <option value="taxId">Mã số thuế</option>
                  )}
                  {kind === "customer" && (
                    <option value="id">Chỉ mã khách</option>
                  )}
                </select>
              </label>
            )}
          {m.leader && ["customer", "lead", "deal"].includes(kind) && (
            <label>
              Phụ trách khi tệp để trống
              <select
                value={options.rep}
                onChange={(e) => set({ ...options, rep: e.target.value })}
              >
                {shared && <option value="">Chia theo Thiết lập</option>}
                {reps.map((x) => (
                  <option key={x}>{x}</option>
                ))}
              </select>
            </label>
          )}
          {kind === "stock" && (
            <label>
              Lý do điều chỉnh *
              <input
                maxLength={500}
                value={options.reason ?? ""}
                placeholder="Ví dụ: kiểm kê cuối tháng"
                onChange={(e) => set({ ...options, reason: e.target.value })}
              />
            </label>
          )}
          {["customer", "lead", "deal"].includes(kind) &&
            options.mode !== "update" && (
              <label>
                Nguồn khi tệp để trống
                <select
                  value={options.source ?? ""}
                  onChange={(e) => set({ ...options, source: e.target.value })}
                >
                  <option value="">Để trống</option>
                  {m.choices("source").map((x) => (
                    <option key={x}>{x}</option>
                  ))}
                </select>
              </label>
            )}
          {kind === "customer" && options.mode !== "update" && (
            <fieldset className="sx-line">
              <legend>Thẻ gắn cho khách thêm mới</legend>
              {m.choices("tag").map((x) => (
                <label key={x}>
                  <span>
                    <input
                      type="checkbox"
                      checked={!!options.tags?.includes(x)}
                      onChange={(e) =>
                        set({
                          ...options,
                          tags: e.target.checked
                            ? [...(options.tags ?? []), x]
                            : options.tags?.filter((y) => y !== x),
                        })
                      }
                    />{" "}
                    {x}
                  </span>
                </label>
              ))}
            </fieldset>
          )}
          {canUpdate(kind) && options.mode !== "add" && (
            <label>
              <input
                type="checkbox"
                checked={options.clear}
                onChange={(e) => set({ ...options, clear: e.target.checked })}
              />
              Ô trống trong tệp thì xóa giá trị cũ
            </label>
          )}
          {cols.some((c) => c.pick) && (
            <label>
              Giá trị ngoài danh mục
              <select
                value={words}
                onChange={(e) => treat(e.target.value as typeof words)}
              >
                <option value="stop">Báo lỗi dòng đó</option>
                {m.leader && (
                  <option value="add">Nhập và thêm vào danh mục</option>
                )}
                <option value="take">Nhập, không thêm vào danh mục</option>
              </select>
            </label>
          )}
          {done !== undefined && (
            <p role="status">
              Đang kiểm tra {done.toLocaleString("vi-VN")} /{" "}
              {rows.length.toLocaleString("vi-VN")} dòng…
            </p>
          )}
        </div>
      )}
      {step === 3 && (
        <>
          <div className="sx-tabs" role="group" aria-label="Lọc kết quả">
            <button
              type="button"
              aria-pressed={!view}
              onClick={() => (filter(""), turn(0))}
            >
              Tất cả {rows.length}
            </button>
            {(Object.keys(statuses) as PlanItem["status"][]).map((s) => (
              <button
                key={s}
                type="button"
                aria-pressed={view === s}
                onClick={() => (filter(s), turn(0))}
              >
                {statuses[s]} {count[s]}
              </button>
            ))}
          </div>
          {!!failed.length && (
            <div className="sx-line">
              <p>
                Sửa ngay các ô bên dưới rồi bấm Kiểm tra lại, hoặc tải các dòng
                lỗi về sửa sau. Dòng lỗi không được nhập.
              </p>
              <button
                type="button"
                disabled={done !== undefined}
                onClick={() => void verify()}
              >
                {done === undefined ? "Kiểm tra lại" : "Đang kiểm tra…"}
              </button>
              <button
                type="button"
                onClick={() =>
                  download("Dong-loi-" + kind, [
                    [...head, "Lý do"],
                    ...failed.flatMap((x) =>
                      x.at.map((i) => [
                        ...head.map((_, k) => rows[i][k] ?? ""),
                        x.reason,
                      ]),
                    ),
                  ])
                }
              >
                Tải dòng lỗi
              </button>
            </div>
          )}
          <div className="im-list">
            {shown.slice(page * size, (page + 1) * size).map((x) => (
              <div key={x.at[0]} className={"im-row " + x.status}>
                <div className="section-title">
                  <b>
                    Dòng {x.at.map(fileRow).join(", ")} · {x.title}
                  </b>
                  <span className="im-tag">{statuses[x.status]}</span>
                </div>
                {x.reason && (
                  <p className={x.status === "error" ? "red" : ""}>
                    {x.reason}
                  </p>
                )}
                {x.changes.map((c) => (
                  <small key={c}>{c}</small>
                ))}
                {x.status === "error" &&
                  x.at.map((i) => (
                    <div className="im-fix" key={i}>
                      {cols
                        .filter((c) => map[c.key] !== undefined)
                        .map((c) => (
                          <label key={c.key}>
                            {c.label}
                            <input
                              value={rows[i][map[c.key]] ?? ""}
                              onChange={(e) =>
                                fill(
                                  rows.map((r, k) => {
                                    if (k !== i) return r;
                                    const copy = [...r];
                                    copy[map[c.key]] = e.target.value;
                                    return Array.from(copy, (v) => v ?? "");
                                  }),
                                )
                              }
                            />
                          </label>
                        ))}
                    </div>
                  ))}
              </div>
            ))}
            {!shown.length && <p>Không có dòng nào.</p>}
          </div>
          {shown.length > size && (
            <div className="sx-line">
              <button
                type="button"
                disabled={!page}
                onClick={() => turn(page - 1)}
              >
                Trang trước
              </button>
              <span>
                {page + 1} / {Math.ceil(shown.length / size)}
              </span>
              <button
                type="button"
                disabled={(page + 1) * size >= shown.length}
                onClick={() => turn(page + 1)}
              >
                Trang sau
              </button>
            </div>
          )}
        </>
      )}
    </Dialog>
  );
}
export function importKind(v: string | undefined): ImportKind {
  return v && Object.hasOwn(importKinds, v) ? (v as ImportKind) : "customer";
}
