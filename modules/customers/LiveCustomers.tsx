"use client";
import { useCallback, useEffect, useRef, useState } from "react";
import { CheckCircle2, Download, FileSpreadsheet, Plus, RefreshCw, X } from "lucide-react";
import { csrfHeader } from "../../lib/crm/csrf";
import type { Sheet } from "../../shared/data/logic/guided-import";
import {
  readImport,
  rememberColumns,
  recallColumns,
  mappedSheet,
  mappingProblem,
} from "../../shared/data/logic/guided-import";
import { ColumnMap, UploadPanel, ImportSteps } from "../../shared/ui/ImportSteps";
import {
  parseCustomers,
  downloadTemplate,
  downloadShort,
  customerMap,
  customerFields,
  customerSheet,
  download,
  fields,
  labels,
  type InputRow,
} from "./logic/template";
import { statuses, type Status, type Directory, type Review } from "./logic/check";
import "../../app/import-steps.css";
import "./customers.css";

const messages: Record<number, string> = {
  400: "Kiểm tra nội dung các ô và số dòng trong tệp.",
  401: "Phiên đăng nhập đã hết hạn. Hãy đăng nhập lại.",
  403: "Tài khoản chưa có quyền thực hiện thao tác này. Hãy kiểm tra vai trò hoặc tải lại trang.",
  409: "Dữ liệu hoặc quyền phụ trách đã thay đổi. Hãy kiểm tra lại trước khi xác nhận.",
  413: "Dữ liệu quá lớn. Hãy chia tệp thành các danh sách nhỏ hơn.",
  422: "Không có dòng phù hợp để thực hiện.",
  429: "Có nhiều thao tác liên tiếp. Vui lòng thử lại sau một phút.",
};
class Problem extends Error {
  constructor(public status: number) {
    super(messages[status] ?? "Chưa kết nối được CRM. Hãy thử lại.");
  }
}
async function call(body?: unknown, key?: string) {
  let payload: BodyInit | undefined = body ? JSON.stringify(body) : undefined;
  const compact = payload && new Blob([payload]).size > 1_850_000;
  if (compact) {
    if (typeof CompressionStream === "undefined") throw new Problem(413);
    payload = await new Response(
      new Blob([payload!]).stream().pipeThrough(new CompressionStream("gzip")),
    ).blob();
    if (payload.size > 2_000_000) throw new Problem(413);
  }
  const res = await fetch("/api/customers", {
    method: body ? "POST" : "GET",
    credentials: "same-origin",
    cache: "no-store",
    headers: body
      ? {
          "Content-Type": compact ? "application/gzip" : "application/json",
          ...csrfHeader(),
          ...(key ? { "Idempotency-Key": key } : {}),
        }
      : {},
    body: payload,
  }).catch(() => {
    throw new Problem(0);
  });
  if (!res.ok) throw new Problem(res.status);
  return res;
}
function Pages({ total, page, set }: { total: number; page: number; set: (p: number) => void }) {
  return total > 40 ? (
    <div className="sx-line">
      <button disabled={!page} onClick={() => set(page - 1)}>
        Trước
      </button>
      <span>
        Trang {page + 1} / {Math.ceil(total / 40)}
      </span>
      <button disabled={(page + 1) * 40 >= total} onClick={() => set(page + 1)}>
        Sau
      </button>
    </div>
  ) : null;
}
type CustomerReceipt = { receipt: string; created: number };
type SavedReview = { done: CustomerReceipt; review: Review; rows: InputRow[] };
export function LiveCustomers({ openImport = false }: { openImport?: boolean }) {
  const [data, set] = useState<Directory>(),
    [problem, warn] = useState(""),
    [query, find] = useState(""),
    [cursors, move] = useState<string[]>([]),
    [mode, show] = useState<"manual" | "excel" | null>(openImport ? "excel" : null),
    [notice, tell] = useState(""),
    [last, keep] = useState<SavedReview>(),
    [reopened, restore] = useState<SavedReview>();
  const request = useRef(0);
  const refresh = useCallback(async () => {
    const n = ++request.current;
    try {
      const directory: Directory = (
        await (
          await call(query || cursors.length ? { op: "search", query, after: cursors.at(-1) } : undefined)
        ).json()
      ).data;
      if (n !== request.current) return;
      set(directory);
      warn("");
      if (!directory.create) {
        show(null);
        keep(undefined);
        restore(undefined);
      }
    } catch (e) {
      if (n !== request.current) return;
      if (e instanceof Problem && [401, 403].includes(e.status)) {
        set(undefined);
        keep(undefined);
        restore(undefined);
        show(null);
      }
      warn((e as Error).message);
    }
  }, [query, cursors]);
  useEffect(() => {
    const read = () => {
      if (!document.hidden) void refresh();
    };
    const first = setTimeout(read, query ? 400 : 0);
    window.addEventListener("focus", read);
    document.addEventListener("visibilitychange", read);
    const timer = setInterval(read, 30000);
    return () => {
      window.removeEventListener("focus", read);
      document.removeEventListener("visibilitychange", read);
      clearInterval(timer);
      clearTimeout(first);
    };
  }, [refresh, query]);
  const list = data?.customers ?? [];
  return (
    <section className="panel sx sx-stack customer-live" aria-label="Danh sách khách hàng">
      <div className="sx-line">
        <h2>Khách hàng {data && "· " + data.total}</h2>
        <button onClick={() => void refresh()} aria-label="Làm mới danh sách">
          <RefreshCw size={16} />
        </button>
        {data?.create && (
          <>
            <button onClick={() => show("excel")}>
              <FileSpreadsheet size={17} />
              Nhập Excel
            </button>
            <button className="customer-button primary" onClick={() => show("manual")}>
              <Plus size={17} />
              Thêm khách hàng mới
            </button>
          </>
        )}
      </div>
      {problem && (
        <p role="alert" className="sx-bad">
          {problem}
        </p>
      )}
      {notice && (
        <p className="sx-good" role="status">
          {notice}{" "}
          {last && data?.create && (
            <button
              type="button"
              onClick={async () => {
                try {
                  await call(
                    {
                      op: "reopen",
                      rows: last.rows,
                      ticket: last.review.ticket,
                      previous: last.review.results,
                      receipt: last.done.receipt,
                    },
                    crypto.randomUUID(),
                  );
                  restore(last);
                  show("excel");
                } catch (e) {
                  warn((e as Error).message);
                }
              }}
            >
              Mở phiếu kiểm duyệt
            </button>
          )}
        </p>
      )}
      {!data && !problem && <p role="status">Đang tải danh sách khách hàng…</p>}
      {data && (
        <>
          <div className="sx-line">
            <input
              type="search"
              aria-label="Tìm khách"
              maxLength={160}
              placeholder="Tên, mã, điện thoại, tỉnh…"
              value={query}
              onChange={(e) => {
                find(e.target.value);
                move([]);
              }}
            />
            {query && (
              <button
                onClick={() => {
                  find("");
                  move([]);
                }}
              >
                Bỏ lọc
              </button>
            )}
            <small>{data.total} khách trong phạm vi xem · Tự cập nhật mỗi 30 giây</small>
          </div>
          {!list.length ? (
            <p>{query ? "Không tìm thấy khách phù hợp." : "Chưa có khách hàng trong phạm vi xem."}</p>
          ) : (
            <div className="scroll">
              <table>
                <thead>
                  <tr>
                    {[
                      "Mã",
                      "Khách hàng",
                      "Điện thoại",
                      "Người liên hệ",
                      "Tỉnh thành",
                      "Nhóm khách",
                      "Thương hiệu",
                    ].map((s) => (
                      <th key={s}>{s}</th>
                    ))}
                  </tr>
                </thead>
                <tbody>
                  {list.map((c) => (
                    <tr key={c.id}>
                      {[c.code, c.name, c.phone, c.contact, c.city, c.segment, c.interest].map((v, i) => (
                        <td key={i}>{v || "—"}</td>
                      ))}
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
          {(cursors.length > 0 || data.next) && (
            <div className="sx-line">
              <button disabled={!cursors.length} onClick={() => move(cursors.slice(0, -1))}>
                Trước
              </button>
              <span>Trang {cursors.length + 1}</span>
              <button
                disabled={!data.next || data.next === cursors.at(-1)}
                onClick={() => data.next && move([...cursors, data.next])}
              >
                Sau
              </button>
            </div>
          )}
          {mode && data.create && (
            <NewCustomers
              initial={mode}
              data={data}
              previous={reopened}
              close={() => {
                show(null);
                restore(undefined);
              }}
              saved={(n, history) => {
                keep(history);
                tell("Đã thêm " + n + " khách hàng vào CRM.");
                move([]);
                find("");
              }}
            />
          )}
        </>
      )}
    </section>
  );
}

function RetryTable({ sheet, change }: { sheet: Sheet; change: (s: Sheet) => void }) {
  const [page, turn] = useState(0);
  return (
    <>
      <Pages total={sheet.rows.length - 1} page={page} set={turn} />
      <div className="scroll">
        <table>
          <thead>
            <tr>
              <th>Dòng</th>
              {sheet.rows[0].map((h) => (
                <th key={h}>{h}</th>
              ))}
            </tr>
          </thead>
          <tbody>
            {sheet.rows.slice(1 + page * 40, 41 + page * 40).map((row, n) => {
              const index = n + 1 + page * 40;
              return (
                <tr key={index}>
                  <td>{sheet.lines?.[index]}</td>
                  {row.map((value, i) => (
                    <td key={i}>
                      <input
                        value={value}
                        aria-label={sheet.rows[0][i] + " dòng " + sheet.lines?.[index]}
                        onChange={(e) => {
                          const rows = sheet.rows.slice();
                          rows[index] = row.slice();
                          rows[index][i] = e.target.value;
                          change({ ...sheet, rows });
                        }}
                      />
                    </td>
                  ))}
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
    </>
  );
}
function outcomesForRetry(rows: InputRow[], review?: Review): Sheet {
  const pending = review ? rows.filter((_, i) => review.results[i].status !== "valid") : rows;
  return {
    name: "Khách hàng",
    lines: [1, ...pending.map((x) => x.line)],
    rows: [fields.map((k) => labels[k]), ...pending.map((r) => fields.map((k) => r[k]))],
  };
}
function NewCustomers({
  initial,
  previous,
  data,
  close,
  saved,
}: {
  initial: "excel" | "manual";
  data: Directory;
  close: () => void;
  previous?: SavedReview;
  saved: (n: number, history?: SavedReview) => void;
}) {
  const dialog = useRef<HTMLDialogElement>(null);
  const [sheet, pick] = useState<Sheet>(),
    [mapping, map] = useState<string[]>([]);
  const commitKey = useRef("");
  const [mode, switchTo] = useState(initial),
    [manual, edit] = useState<Record<string, string>>({}),
    [rows, setRows] = useState<InputRow[]>(previous?.rows ?? []),
    [file, setFile] = useState(""),
    [correcting, correct] = useState(false),
    [review, display] = useState<Review | undefined>(previous?.review),
    [error, warn] = useState(""),
    [exit, ask] = useState(false),
    [busy, wait] = useState(false),
    [filter, select] = useState<Status | "all">("all"),
    [page, turn] = useState(0),
    [done, finish] = useState<CustomerReceipt | undefined>(previous?.done);
  useEffect(() => {
    const node = dialog.current!;
    const opener = document.activeElement;
    node.showModal();
    return () => {
      node.close();
      if (opener instanceof HTMLElement && opener.isConnected) opener.focus();
    };
  }, []);
  const leave = () => {
    if (!busy) {
      if (!done && (Object.values(manual).some(Boolean) || (mode === "excel" && !!sheet))) ask(true);
      else close();
    }
  };
  const reset = () => {
    display(undefined);
    select("all");
    turn(0);
    warn("");
    ask(false);
  };
  const excel = mode === "excel";
  const counts = (k: Status) => review?.results.filter((r) => r.status === k).length ?? 0;
  const valid = counts("valid"),
    dupes = counts("duplicate") + counts("possible");
  const outcomes =
    review?.results
      .map((r, i) => ({ ...r, row: rows[i] }))
      .filter((r) => filter === "all" || r.status === filter) ?? [];
  const ready = async (input: InputRow[]) => {
    setRows(input);
    commitKey.current = crypto.randomUUID();
    display((await (await call({ op: "preview", rows: input })).json()).data);
  };
  async function act(task: () => Promise<void>) {
    if (busy) return;
    wait(true);
    ask(false);
    warn("");
    try {
      await task();
    } catch (e) {
      if (e instanceof Problem && [401, 403, 409].includes(e.status) && !done) reset();
      warn((e as Error).message);
    } finally {
      wait(false);
    }
  }
  async function load(f: File) {
    reset();
    correct(false);
    setFile(f.name);
    setRows([]);
    pick(undefined);
    const input = customerSheet(await readImport(f));
    pick(input);
    map(recallColumns<string>("live.customer", input.rows[0], customerMap(input.rows[0]), fields));
  }
  const retry = () => {
    pick(outcomesForRetry(rows, done ? review : undefined));
    map([...fields]);
    finish(undefined);
    reset();
    setRows([]);
    correct(true);
    setFile(done ? "Các dòng chưa ghi" : "Sửa trước khi nhập");
  };
  const check = () =>
    act(async () => {
      reset();
      await ready(
        excel
          ? parseCustomers([mappedSheet(sheet!, customerFields, mapping)])
          : parseCustomers([
              {
                name: "Khách hàng",
                rows: [fields.map((k) => labels[k]), fields.map((k) => manual[k] ?? "")],
              },
            ]),
      );
    });
  const commit = () =>
    act(async () => {
      const reply = await call({ op: "commit", rows, ticket: review?.ticket }, commitKey.current);
      const receipt = (await reply.json()).data;
      finish(receipt);
      if (excel && sheet) rememberColumns("live.customer", sheet.rows[0], mapping);
      saved(receipt.created, excel && review ? { done: receipt, review, rows } : undefined);
    });
  const report = (full = false) =>
    act(async () => {
      const reply = await call(
        {
          op: full ? "reviewFile" : "report",
          rows,
          ticket: review?.ticket,
          receipt: done?.receipt,
          previous: done ? review?.results : undefined,
        },
        crypto.randomUUID(),
      );
      download(
        new Uint8Array(await reply.arrayBuffer()),
        full ? "Phieu-kiem-duyet.xlsx" : "Khach-trung-va-nghi-trung.xlsx",
      );
    });
  return (
    <dialog
      className="panel sx sx-dialog wide customer-live"
      ref={dialog}
      aria-label="Thêm khách hàng mới"
      onCancel={(e) => {
        e.preventDefault();
        if (exit) ask(false);
        else leave();
      }}
    >
      <div className="cx-frame">
        <header>
          <h2>Thêm khách hàng mới</h2>
          <button aria-label="Đóng" disabled={busy} onClick={leave}>
            <X size={18} />
          </button>
        </header>
        <div className={excel ? "vi-shell" : undefined} style={excel ? undefined : { display: "contents" }}>
          {excel && (
            <ImportSteps
              step={done ? 4 : review ? 3 : sheet ? 2 : 1}
              back={
                busy
                  ? undefined
                  : (n) => {
                      reset();
                      setRows([]);
                      if (n === 1) {
                        pick(undefined);
                        setFile("");
                      }
                    }
              }
            />
          )}
          <div className="sx-body">
            {!done && (
              <>
                {(!excel || !sheet) && (
                  <div className="sx-line cx-mode">
                    <button
                      aria-pressed={!excel}
                      disabled={busy}
                      onClick={() => {
                        if (excel) {
                          switchTo("manual");
                          reset();
                          setRows([]);
                          setFile("");
                        }
                      }}
                    >
                      Nhập tay
                    </button>
                    <button
                      aria-pressed={excel}
                      disabled={busy}
                      onClick={() => {
                        if (!excel) {
                          switchTo("excel");
                          reset();
                          setRows([]);
                        }
                      }}
                    >
                      <FileSpreadsheet size={16} />
                      Nhập Excel
                    </button>
                    {!excel && (
                      <button onClick={downloadTemplate}>
                        <Download size={16} /> Tải mẫu Excel
                      </button>
                    )}
                  </div>
                )}
                <div className={excel && review ? "sx-line" : "sx-box sx-stack"}>
                  {excel ? (
                    <>
                      {!sheet ? (
                        <UploadPanel
                          label="Tệp khách hàng"
                          load={(f) => void act(() => load(f))}
                          busy={busy}
                          short={downloadShort}
                          full={downloadTemplate}
                        />
                      ) : review ? (
                        <strong>
                          {file} · Chỉ thêm khách mới · Ô Phụ trách trống sẽ giao cho người nhập
                        </strong>
                      ) : (
                        <>
                          <strong>
                            {file} · {sheet.rows.length - 1} dòng
                          </strong>
                          <ColumnMap sheet={sheet} fields={customerFields} mapping={mapping} update={map} />
                          {correcting && <RetryTable key={file} sheet={sheet} change={pick} />}
                        </>
                      )}
                    </>
                  ) : (
                    <div className="sx-fields">
                      {fields.map((k) => (
                        <label key={k}>
                          {labels[k]}
                          {["id", "name"].includes(k) ? " *" : ""}
                          {k === "rep" ? (
                            <select
                              disabled={busy}
                              value={manual.rep ?? ""}
                              onChange={(e) => {
                                reset();
                                edit({ ...manual, rep: e.target.value });
                              }}
                            >
                              <option value="">Tôi phụ trách</option>
                              {data.holders.map((h) => (
                                <option key={h.actor} value={h.actor}>
                                  {h.label || h.actor}
                                </option>
                              ))}
                            </select>
                          ) : (
                            <input
                              disabled={busy}
                              autoComplete="off"
                              value={manual[k] ?? ""}
                              onChange={(e) => {
                                reset();
                                edit({ ...manual, [k]: e.target.value });
                              }}
                            />
                          )}
                        </label>
                      ))}
                    </div>
                  )}
                  {excel && !review && (
                    <small>
                      Để trống Phụ trách để tự nhận khách. Quản lý ghi họ tên Sale cùng đội để giao khách.
                    </small>
                  )}
                  {excel && !review && !!data.holders.length && (
                    <details>
                      <summary>Sale cùng đội</summary>
                      {data.holders.map((h) => (
                        <p key={h.actor}>
                          {h.label || "Sale"} · <code>{h.actor}</code>
                        </p>
                      ))}
                    </details>
                  )}
                </div>
              </>
            )}
            {done && (
              <div className="sx-box">
                <p role="status" className="sx-good">
                  <CheckCircle2 size={18} /> Đã thêm {done.created} khách hàng. Bỏ qua{" "}
                  {rows.length - done.created} dòng.
                </p>
                <small>Mã lượt nhập · {done.receipt}</small>
                {excel && data.report && (
                  <button disabled={busy} onClick={() => report(true)}>
                    <Download size={16} />
                    Tải phiếu kiểm duyệt
                  </button>
                )}
                {excel && rows.length > done.created && (
                  <button disabled={busy} onClick={retry}>
                    Sửa riêng {rows.length - done.created} dòng chưa ghi
                  </button>
                )}
              </div>
            )}
            {review && (
              <>
                {excel && !done && valid < rows.length && (
                  <button disabled={busy} onClick={retry}>
                    Sửa dữ liệu trước khi nhập
                  </button>
                )}
                <div className="sx-line" aria-label="Lọc kết quả">
                  {(["all", "valid", "duplicate", "possible", "error"] as const).map((k) => (
                    <button
                      key={k}
                      aria-pressed={k === filter}
                      onClick={() => {
                        select(k);
                        turn(0);
                      }}
                    >
                      {k === "all" ? "Tất cả" : k === "valid" && done ? "Đã nhập" : statuses[k]} ·{" "}
                      {k === "all" ? rows.length : counts(k)}
                    </button>
                  ))}
                </div>
                {dupes > 0 && (
                  <div className="sx-line">
                    <small>Đã tách {dupes} dòng trùng hoặc nghi trùng. Hồ sơ hiện có được giữ nguyên.</small>
                    {data.report && (
                      <button disabled={busy} onClick={() => report()}>
                        <Download size={16} />
                        Tải danh sách trùng
                      </button>
                    )}
                  </div>
                )}
                <div key={filter + "-" + page} className="scroll cx-review">
                  <table>
                    <thead>
                      <tr>
                        <th>Dòng</th>
                        <th>Mã và tên khách</th>
                        <th>Kết quả</th>
                        <th>Đối chiếu</th>
                      </tr>
                    </thead>
                    <tbody>
                      {outcomes.slice(page * 40, page * 40 + 40).map((r) => (
                        <tr key={r.line}>
                          <td>{r.line}</td>
                          <td>
                            {r.row.id} · {r.row.name}
                          </td>
                          <td>
                            <span data-outcome={r.status}>
                              {done && r.status === "valid" ? "Đã nhập" : statuses[r.status]}
                            </span>
                          </td>
                          <td>
                            {r.reasons.join(" · ") ||
                              (r.row.rep
                                ? data.holders.find((h) => h.actor === r.row.rep)?.label || r.row.rep
                                : "Tôi phụ trách")}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
                {!outcomes.length && <p>Không có dòng thuộc nhóm này.</p>}
                <Pages total={outcomes.length} page={page} set={turn} />
              </>
            )}
          </div>
        </div>
        <div className="sx-actions">
          {error && (
            <p role="alert" className="sx-bad">
              {error}
            </p>
          )}
          {busy ? (
            <span role="status">Đang xử lý…</span>
          ) : exit ? (
            <>
              <strong>Bỏ thay đổi chưa lưu?</strong>
              <button onClick={() => ask(false)}>Tiếp tục sửa</button>
              <button onClick={close}>Bỏ thay đổi</button>
            </>
          ) : (
            <>
              <button onClick={leave}>{done ? "Hoàn tất" : "Hủy"}</button>
              {!done && excel && sheet && (
                <button
                  onClick={() => {
                    reset();
                    setRows([]);
                    if (!review) {
                      pick(undefined);
                      setFile("");
                    }
                  }}
                >
                  {review ? "Quay lại ghép cột" : "Chọn tệp khác"}
                </button>
              )}
              {!done && !review && (!excel || !!sheet) && (
                <button
                  className="customer-button primary"
                  disabled={excel && !!mappingProblem(customerFields, mapping)}
                  onClick={check}
                >
                  Kiểm tra dữ liệu
                </button>
              )}
              {!done &&
                review &&
                (valid ? (
                  <button className="customer-button primary" onClick={commit}>
                    Xác nhận nhập {valid} khách hợp lệ
                  </button>
                ) : (
                  <span>Chưa có dòng hợp lệ để nhập.</span>
                ))}
            </>
          )}
        </div>
      </div>
    </dialog>
  );
}
