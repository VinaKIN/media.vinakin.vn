import { useLayoutEffect, useRef, useState, type ReactNode } from "react";
import { Download, FileSpreadsheet, X } from "lucide-react";
import {
  maxFile,
  parseText,
  readSheets,
  writeXlsx,
  type Sheet,
} from "../../shared/data/logic/sheet";
import {
  fields,
  checkRows,
  defaults,
  match,
  peopleOptions,
  type Values,
} from "./logic/inputs";
import {
  fold,
  units,
  shifts,
  invalidate,
  type Book,
  type App,
  type Rule,
} from "./logic/model";

export type Context = {
  app: App;
  b: Book;
  period: string;
  today: string;
  save: (next: Book, msg: string, period?: string) => void;
  dirty: () => void;
};
export function Drawer({
  title,
  headerActions,
  children,
  close,
  dirty,
  error,
}: {
  title: string;
  headerActions?: ReactNode;
  children: ReactNode;
  close: () => void;
  dirty: boolean;
  error: string;
}) {
  const el = useRef<HTMLDialogElement>(null);
  const [ask, set] = useState(false);
  useLayoutEffect(() => {
    const node = el.current!;
    const opener = document.activeElement;
    node.showModal();
    return () => {
      node.close();
      if (opener instanceof HTMLElement && opener.isConnected) {
        opener.focus({ preventScroll: true });
      }
    };
  }, []);
  function leave() {
    if (ask) set(false);
    else if (dirty) set(true);
    else close();
  }
  return (
    <dialog
      className="ts-drawer"
      ref={el}
      aria-labelledby="ts-title"
      onCancel={(e) => {
        e.preventDefault();
        leave();
      }}
    >
      <div className="ts-top">
        <h2 id="ts-title">{title}</h2>
        {headerActions}
        <button aria-label="Đóng" className="ts-btn" onClick={leave}>
          <X size={18} />
        </button>
      </div>
      {ask && (
        <div className="ts-notice" role="alert">
          <b>Bỏ thay đổi chưa lưu?</b>
          <div className="ts-row">
            <button className="ts-btn" onClick={() => set(false)}>
              Tiếp tục sửa
            </button>
            <button className="ts-btn ts-main" onClick={close}>
              Bỏ thay đổi
            </button>
          </div>
        </div>
      )}
      {error && (
        <p className="ts-error" role="alert">
          {error}
        </p>
      )}
      <div inert={ask}>{children}</div>
    </dialog>
  );
}
export function download(filename: string, rows: string[][]) {
  const url = URL.createObjectURL(
    new Blob([writeXlsx([{ name: "Du lieu", rows }])], {
      type: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
    }),
  );
  const link = document.createElement("a");
  link.href = url;
  link.download = filename + ".xlsx";
  link.click();
  setTimeout(() => URL.revokeObjectURL(url), 10000);
}
export function Add({ app, b, period, today, save, dirty }: Context) {
  const list = fields(app, b, period, today);
  const [form, edit] = useState<Values>(() => defaults(list));
  const [tried, submit] = useState(false);
  const res = checkRows(app, b, list, [form]);
  return (
    <form
      noValidate
      onSubmit={(e) => {
        e.preventDefault();
        submit(true);
        if (res.ok) save(res.next, "Đã thêm một dòng.", form.period);
      }}
    >
      <div className="ts-body">
        <p>
          {
            {
              people:
                "Hồ sơ mới sẽ vào hàng chờ tiếp nhận. Hoàn tất bàn giao để phân công và lập lương.",
              workflow:
                "Mỗi báo giá tạo một nhiệm vụ. Khi kỹ thuật bàn giao, việc quay về đúng người kinh doanh.",
              payroll:
                "Một dòng cho mỗi nhân viên trong kỳ. Nhập số tiền nguyên đồng, không dùng dấu phân cách.",
            }[app]
          }
        </p>
        <div className="ts-grid">
          {list.map((f) => {
            const msg = tried && res.issues[0][f.key];
            const props = {
              value: form[f.key],
              required: true,
              "aria-label": f.label,
              "aria-invalid": !!msg,
              "aria-describedby": msg ? "err-" + f.key : undefined,
              onChange: (
                e: React.ChangeEvent<HTMLInputElement | HTMLSelectElement>,
              ) => {
                dirty();
                edit({ ...form, [f.key]: e.target.value });
              },
            };
            return (
              <label key={f.key}>
                {f.label}
                {f.options ? (
                  <select {...props}>
                    {Object.entries(f.options).map(([k, v]) => (
                      <option key={k} value={k}>
                        {v}
                      </option>
                    ))}
                  </select>
                ) : (
                  <input
                    {...props}
                    type={f.type ?? "text"}
                    min={f.min ?? 0}
                    max={f.max}
                    maxLength={100}
                    placeholder={f.example}
                  />
                )}
                {msg && (
                  <span className="ts-error" id={"err-" + f.key}>
                    {msg}
                  </span>
                )}
              </label>
            );
          })}
        </div>
        {app === "payroll" && (
          <small>
            Thêm dữ liệu sẽ yêu cầu đối soát lại 7 nguồn của kỳ này.
          </small>
        )}
      </div>
      <div className="ts-actions">
        <button className="ts-btn ts-main">Lưu mới</button>
      </div>
    </form>
  );
}
export function Importer({ app, b, period, today, save, dirty }: Context) {
  const list = fields(app, b, period, today);
  const [sheets, setSheets] = useState<Sheet[]>([]),
    [index, choose] = useState(0),
    [mapping, map] = useState<number[]>([]),
    [error, fail] = useState(""),
    [busy, setBusy] = useState(false),
    [paste, setPaste] = useState("");
  const sample = [list.map((f) => f.label), list.map((f) => f.example)];
  const [heads = [], ...data] = sheets[index]?.rows ?? [];
  function pick(all: Sheet[], i: number) {
    dirty();
    setSheets(all);
    choose(i);
    map(match(list, all[i]?.rows[0] ?? []));
    fail("");
  }
  async function load(file?: File) {
    if (!file || busy) return;
    setBusy(true);
    pick([], 0);
    try {
      if (file.size > maxFile) throw Error("Tệp vượt 10 MB.");
      const all = await readSheets(file.name, await file.arrayBuffer());
      if (!all.length) throw Error("Không có trang tính.");
      pick(all, 0);
    } catch (e) {
      fail(e instanceof Error ? e.message : "Không đọc được tệp.");
    } finally {
      setBusy(false);
    }
  }
  const problem = !data.length
    ? "Cần tiêu đề và ít nhất một dòng."
    : data.length > 500
      ? "Tối đa 500 dòng mỗi lần."
      : mapping.includes(-1) || new Set(mapping).size !== list.length
        ? "Ghép đủ cột, mỗi cột dùng một lần."
        : "";
  const rows = problem
    ? []
    : data.map((row) =>
        Object.fromEntries(list.map((f, i) => [f.key, row[mapping[i]] ?? ""])),
      );
  const result = checkRows(app, b, list, rows);
  const bad = result.issues.flatMap((v, i) =>
    Object.entries(v).map(([key, msg]) => [
      "" + (i + 2),
      list.find((f) => f.key === key)!.label,
      msg,
    ]),
  );
  return (
    <div>
      <div className="ts-body">
        <h3>1. Chọn dữ liệu mẫu</h3>
        <p>
          Chỉ dùng dữ liệu giả định. Tệp được đọc trên thiết bị, tối đa 10 MB và
          500 dòng. Mã bộ phận VP, CT, KHO và mã ca HC, CA_CT, CA_KHO.
        </p>
        <div className="ts-row">
          <button
            className="ts-btn"
            onClick={() => download("Mau-" + app, sample)}
          >
            <Download size={16} />
            Tải mẫu Excel
          </button>
          <button
            className="ts-btn"
            disabled={busy}
            onClick={() => pick([{ name: "Mẫu", rows: sample }], 0)}
          >
            Dùng dòng mẫu
          </button>
        </div>
        <label
          className="ts-drop"
          onDragOver={(e) => e.preventDefault()}
          onDrop={(e) => {
            e.preventDefault();
            void load(e.dataTransfer.files[0]);
          }}
        >
          <FileSpreadsheet /> Kéo tệp vào đây hoặc chọn XLSX, CSV
          <input
            type="file"
            accept=".xlsx,.csv,.tsv,.txt"
            disabled={busy}
            onChange={(e) => {
              void load(e.target.files?.[0]);
              e.target.value = "";
            }}
          />
        </label>
        <details>
          <summary>Dán bảng từ Excel</summary>
          <label>
            Nội dung có dòng tiêu đề
            <textarea
              rows={4}
              maxLength={250000}
              value={paste}
              onChange={(e) => {
                dirty();
                setPaste(e.target.value);
                setSheets([]);
              }}
            />
          </label>
          <button
            className="ts-btn"
            disabled={busy || !paste.trim()}
            onClick={() => {
              try {
                pick([{ name: "Đã dán", rows: parseText(paste) }], 0);
              } catch {
                fail("Kiểm tra dấu phân cách hoặc dấu nháy.");
              }
            }}
          >
            Đọc bảng
          </button>
        </details>
        {busy && <p role="status">Đang đọc tệp…</p>}
        {error && (
          <p className="ts-error" role="alert">
            {error}
          </p>
        )}
        {!!sheets.length && (
          <>
            <h3>2. Ghép cột</h3>
            {sheets.length > 1 && (
              <label>
                Trang tính
                <select
                  value={index}
                  onChange={(e) => pick(sheets, Number(e.target.value))}
                >
                  {sheets.map((s, i) => (
                    <option key={i} value={i}>
                      {s.name}
                    </option>
                  ))}
                </select>
              </label>
            )}
            <div className="ts-grid">
              {list.map((f, i) => (
                <label key={f.key}>
                  {f.label}
                  <select
                    value={mapping[i]}
                    onChange={(e) =>
                      map(
                        mapping.map((k, j) =>
                          j === i ? Number(e.target.value) : k,
                        ),
                      )
                    }
                  >
                    <option value={-1}>Chọn cột</option>
                    {heads.map((h, j) => (
                      <option value={j} key={j}>
                        {j + 1} · {h}
                      </option>
                    ))}
                  </select>
                </label>
              ))}
            </div>
            <h3>3. Kiểm tra trước khi lưu</h3>
            {problem ? (
              <p className="ts-error">{problem}</p>
            ) : (
              <>
                <p>
                  {data.length} dòng · {bad.length} lỗi.{" "}
                  {bad.length
                    ? "Sửa trong tệp và chọn lại. Chưa có dòng nào được lưu."
                    : "Xem trước tối đa 10 dòng."}
                </p>
                {bad.length > 0 && (
                  <button
                    className="ts-btn"
                    onClick={() =>
                      download("Loi-" + app, [
                        ["Dòng", "Trường", "Lỗi"],
                        ...bad,
                      ])
                    }
                  >
                    Tải danh sách lỗi
                  </button>
                )}
                {bad.slice(0, 10).map(([i, label, msg]) => (
                  <p className="ts-error" key={i + label}>
                    Dòng {i} · {label} · {msg}
                  </p>
                ))}
                <div className="ts-scroll">
                  <table>
                    <thead>
                      <tr>
                        {list.map((f) => (
                          <th key={f.key}>{f.label}</th>
                        ))}
                      </tr>
                    </thead>
                    <tbody>
                      {rows.slice(0, 10).map((r, i) => (
                        <tr key={i}>
                          {list.map((f) => (
                            <td key={f.key}>{r[f.key]}</td>
                          ))}
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </>
            )}
          </>
        )}
      </div>
      <div className="ts-actions">
        <button
          className="ts-btn ts-main"
          disabled={!result.ok || busy}
          onClick={() =>
            save(
              result.next,
              "Đã nhập " + data.length + " dòng.",
              rows[0]?.period,
            )
          }
        >
          Xác nhận nhập {data.length} dòng
        </button>
      </div>
    </div>
  );
}
const scopes = { org: "Bộ phận", title: "Chức danh", person: "Nhân viên" };
export function SettingsForm({ app, b, save, dirty, period }: Context) {
  const [c, edit] = useState(b.config);
  const [q, search] = useState("");
  const [scope, setScope] = useState<Rule["scope"]>("org");
  const [id, setId] = useState("");
  const [rules, setRules] = useState(c.rules);
  const targets: Values =
    scope === "org"
      ? units
      : scope === "person"
        ? peopleOptions(b)
        : Object.fromEntries(b.staff.map((p) => [p.title, p.title]));
  const value = id || Object.keys(targets)[0];
  const rule = rules.find((r) => r.scope === scope && r.value === value) ?? {
    scope,
    value,
    rate: 0,
    point: 0,
  };
  function change(patch: Partial<typeof c>) {
    dirty();
    edit({ ...c, ...patch });
  }
  function configure(patch: Partial<Rule>) {
    dirty();
    setRules([
      ...rules.filter((r) => r.scope !== scope || r.value !== value),
      { ...rule, ...patch },
    ]);
  }
  const group =
    app === "people"
      ? "Tiếp nhận · bộ phận và ca làm việc"
      : app === "workflow"
        ? "Hạn bàn giao · mục tiêu KPI và duyệt hủy"
        : "Công chuẩn · công thức lương hiệu suất theo bộ phận, chức danh và nhân viên";
  const count =
    app === "people"
      ? b.staff.filter((p) => p.phase < 2).length
      : app === "workflow"
        ? b.tasks.filter((t) => t.stage < 3 && t.cancel !== 3).length
        : b.entries.filter((e) => e.period === period).length;
  return (
    <form
      onSubmit={(e) => {
        e.preventDefault();
        const next = structuredClone(b);
        next.config = { ...c, rules };
        if (app === "payroll") {
          invalidate(next, 0);
          invalidate(next, 1);
        }
        save(next, "Đã lưu thiết lập.");
      }}
    >
      <div className="ts-body">
        <label>
          Tìm thiết lập
          <input
            type="search"
            value={q}
            onChange={(e) => search(e.target.value)}
            placeholder="Nhập tên mục"
          />
        </label>
        {!fold(group).includes(fold(q)) ? (
          <p>Không có kết quả. Hãy đổi từ khóa.</p>
        ) : (
          <>
            <h3>{group}</h3>
            {app === "people" && (
              <>
                <label>
                  Bộ phận mặc định
                  <select
                    value={c.org}
                    onChange={(e) =>
                      change({ org: e.target.value as typeof c.org })
                    }
                  >
                    {Object.entries(units).map(([k, v]) => (
                      <option key={k} value={k}>
                        {v}
                      </option>
                    ))}
                  </select>
                </label>
                <label>
                  Ca mặc định
                  <select
                    value={c.shift}
                    onChange={(e) =>
                      change({ shift: e.target.value as typeof c.shift })
                    }
                  >
                    {Object.entries(shifts).filter(([k]) => k).map(([k, v]) => (
                      <option key={k} value={k}>
                        {v}
                      </option>
                    ))}
                  </select>
                </label>
                <label className="ts-check">
                  <input
                    type="checkbox"
                    checked={c.requireHandover}
                    onChange={(e) =>
                      change({ requireHandover: e.target.checked })
                    }
                  />
                  Yêu cầu bước bàn giao sau xác minh hồ sơ
                </label>
              </>
            )}
            {app === "workflow" && (
              <>
                <label>
                  Hạn mặc định theo giờ, quy đổi sang ngày
                  <input
                    required
                    type="number"
                    min="1"
                    max="720"
                    value={c.hours}
                    onChange={(e) => change({ hours: +e.target.value })}
                  />
                </label>
                <label>
                  Mục tiêu điểm mỗi người / tháng
                  <input
                    required
                    type="number"
                    min="1"
                    max="10000"
                    value={c.target}
                    onChange={(e) => change({ target: +e.target.value })}
                  />
                </label>
                <label>
                  Duyệt hủy trước khi hoàn tất
                  <select
                    value={c.approval}
                    disabled={b.tasks.some(
                      (t) => t.cancel === 1 || t.cancel === 2,
                    )}
                    onChange={(e) =>
                      change({ approval: e.target.value as typeof c.approval })
                    }
                  >
                    <option value="manager">Quản lý kinh doanh</option>
                    <option value="two">Quản lý kinh doanh → Giám đốc</option>
                  </select>
                </label>
                <small>
                  Không đổi cấp khi đang có yêu cầu chờ duyệt. Hủy nhiệm vụ chỉ
                  ghi nhận trong Workflow, không sửa đơn hàng hoặc hoàn tiền.
                </small>
              </>
            )}
            {app === "payroll" && (
              <>
                <label>
                  Số công chuẩn
                  <input
                    required
                    type="number"
                    min="1"
                    max="31"
                    value={c.standard}
                    onChange={(e) => change({ standard: +e.target.value })}
                  />
                </label>
                <p>
                  Ưu tiên nhân viên → chức danh → bộ phận. Chỉ dùng một công
                  thức.
                </p>
                <div className="ts-grid">
                  <label>
                    Phạm vi
                    <select
                      value={scope}
                      onChange={(e) => {
                        setScope(e.target.value as Rule["scope"]);
                        setId("");
                      }}
                    >
                      {Object.entries(scopes).map(([k, v]) => (
                        <option key={k} value={k}>
                          {v}
                        </option>
                      ))}
                    </select>
                  </label>
                  <label>
                    Áp dụng cho
                    <select
                      value={value}
                      onChange={(e) => setId(e.target.value)}
                    >
                      {Object.entries(targets).map(([k, v]) => (
                        <option value={k} key={k}>
                          {v}
                        </option>
                      ))}
                    </select>
                  </label>
                  <label>
                    % lương theo công
                    <input
                      required
                      type="number"
                      min="0"
                      max="100"
                      value={rule.rate}
                      onChange={(e) => configure({ rate: +e.target.value })}
                    />
                  </label>
                  <label>
                    Đồng / điểm KPI
                    <input
                      required
                      type="number"
                      min="0"
                      max="10000000"
                      value={rule.point}
                      onChange={(e) => configure({ point: +e.target.value })}
                    />
                  </label>
                </div>
                {rules.includes(rule) ? (
                  <button
                    type="button"
                    className="ts-btn"
                    onClick={() => {
                      dirty();
                      setRules(rules.filter((r) => r !== rule));
                    }}
                  >
                    Bỏ công thức riêng
                  </button>
                ) : (
                  <small>
                    Chưa cấu hình. Thay đổi một hệ số để tạo công thức.
                  </small>
                )}
                {rules.map((r) => (
                  <small key={r.scope + r.value}>
                    {scopes[r.scope]} · {r.value} · {r.rate}% +{" "}
                    {r.point.toLocaleString("vi-VN")} đ/điểm
                  </small>
                ))}
              </>
            )}
            <div className="ts-box">
              <b>Tác động tới đâu?</b>
              <p>
                {
                  {
                    people:
                      "Mặc định dùng cho hồ sơ mới. Bước bàn giao áp dụng khi xác minh.",
                    workflow:
                      "Hạn áp dụng cho việc mới. Mục tiêu cập nhật bảng KPI. Quy trình áp dụng cho yêu cầu hủy mới.",
                    payroll:
                      "Tính lại các kỳ nháp, yêu cầu kiểm lại công và KPI. Phiếu đã chốt giữ nguyên.",
                  }[app]
                }
              </p>
              <small>
                Đang được dùng ở · {count}{" "}
                {app === "people"
                  ? "hồ sơ tiếp nhận"
                  : app === "workflow"
                    ? "việc đang mở"
                    : "dòng kỳ " + period}
              </small>
            </div>
          </>
        )}
      </div>
      <div className="ts-actions">
        <button
          className="ts-btn ts-main"
          disabled={!fold(group).includes(fold(q))}
        >
          Lưu thiết lập
        </button>
      </div>
    </form>
  );
}
