import { useState, type ChangeEvent } from "react";
import {
  Download,
  Upload,
  FileSpreadsheet,
  Check,
  ArrowRight,
} from "lucide-react";
import {
  readSheets,
  writeXlsx,
  maxFile,
  type Sheet,
} from "../../shared/data/logic/sheet";
import {
  type Pack,
  type Source,
  sourceLabels,
  samplePack,
  type Scenario,
  cycleFrom,
  corrections,
  formatCash,
  signCash,
} from "./logic/scenario";
import {
  sourceIds,
  sourceBook,
  combine,
  prepare,
  detect,
  guess,
  fieldLabels,
  importPack,
} from "./logic/exchange";
import { comparisonSheet, parseComparison, compare } from "./run/comparison";
import { Panel } from "./Panels";

function output(name: string, sheets: Sheet[]) {
  const url = URL.createObjectURL(
    new Blob([writeXlsx(sheets)], {
      type: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
    }),
  );
  const a = document.createElement("a");
  a.href = url;
  a.download = name + ".xlsx";
  a.click();
  setTimeout(() => URL.revokeObjectURL(url), 15000);
}
const message = (err: unknown) =>
  err instanceof Error && err.name === "Error"
    ? err.message
    : "Tệp không đúng cấu trúc. Kiểm tra mẫu và thử lại.";
async function load(file: File) {
  if (file.size > maxFile) throw Error("Tệp quá 10 MB.");
  const sheets = await readSheets(file.name, await file.arrayBuffer());
  if (
    !sheets.length ||
    sheets.some(
      (s) =>
        s.rows.length < 2 ||
        s.rows.length > 501 ||
        s.rows.some((row) => row.length > 45),
    )
  )
    throw Error("Cần tiêu đề, 1–500 dòng và tối đa 45 cột mỗi trang.");
  return sheets;
}
export function Exchange({
  pack,
  apply,
  close,
}: {
  pack: Pack;
  apply: (n: Pack) => void;
  close: () => void;
}) {
  const [sheets, set] = useState<Sheet[]>([]),
    [index, pick] = useState(0),
    [kind, source] = useState<Source>("time"),
    [mapping, map] = useState<number[]>([]),
    [error, report] = useState(""),
    [busy, wait] = useState(false),
    [drop, hover] = useState(false),
    [checked, lock] = useState(false),
    [pending, confirm] = useState<Pack>(),
    [all, together] = useState(false);
  const sheet = sheets[index],
    rows = sheet?.rows;
  function select(next: Sheet[], i: number, key?: Source) {
    const k = key ?? guess(next[i].rows[0]);
    pick(i);
    source(k);
    map(detect(next[i].rows[0], k));
    lock(false);
    report("");
    confirm(undefined);
    together(false);
  }
  async function upload(file?: File) {
    if (!file || busy) return;
    wait(true);
    report("");
    set([]);
    confirm(undefined);
    try {
      const next = await load(file);
      set(next);
      select(next, 0);
    } catch (e) {
      report(message(e));
    } finally {
      wait(false);
    }
  }
  let issues = new Map<number, string>(),
    notice = "";
  if (rows)
    try {
      issues = prepare(rows, kind, mapping, checked).issues;
    } catch (e) {
      notice = message(e);
    }
  const allowed = sheets.length === sourceIds.length;
  function stage() {
    try {
      const next = all
        ? importPack(sheets)
        : combine(pack, kind, rows, mapping, checked);
      report("");
      confirm(next);
    } catch (e) {
      report(message(e));
    }
  }
  return (
    <Panel
      wide
      title="Nhập dữ liệu thử"
      close={close}
      footer={
        <>
          {error && <span role="alert">{error}</span>}
          <button onClick={close}>Hủy bỏ</button>
          <button
            className="p-primary"
            disabled={!rows || busy || (!all && (!!issues.size || !!notice))}
            onClick={stage}
          >
            Xem trước
            <ArrowRight />
          </button>
        </>
      }
    >
      <div className="pa-stack">
        <div className="pa-between">
          <b>Chỉ dùng dữ liệu mẫu · Kỳ 12/2026</b>
          <button onClick={() => output("nguon-mau", sourceBook(samplePack()))}>
            <Download />
            Tải mẫu 5 trang
          </button>
        </div>
        <label
          className={"pa-drop" + (drop ? " is-over" : "")}
          onDragOver={(e) => {
            e.preventDefault();
            hover(true);
          }}
          onDragLeave={() => hover(false)}
          onDrop={(e) => {
            e.preventDefault();
            hover(false);
            void upload(e.dataTransfer.files[0]);
          }}
        >
          <Upload />
          {busy ? "Đang kiểm tra…" : "Kéo tệp vào đây hoặc chọn Excel, CSV"}
          <input
            aria-label="Chọn tệp dữ liệu"
            disabled={busy}
            type="file"
            accept=".xlsx,.csv,.tsv,.txt"
            onChange={(e) => {
              void upload(e.target.files?.[0]);
              e.target.value = "";
            }}
          />
        </label>
        {rows && (
          <>
            <div className="pa-between">
              <label>
                Trang tính{" "}
                <select
                  value={index}
                  onChange={(e) => select(sheets, +e.target.value)}
                >
                  {sheets.map((s, i) => (
                    <option value={i} key={i}>
                      {s.name}
                    </option>
                  ))}
                </select>
              </label>
              <label>
                Nguồn{" "}
                <select
                  value={kind}
                  onChange={(e) =>
                    select(sheets, index, e.target.value as Source)
                  }
                >
                  {sourceIds.map((k) => (
                    <option value={k} key={k}>
                      {sourceLabels[k]}
                    </option>
                  ))}
                </select>
              </label>
            </div>
            {allowed && (
              <label className="p-check">
                <input
                  type="checkbox"
                  checked={all}
                  onChange={(e) => together(e.target.checked)}
                />
                Nạp đồng thời 5 trang theo tiêu đề mẫu
              </label>
            )}
            {!all && (
              <details open={mapping.includes(-1)}>
                <summary>
                  Ghép cột · {mapping.filter((x) => x !== -1).length}/
                  {mapping.length}
                </summary>
                <div className="pa-map">
                  {fieldLabels(kind).map((k, i) => (
                    <label key={k}>
                      {k}
                      <select
                        value={mapping[i]}
                        onChange={(e) =>
                          map(
                            mapping.map((m, j) =>
                              i === j ? +e.target.value : m,
                            ),
                          )
                        }
                      >
                        <option value="-1">Chưa ghép</option>
                        {rows[0].map((n, j) => (
                          <option key={j} value={j}>
                            {n}
                          </option>
                        ))}
                      </select>
                    </label>
                  ))}
                </div>
              </details>
            )}
            {kind === "time" && !all && mapping.at(-1) === -1 && (
              <label className="p-check">
                <input
                  type="checkbox"
                  checked={checked}
                  onChange={(e) => lock(e.target.checked)}
                />
                Đã kiểm tra lô bàn giao công mẫu được khóa
              </label>
            )}
            <b role="status">
              {notice ||
                rows.length -
                  1 +
                  " dòng · " +
                  issues.size +
                  " dòng cần sửa trên trang này"}
            </b>
            <div className="pa-grid-scroll">
              <table>
                <thead>
                  <tr>
                    <th>Dòng</th>
                    {rows[0].map((h, i) => (
                      <th key={i}>{h}</th>
                    ))}
                    <th>Kiểm tra</th>
                  </tr>
                </thead>
                <tbody>
                  {rows.slice(1).map((r, i) => (
                    <tr key={i} data-bad={issues.has(i + 1)}>
                      <td>{i + 2}</td>
                      {rows[0].map((h, j) => (
                        <td key={j}>
                          <input
                            value={r[j] ?? ""}
                            maxLength={120}
                            aria-label={h + " dòng " + (i + 2)}
                            onChange={(e) => {
                              const next = structuredClone(sheets);
                              next[index].rows[i + 1][j] = e.target.value;
                              set(next);
                              report("");
                            }}
                          />
                        </td>
                      ))}
                      <td>{issues.get(i + 1) ?? "Hợp lệ"}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </>
        )}
        {pending && (
          <Panel
            compact
            title="Dùng dữ liệu vừa kiểm tra?"
            close={() => confirm(undefined)}
            footer={
              <>
                <button onClick={() => confirm(undefined)}>Quay lại</button>
                <button className="p-primary" onClick={() => apply(pending)}>
                  <Check />
                  Dùng để mô phỏng
                </button>
              </>
            }
          >
            <p>
              {all
                ? "Thay 5 nguồn"
                : sourceLabels[kind] +
                  " · " +
                  pending[kind].length +
                  " dòng"}{" "}
              cho {pending.staff.length} hồ sơ thử. Chỉ áp dụng trong lần mở
              này. Kỳ lương và dữ liệu gốc giữ nguyên.
            </p>
          </Panel>
        )}
      </div>
    </Panel>
  );
}
export function Accounting({
  view,
  admin,
  masked,
}: {
  view: Scenario;
  admin: boolean;
  masked: boolean;
}) {
  const [rows, set] = useState<string[][]>(),
    [error, report] = useState(""),
    [busy, wait] = useState(false);
  const cycle = view.valid ? cycleFrom(view) : undefined;
  async function upload(e: ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    e.target.value = "";
    if (!file || !admin) return;
    wait(true);
    report("");
    set(undefined);
    try {
      const sheets = await load(file);
      set(sheets[0].rows);
    } catch (e) {
      report(message(e));
    } finally {
      wait(false);
    }
  }
  if (!cycle)
    return <p role="alert">Cần xử lý lỗi hồ sơ và công trước khi so sánh.</p>;
  let gaps: ReturnType<typeof compare> | undefined,
    issue = error;
  if (rows)
    try {
      gaps = compare(cycle, parseComparison(rows, cycle));
    } catch (e) {
      issue = message(e);
    }
  return (
    <div className="pa-stack">
      <div>
        <h3>Đối chiếu kế toán</h3>
        <p>
          Tệp mẫu cho AMIS Kế toán · Chưa kết nối trực tiếp, chưa hạch toán.
        </p>
      </div>
      {admin ? (
        <div className="pa-between">
          <button
            disabled={masked}
            onClick={() =>
              output("doi-chieu-thu", [
                { name: "Đối chiếu", rows: comparisonSheet(cycle) },
              ])
            }
          >
            <FileSpreadsheet />
            Xuất bảng đối chiếu
          </button>
          <label className="pa-file">
            So với tệp kế toán{" "}
            <input
              aria-label="Tệp đối chiếu"
              type="file"
              onChange={upload}
              disabled={busy || masked}
              accept=".xlsx,.csv,.tsv"
            />
          </label>
        </div>
      ) : (
        <p>Chỉ Kế toán được trao đổi tệp.</p>
      )}
      {masked && <p>Mở số liệu để đối chiếu.</p>}
      {busy && <p role="status">Đang đối chiếu…</p>}
      {issue && <p role="alert">{issue}</p>}
      {gaps && (
        <>
          <strong role="status">
            {gaps.length
              ? gaps.length + " khoản chênh lệch"
              : "Khớp đủ " + cycle.staff.length + " nhân viên và 6 chỉ tiêu"}
          </strong>
          {gaps.map((g) => (
            <div className="pa-between" key={g.key}>
              <span>
                {g.id} · {g.field}
              </span>
              <span>
                {masked
                  ? "••••"
                  : formatCash(g.actual) +
                    " / " +
                    formatCash(g.expected) +
                    " · " +
                    signCash(g.delta)}
              </span>
            </div>
          ))}
        </>
      )}
      <h3>Đơn hủy đã trả hoa hồng</h3>
      {admin && view.adjustment > 0 && (
        <div className="pa-between">
          <small>
            Kỳ nhận dự kiến 01/2027 · Mã đối chiếu theo kỳ, nhân viên và đơn
          </small>
          <button
            disabled={masked}
            onClick={() =>
              output("de-nghi-dieu-chinh-2027-01", [
                {
                  name: "Chờ duyệt",
                  rows: [
                    [
                      "Mã đối chiếu",
                      "Kỳ gốc",
                      "Kỳ đề nghị",
                      "Mã NV",
                      "Mã đơn",
                      "Đã chi",
                      "Trạng thái",
                    ],
                    ...corrections(view).map((x) => [
                      x.key,
                      "2026-12",
                      x.period,
                      x.id,
                      x.order,
                      String(x.amount),
                      x.state,
                    ]),
                  ],
                },
              ])
            }
          >
            <FileSpreadsheet />
            Lập đề nghị kỳ sau
          </button>
        </div>
      )}
      {view.rows.flatMap((r) =>
        r.orders
          .filter((o) => o.adjustment)
          .map((o) => (
            <div className="pa-between" key={r.person.id + o.order}>
              <span>
                {o.order} · {r.person.id}
              </span>
              <strong>
                {masked ? "••••" : formatCash(o.adjustment) + " đ"}
              </strong>
              <span>Chờ duyệt điều chỉnh</span>
            </div>
          )),
      )}
      {!view.adjustment && <p>Không có khoản cần đối chiếu.</p>}
      <p>
        Không trừ tự động vào lương. Bản thử không gửi chứng từ và không sửa sổ
        đã khóa.
      </p>
    </div>
  );
}
