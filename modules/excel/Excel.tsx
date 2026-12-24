"use client";
import { createContext, useContext, useEffect, useRef, useState, type ReactNode } from "react";
import { ArrowRight, Check, Download, FileSpreadsheet, Upload, X } from "lucide-react";
import { tags, type Slug } from "../../config/crm-tags.config";
import type { ModuleSlug } from "../../config/business-menu.config";
import { useSales } from "../../components/crm/useSales";
import { usePreview } from "../visits/preview";
import { readSheets, writeXlsx, maxFile, parseText, type Sheet } from "../../shared/data/logic/sheet";
import {
  allow,
  kinds,
  names,
  columns,
  headings,
  sheetKind,
  example,
  prepare,
  targets,
  norm,
  type Input,
  type Source,
  type Field,
} from "./logic/catalog";
import { checkWorkbook, type Batch, type Mode } from "./logic/plan";

const ExcelContext = createContext<(slug: Slug) => void>(() => {});
export const useExcel = () => useContext(ExcelContext);
export function ExcelProvider({ children }: { children: ReactNode }) {
  const [slug, open] = useState<Slug>();
  return (
    <ExcelContext.Provider value={open}>
      {children}
      {slug && <Workbook key={slug} slug={slug} close={() => open(undefined)} />}
    </ExcelContext.Provider>
  );
}
export function ExcelButton({ slug, compact = false }: { slug: Slug; compact?: boolean }) {
  const open = useExcel();
  return (
    <button
      type="button"
      className={"vx-open" + (compact ? " vx-compact" : "")}
      title={"Nhập Excel · " + names[targets[slug]]}
      aria-label={compact ? "Nhập Excel · " + (tags.find((t) => t.slug === slug)?.label ?? "") : "Nhập Excel"}
      onClick={() => open(slug)}
    >
      <FileSpreadsheet aria-hidden size={16} />
      Nhập Excel
    </button>
  );
}
const modules: Record<Source, ModuleSlug> = {
  customer: "crm-customers",
  contact: "crm-contacts",
  lead: "crm-customers",
  activity: "crm-activities",
  route: "crm-activities",
  category: "crm-product-categories",
  policy: "crm-pricing-policy",
  product: "crm-products",
  movement: "crm-products",
  deal: "crm-deals",
  quote: "crm-quotes",
  order: "crm-orders",
};
export function SourceLink({ slug }: { slug: Slug }) {
  const m = useSales(),
    k = targets[slug];
  const extra: Record<string, string> =
    k === "route"
      ? { tour: "all", vt: "week" }
      : k === "lead"
        ? { tab: "Tiềm năng" }
        : k === "movement"
          ? { tab: "Tồn kho" }
          : {};
  const count = k === "route" || k === "movement" ? null : m.rows(k).length;
  const label = k === "route" ? "Kế hoạch tuần" : names[k];
  return (
    <a className="vx-source" title={"Mở dữ liệu nguồn · " + label} href={m.href(modules[k], extra)}>
      <span>{label}</span>
      {count !== null && <b>{count.toLocaleString("vi-VN")}</b>}
    </a>
  );
}
function download(sheets: Sheet[], title: string) {
  const safe = sheets.map((s) => ({
    ...s,
    rows: s.rows.map((row) => row.map((v) => (/^\s*[=+@-]/.test(v) && !/^-[\d.,]+$/.test(v) ? "'" + v : v))),
  }));
  const url = URL.createObjectURL(
    new Blob([writeXlsx(safe)], { type: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet" }),
  );
  const a = document.createElement("a");
  a.download = title + ".xlsx";
  a.href = url;
  a.click();
  setTimeout(() => URL.revokeObjectURL(url), 5000);
}
export function Workbook({ slug, close }: { slug: Slug; close: () => void }) {
  const m = useSales();
  const { actor, visible, raw, savePlans } = usePreview();
  const allowed = kinds.filter((k) => allow(m.role, k));
  const task = (
    { "activity-task": "Nhiệm vụ", "activity-meeting": "Lịch hẹn", "activity-call": "Cuộc gọi" } as Record<
      string,
      string
    >
  )[slug];
  const target = slug === "crm-customers" && m.params.tab === "Tiềm năng" ? "lead" : targets[slug];
  const [source, setSource] = useState<Source>(allowed.includes(target) ? target : allowed[0]);
  const [files, change] = useState<Input[]>([]),
    [file, setFile] = useState(""),
    [busy, wait] = useState(false),
    [index, pick] = useState(0);
  const [mode, choose] = useState<Mode>("upsert"),
    [text, paste] = useState(""),
    [error, warn] = useState(""),
    [filter, errors] = useState(false),
    [limit, more] = useState(40);
  const [batch, show] = useState<{ value: Batch; db: typeof m.db; raw: typeof raw }>(),
    [done, finish] = useState(false),
    [leaving, ask] = useState(false);
  const modal = useRef<HTMLDialogElement>(null),
    lock = useRef(false);
  useEffect(() => {
    const node = modal.current!;
    node.showModal();
    return () => node.close();
  }, []);
  function leave() {
    if (!busy && !lock.current) {
      if (!done && (files.length || text) && !leaving) ask(true);
      else close();
    }
  }
  const current = files[index],
    review = batch?.value.review ?? [],
    bad = review.filter((x) => x.error),
    ready = review.filter((x) => x.status === "Thêm" || x.status === "Cập nhật").length;
  const selected = filter ? bad : review;
  const stale = !!batch && (m.db !== batch.db || (!!batch.value.plans.length && batch.raw !== raw));
  const catalog = (k: Source) => {
    const sheet = example(k, m.today);
    if (k === "activity" && task) sheet.rows[1][columns.activity.indexOf("type")] = task;
    if (k === "route")
      sheet.rows[1][2] = m.rows("customer").find((c) => c.active && !c.mergedInto)?.id ?? "TEST-customer";
    if (k === "order") {
      const q = m
        .rows("quote")
        .find(
          (q) =>
            q.status === "Đồng ý" &&
            (!q.until || q.until >= m.today) &&
            !m.rows("order").some((o) => o.quote === q.id && o.status !== "Đã hủy"),
        );
      if (q)
        sheet.rows[1] = columns[k].map(
          (f) =>
            (
              ({
                id: "DON-MAU",
                quote: q.id,
                name: "Đơn mẫu",
                customer: q.customer,
                warehouse: "Hà Nội",
              }) as Partial<Record<Field, string>>
            )[f] ?? "",
        );
    }
    return sheet;
  };
  const help: Sheet = {
    name: "Hướng dẫn",
    rows: [
      ["Cách nhập"],
      ["Dùng mã duy nhất để nối hồ sơ. Giữ cột mã ở dạng văn bản. Ô trống giữ nguyên giá trị hiện có."],
      ["Tệp mẫu có dữ liệu giả. Sửa hoặc xóa các dòng ví dụ trước khi nhập."],
      ["Mỗi mặt hàng là một dòng, lặp lại mã chứng từ. Khi sửa hàng, cung cấp đủ danh sách mới."],
      ["Đơn từ cơ hội dùng mã đơn do CRM sinh. Trạng thái phê duyệt và khoản thu không nhập từ tệp."],
      ["Nhập trang Đi tuyến riêng sau khi khách đã có trong CRM. Mỗi điểm một dòng thuộc cùng tuần."],
    ],
  };
  function accept(sheets: Sheet[], title: string) {
    const usable = sheets.filter((s) => s.rows.length && norm(s.name) !== "huongdan");
    if (!usable.length) throw Error("Tệp không có dữ liệu.");
    if (usable.reduce((n, s) => n + s.rows.length - 1, 0) > 2000)
      throw Error("Tối đa 2.000 dòng mỗi lần. Hãy chia nhỏ tệp.");
    const next = usable.map((s) => {
      const k = sheetKind(s.name);
      return prepare(s, k ?? source, usable.length === 1 || !!k);
    });
    if (!next.some((s) => s.enabled)) next[0].enabled = true;
    change(next);
    pick(0);
    setFile(title);
    warn("");
    show(undefined);
    errors(false);
  }
  async function read(file?: File) {
    if (!file || busy) return;
    wait(true);
    warn("");
    try {
      if (file.size > maxFile) throw Error("Chọn tệp dưới 10 MB.");
      accept(await readSheets(file.name, await file.arrayBuffer()), file.name);
    } catch (e) {
      warn(e instanceof Error ? e.message : "Không đọc được tệp.");
    } finally {
      wait(false);
    }
  }
  function update(item: Input) {
    change(files.map((x, i) => (i === index ? item : x)));
    warn("");
  }
  function check() {
    if (!current || busy) return;
    warn("");
    wait(true);
    setTimeout(async () => {
      try {
        const value = await checkWorkbook(files, {
          actor,
          db: m.db,
          now: m.now,
          role: m.role,
          routes: visible,
          mode,
          activityType: task,
        });
        show({ value, db: m.db, raw });
        errors(value.review.some((x) => !!x.error));
        more(40);
      } catch (e) {
        warn(e instanceof Error ? e.message : "Không đọc được bảng.");
      } finally {
        wait(false);
      }
    }, 25);
  }
  function save() {
    if (lock.current || !batch || !ready || bad.length || done || stale || m.invalid) return;
    lock.current = true;
    warn("");
    try {
      if (batch.value.plans.length) savePlans(batch.value.plans);
      else if (!m.run(batch.value.commands, "Đã nhập " + ready + " hồ sơ từ Excel.")) {
        warn("Chưa ghi dữ liệu.");
        return;
      }
      finish(true);
      errors(false);
    } catch (e) {
      warn(e instanceof Error ? e.message : "Không lưu được dữ liệu.");
    } finally {
      lock.current = false;
    }
  }
  function href(k: Source, id: string) {
    const extra: Record<string, string> =
      k === "route"
        ? { tour: id, vt: "week" }
        : k === "lead"
          ? { tab: "Tiềm năng", view: id }
          : k === "movement"
            ? { tab: "Tồn kho" }
            : { view: id };
    return m.href(modules[k], extra);
  }
  const options = allowed.map((k) => (
    <option key={k} value={k}>
      {names[k]}
    </option>
  ));
  const step = done ? 4 : batch ? 3 : files.length ? 2 : 1;
  return (
    <dialog
      ref={modal}
      className="vx-dialog"
      aria-label="Nhập Excel"
      onCancel={(e) => {
        e.preventDefault();
        leave();
      }}
    >
      <header>
        <div>
          <small>KINH DOANH / {tags.find((t) => t.slug === slug)?.label}</small>
          <h2>{done ? "Đã cập nhật dữ liệu" : "Nhập Excel"}</h2>
        </div>
        <button type="button" aria-label="Đóng nhập Excel" onClick={leave}>
          <X size={18} />
        </button>
      </header>
      {!done && (
        <ol>
          {["Chọn tệp", "Ghép cột", "Kiểm tra"].map((label, i) => (
            <li key={label} aria-current={step === i + 1 ? "step" : undefined}>
              {i + 1}. {label}
            </li>
          ))}
        </ol>
      )}
      <div className="vx-body" key={step} inert={busy} aria-busy={busy}>
        {!current && (
          <>
            <div className="vx-row">
              <label>
                Chọn loại nhập
                <select
                  aria-label="Nguồn dữ liệu"
                  value={source}
                  onChange={(e) => setSource(e.target.value as Source)}
                >
                  {options}
                </select>
              </label>
              <button onClick={() => download([catalog(source), help], "VinaKIN-" + source)}>
                <Download size={15} /> Tải mẫu {names[source]}
              </button>
              <button
                onClick={() =>
                  download(
                    [...allowed.filter((k) => k !== "route").map((k) => example(k, m.today)), help],
                    "VinaKIN-lien-ket",
                  )
                }
              >
                <Download size={15} /> Mẫu liên kết
              </button>
            </div>
            {!allowed.includes(target) && (
              <p role="status">
                Vai trò của bạn chỉ nhập được các nguồn trong danh sách. Liên hệ quản lý để nhập {names[target]}.
              </p>
            )}
            <label
              className="vx-drop"
              onDragOver={(e) => e.preventDefault()}
              onDrop={(e) => {
                e.preventDefault();
                void read(e.dataTransfer.files[0]);
              }}
            >
              <Upload size={26} />
              <b>Chọn hoặc thả tệp Excel, CSV</b>
              <span>.xlsx · .csv · 10 MB · tối đa 2.000 dòng</span>
              <input
                type="file"
                aria-label="Chọn tệp Excel"
                accept=".xlsx,.csv,.tsv,.txt"
                disabled={busy}
                onChange={(e) => {
                  void read(e.target.files?.[0]);
                  e.target.value = "";
                }}
              />
            </label>
            <details>
              <summary>Hoặc dán bảng có tiêu đề cột</summary>
              <textarea aria-label="Dán bảng" rows={5} value={text} onChange={(e) => paste(e.target.value)} />
              <button
                disabled={!text.trim()}
                onClick={() => {
                  try {
                    accept([{ name: names[source], rows: parseText(text) }], "Bảng đã dán");
                  } catch (e) {
                    warn((e as Error).message);
                  }
                }}
              >
                Đọc bảng
              </button>
            </details>
            <div className="vx-info">
              <b>{source === "route" ? "Nhập kế hoạch của tôi" : "Đối chiếu bằng mã hồ sơ"}</b>
              <p>
                {source === "route"
                  ? "Nhập riêng kế hoạch tuần sau khi có khách hàng. Mỗi điểm ghé một dòng, chỉ lưu nháp. Không nhập GPS, ảnh hoặc trạng thái duyệt."
                  : "Mẫu liên kết dùng chung mã khách, mã hàng và mã cơ hội giữa các trang tính. Báo giá và đơn hàng chỉ lưu nháp. Báo cáo lấy số liệu từ hồ sơ đã ghi nhận."}
              </p>
            </div>
            <small>Chỉ dùng dữ liệu giả định. Tệp được đọc trong trình duyệt, không gửi lên mạng.</small>
          </>
        )}
        {current && !batch && (
          <>
            <div className="vx-row">
              <b>{file}</b>
              <span>
                {files.filter((f) => f.enabled).length}/{files.length} trang được chọn
              </span>
            </div>
            <div className="vx-sheets">
              {files.map((f, i) => (
                <button key={i} aria-pressed={index === i} onClick={() => pick(i)}>
                  {f.enabled && <Check size={13} />}
                  {f.sheet.name} ({f.sheet.rows.length - 1})
                </button>
              ))}
            </div>
            <div className="vx-row">
              <label className="vx-check">
                <input
                  type="checkbox"
                  checked={current.enabled}
                  onChange={(e) => update({ ...current, enabled: e.target.checked })}
                />
                Nhập trang này
              </label>
              <label>
                Loại dữ liệu
                <select
                  aria-label="Loại dữ liệu"
                  value={current.kind}
                  onChange={(e) => update(prepare(current.sheet, e.target.value as Source, true))}
                >
                  {!allowed.includes(current.kind) && (
                    <option disabled value={current.kind}>
                      {names[current.kind]} · Không có quyền
                    </option>
                  )}
                  {options}
                </select>
              </label>
              <label>
                Chế độ chung
                <select value={mode} onChange={(e) => choose(e.target.value as Mode)}>
                  <option value="upsert">Thêm và cập nhật</option>
                  <option value="create">Chỉ thêm mới</option>
                  <option value="update">Chỉ cập nhật</option>
                </select>
              </label>
            </div>
            <small>
              Ô trống giữ nguyên. Cột bỏ qua sẽ không được nhập. Nếu có dòng hàng hoặc điểm ghé, danh sách mới sẽ
              thay toàn bộ danh sách cũ của cùng mã.
            </small>
            <div className="vx-grid">
              {current.sheet.rows[0]?.map((h, j) => (
                <label key={j}>
                  <b>{h || "Cột " + (j + 1)}</b>
                  <select
                    aria-label={"Ghép " + h}
                    value={current.map[j]}
                    onChange={(e) =>
                      update({
                        ...current,
                        map: current.map.map((f, i) => (i === j ? (e.target.value as Field) : f)),
                      })
                    }
                  >
                    <option value="">Bỏ qua</option>
                    {columns[current.kind].map((f) => (
                      <option key={f} value={f}>
                        {headings[f]}
                      </option>
                    ))}
                  </select>
                  <small>{current.sheet.rows[1]?.[j] || "—"}</small>
                </label>
              ))}
            </div>
          </>
        )}
        {batch && (
          <>
            <div className="vx-row">
              <b>
                {batch.value.count} dòng · {review.length} hồ sơ
              </b>
              {["Thêm", "Cập nhật", "Giữ nguyên", "Lỗi"].map((label) => (
                <span key={label}>
                  {label} {review.filter((r) => r.status === label).length}
                </span>
              ))}
            </div>
            {!done && !!bad.length && (
              <div className="vx-row">
                <button onClick={() => errors(!filter)}>{filter ? "Hiện tất cả" : "Chỉ xem lỗi"}</button>
                <button
                  onClick={() =>
                    download(
                      [
                        {
                          name: "Dòng lỗi",
                          rows: [["Nguồn", "Mã", "Lý do"], ...bad.map((x) => [x.origin, x.id, x.error!])],
                        },
                      ],
                      "VinaKIN-loi",
                    )
                  }
                >
                  Tải danh sách lỗi
                </button>
                <small>Có lỗi, chưa ghi bất kỳ dòng nào.</small>
              </div>
            )}
            {done && (
              <div className="vx-info">Bấm vào mã để mở hồ sơ. Dữ liệu đã được lưu trên trình duyệt này.</div>
            )}
            {!done && !bad.length && !ready && <p role="status">Tất cả hồ sơ đã khớp. Không cần nhập lại.</p>}
            <div className="vx-results">
              {selected.slice(0, limit).map((r, i) => (
                <div className="vx-result" key={i} data-error={!!r.error}>
                  <span>
                    <small>{r.origin}</small>
                    {done ? (
                      <a onClick={close} href={href(r.kind, r.id)}>
                        {r.title} · {r.id} <ArrowRight size={14} />
                      </a>
                    ) : (
                      <b>
                        {r.id || "Thiếu mã"} · {r.title}
                      </b>
                    )}
                  </span>
                  <span>{r.error ?? r.detail}</span>
                  <b>{r.status}</b>
                </div>
              ))}
            </div>
            {selected.length > limit && <button onClick={() => more(limit + 40)}>Xem thêm</button>}
          </>
        )}
        {busy && <p role="status">Đang kiểm tra…</p>}
      </div>
      {!done && (error || stale || m.invalid) && (
        <p className="vx-error" role="alert">
          {stale
            ? "Dữ liệu đã thay đổi. Quay lại và kiểm tra lại trước khi lưu."
            : m.invalid
              ? "Kho dữ liệu đang bị khóa."
              : error + " " + (error === "Chưa ghi dữ liệu." ? m.error : "")}
        </p>
      )}
      <footer>
        {leaving ? (
          <>
            <b>Bỏ phiên nhập này?</b>
            <button onClick={() => ask(false)}>Tiếp tục</button>
            <button onClick={close}>Bỏ phiên nhập</button>
          </>
        ) : done ? (
          <button className="vx-main" onClick={close}>
            Hoàn tất
          </button>
        ) : (
          <>
            <button disabled={busy} onClick={leave}>
              Đóng
            </button>
            {current && (
              <button
                disabled={busy}
                onClick={() => {
                  warn("");
                  if (batch) show(undefined);
                  else {
                    change([]);
                    pick(0);
                  }
                }}
              >
                {batch ? "Quay lại ghép cột" : "Chọn tệp khác"}
              </button>
            )}
            {batch ? (
              <button className="vx-main" onClick={save} disabled={!ready || !!bad.length || stale || m.invalid}>
                Xác nhận nhập {ready} hồ sơ
              </button>
            ) : current ? (
              <button className="vx-main" disabled={busy || !files.some((f) => f.enabled)} onClick={check}>
                Kiểm tra dữ liệu <ArrowRight size={16} />
              </button>
            ) : null}
          </>
        )}
      </footer>
    </dialog>
  );
}
