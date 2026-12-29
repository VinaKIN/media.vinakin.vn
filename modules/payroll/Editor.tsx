import { useEffect, useRef, useState } from "react";
import {
  Calculator,
  ChevronDown,
  Copy,
  Eye,
  PenLine,
  Check,
  Plus,
  ArrowRight,
  Info,
} from "lucide-react";
import {
  units,
  blank,
  component,
  examples,
  expression,
  fold,
  kinds,
  library,
  live,
  makeCode,
  natures,
  references,
  scopes,
  taxes,
  trial,
  types,
  usages,
  validateItem,
  visibility,
  type Item,
  type Op,
  builtin,
} from "./logic/catalog";
import { functions } from "./logic/formula";
import { Panel, UnitTree } from "./Panels";
import { cell, keys, headings } from "./logic/filter";
export function Syntax({ value }: { value: string }) {
  return (
    <span className="p-syntax">
      {value.split(/([A-ZĐ_][A-ZĐ0-9_]*|[=<>+*/%()-])/gi).map((v, i) => (
        <span
          key={i}
          className={
            /^[=<>+*/%()-]$/.test(v)
              ? "p-op"
              : /^[A-ZĐ_]/i.test(v)
                ? "p-ref"
                : ""
          }
        >
          {v}
        </span>
      ))}
    </span>
  );
}
function Formula({
  label,
  value,
  set,
  items,
}: {
  label: string;
  value: string;
  set: (s: string) => void;
  items: Item[];
}) {
  const [open, toggle] = useState(false),
    [pos, at] = useState(0),
    [index, pick] = useState(0);
  const ref = useRef<HTMLInputElement>(null);
  const before = value.slice(0, pos);
  const prefix = before.match(/[\p{L}0-9_ ]+$/u)?.[0] ?? "";
  const term = fold(prefix),
    start = pos - prefix.length;
  const suggestions = [
    ...items.filter(live).map((r) => [r.name, r.code]),
    ...functions.map((f) => ["Hàm " + f, f + "("]),
  ]
    .filter(
      ([name, code]) => fold(name).includes(term) || fold(code).includes(term),
    )
    .sort(
      (a, b) =>
        Number(fold(b[1]).startsWith(term)) -
        Number(fold(a[1]).startsWith(term)),
    )
    .slice(0, 7);
  const show = open && suggestions.length > 0;
  function insert(code: string) {
    const head =
      (value.startsWith("=") ? "" : "=") + value.slice(0, start) + code;
    set(head + value.slice(pos));
    toggle(false);
    requestAnimationFrame(() => {
      ref.current?.focus();
      ref.current?.setSelectionRange(head.length, head.length);
      toggle(false);
    });
  }
  return (
    <div className="p-fx">
      <b>{label}</b>
      <input
        ref={ref}
        type="text"
        autoComplete="off"
        spellCheck={false}
        role="combobox"
        aria-expanded={show}
        aria-label={label}
        aria-controls={
          show ? "suggest-" + label.replaceAll(" ", "-") : undefined
        }
        maxLength={600}
        placeholder="= Nhập mã, tên hoặc hàm"
        value={value}
        onFocus={(e) => {
          at(e.target.selectionStart ?? 0);
          pick(0);
          toggle(true);
        }}
        onClick={(e) => {
          at(e.currentTarget.selectionStart ?? 0);
          pick(0);
          toggle(true);
        }}
        onBlur={() => toggle(false)}
        onChange={(e) => {
          const s = e.target.value;
          at(e.target.selectionStart ?? 0);
          pick(0);
          toggle(s.length === 0 || /[\p{L}_ =]$/u.test(s));
          set(s);
        }}
        onKeyDown={(e) => {
          if (!show) return;
          if (e.key === "Escape") {
            e.preventDefault();
            e.stopPropagation();
            toggle(false);
          }
          if (["ArrowUp", "ArrowDown"].includes(e.key)) {
            e.preventDefault();
            pick(
              (index + (e.key === "ArrowUp" ? -1 : 1) + suggestions.length) %
                suggestions.length,
            );
          }
          if (e.key === "Enter" || (e.key === "Tab" && term)) {
            e.preventDefault();
            insert(suggestions[index]?.[1] ?? suggestions[0][1]);
          }
        }}
      />
      {show && (
        <div
          className="p-suggest"
          id={"suggest-" + label.replaceAll(" ", "-")}
          role="listbox"
        >
          {suggestions.map(([n, c], i) => (
            <button
              key={c}
              type="button"
              role="option"
              tabIndex={-1}
              aria-selected={index === i}
              onMouseDown={(e) => e.preventDefault()}
              onClick={() => insert(c)}
            >
              {n}
              <small>{c}</small>
            </button>
          ))}
        </div>
      )}
      {value && <Syntax value={value} />}
    </div>
  );
}
function Selector<T extends string>({
  label,
  value,
  list,
  set,
  locked,
}: {
  label: string;
  value: T;
  list: readonly T[];
  set: (v: T) => void;
  locked?: boolean;
}) {
  return (
    <label>
      {label}
      <select
        aria-label={label}
        value={value}
        disabled={locked}
        onChange={(e) => set(e.target.value as T)}
      >
        {list.map((k) => (
          <option key={k}>{k}</option>
        ))}
      </select>
    </label>
  );
}
function Simulation({ r, items }: { r: Item; items: Item[] }) {
  const [input, set] = useState<Record<string, string>>({});
  let codes: string[] = [],
    result = "",
    error = "";
  const data = { ...examples, ...input };
  try {
    codes = references(r);
    if (r.mode !== "Cộng tổng" && (builtin(r) || !expression(r)))
      codes = [r.code, ...codes].filter(Boolean);
    result = trial(r, items, data);
  } catch (e) {
    error = (e as Error).message;
  }
  return (
    <section className="p-sim">
      <h3>
        <Calculator />
        Tính thử <span className="p-tag">Minh họa</span>
      </h3>
      <p>
        {r.mode === "Cộng tổng"
          ? "Nhập các số cách nhau bằng dấu chấm phẩy cho phạm vi đã chọn."
          : "Thử với giá trị đầu vào của từng mã. Nhập 0,1 cho tỷ lệ 10%."}
      </p>
      {codes.map((k) => (
        <label key={k}>
          {items.find((x) => x.code === k)?.name ?? k}
          <input
            maxLength={150}
            aria-label={"Thử " + k}
            value={data[k] ?? ""}
            placeholder="Nhập giá trị mẫu"
            onChange={(e) => set({ ...input, [k]: e.target.value })}
          />
        </label>
      ))}
      <output aria-live="polite">
        {error || result || "Nhập một giá trị"}
      </output>
      <small>Chỉ dùng để đối chiếu. Không ghi vào bảng lương.</small>
    </section>
  );
}
export type Draft = { current: Item; original?: Item; readOnly?: boolean };
export function duplicate(r: Item): Draft {
  return {
    current: {
      ...r,
      code: "",
      origin: "Tự thêm",
      mode: r.mode === "Mặc định" ? "Công thức" : r.mode,
      status: "Đang theo dõi",
      name: r.name.slice(0, 168) + " (bản sao)",
    },
  };
}
export function Editor({
  draft,
  items,
  editable,
  busy,
  error,
  save,
  close,
  switchTo,
  remove,
}: {
  remove: () => void;
  draft: Draft;
  items: Item[];
  editable: boolean;
  busy: boolean;
  error: string;
  save: (op: Op, more: boolean) => void;
  close: () => void;
  switchTo: (d: Draft) => void;
}) {
  const [r, set] = useState(draft.current),
    [manual, manualCode] = useState(!!draft.original),
    [discard, ask] = useState(false),
    [problem, report] = useState(""),
    [simulate, toggle] = useState(false);
  const [submitted, submitAttempt] = useState(false);
  const scroll = useRef<HTMLDivElement>(null);
  const dirty = JSON.stringify(r) !== JSON.stringify(draft.current);
  useEffect(() => {
    if (!dirty) return;
    function guard(e: BeforeUnloadEvent) {
      e.preventDefault();
    }
    window.addEventListener("beforeunload", guard);
    return () => window.removeEventListener("beforeunload", guard);
  }, [dirty]);
  const back = () => {
    if (!busy) {
      if (dirty) ask(true);
      else close();
    }
  };
  const locked = r.origin === "Mặc định",
    other = r.nature === "Khác",
    income = r.nature === "Thu nhập",
    partial = income && r.tax === taxes[2];
  const used = draft.original ? usages(items, draft.original.code) : [];
  const update = (patch: Partial<Item>) => {
    report("");
    set({ ...r, ...patch });
  };
  const fx = (key: "cap" | "formula" | "taxable" | "exempt", label: string) => (
    <Formula
      label={label}
      value={r[key]}
      items={items}
      set={(s) => update({ [key]: s })}
    />
  );
  function submit(more: boolean) {
    submitAttempt(true);
    try {
      const item = {
        ...r,
        name: r.name.trim(),
        code: r.code.trim(),
        formula: r.formula.trim(),
        cap: r.cap.trim(),
        taxable: r.taxable.trim(),
        exempt: r.exempt.trim(),
      };
      validateItem(item, items, draft.original?.code);
      save(
        {
          action: "save",
          item: component.parse(item),
          previous: draft.original?.code,
        },
        more,
      );
    } catch (e) {
      report((e as Error).message);
      scroll.current?.scrollIntoView({ block: "start" });
    }
  }
  const feedback = (problem || error) && <p role="alert">{problem || error}</p>;
  if (draft.readOnly)
    return (
      <Panel
        side
        title={r.name}
        close={back}
        footer={
          <>
            <button onClick={close}>Quay lại</button>
            {editable && (
              <>
                <button className="p-remove" onClick={remove}>
                  Xóa
                </button>
                <button onClick={() => switchTo(duplicate(r))}>
                  <Copy />
                  Nhân bản
                </button>
                <button
                  className="p-primary"
                  onClick={() => switchTo({ ...draft, readOnly: false })}
                >
                  <PenLine />
                  Sửa
                </button>
              </>
            )}
          </>
        }
      >
        <div className="p-row">
          <span className="p-tag">{r.origin}</span>
          <span className="p-tag">{r.status}</span>
        </div>
        <button className="p-try" onClick={() => toggle(!simulate)}>
          <Calculator />
          {simulate ? "Đóng tính thử" : "Tính thử với số mẫu"}
          <ArrowRight />
        </button>
        {simulate && <Simulation r={r} items={items} />}
        <dl>
          {keys.map((k) => (
            <div className="p-pair" key={k}>
              <dt>{headings[k]}</dt>
              <dd>
                {k === "formula" ? (
                  <Syntax value={expression(r) || "Nhập theo kỳ"} />
                ) : (
                  cell(r, k) || "—"
                )}
              </dd>
            </div>
          ))}
        </dl>
        <h3>Đang sử dụng</h3>
        <p>
          {used.join(", ") || "Chưa có công thức hay phiếu mẫu tham chiếu."}
        </p>
      </Panel>
    );
  return (
    <Panel
      wide
      title={draft.original ? "Sửa thành phần" : "Thêm thành phần"}
      close={back}
      footer={
        <>
          {feedback}
          <button disabled={busy} onClick={back}>
            Hủy bỏ
          </button>
          {!draft.original && (
            <button disabled={busy} onClick={() => submit(true)}>
              <Plus />
              Lưu và thêm
            </button>
          )}
          <button
            className="p-primary"
            disabled={busy}
            onClick={() => submit(false)}
          >
            <Check />
            {busy ? "Đang lưu…" : "Lưu"}
          </button>
        </>
      }
    >
      <div className="p-editor" ref={scroll}>
        <div className="p-row">
          <span className="p-tag">Nguồn tạo · {r.origin}</span>
          <small>* Bắt buộc</small>
        </div>
        <h3>Thông tin thành phần</h3>
        <div className="p-fields">
          <label>
            Tên thành phần *
            <input
              aria-invalid={submitted && !r.name.trim()}
              data-first
              maxLength={180}
              value={r.name}
              placeholder="Ví dụ · Phụ cấp công trình"
              onChange={(e) =>
                update({
                  name: e.target.value,
                  ...(!manual ? { code: makeCode(e.target.value) } : {}),
                })
              }
            />
            {submitted && !r.name.trim() && (
              <small className="p-validation">Không được để trống</small>
            )}
          </label>
          <label>
            Mã thành phần *
            <input
              aria-invalid={submitted && !r.code.trim()}
              maxLength={100}
              disabled={locked}
              value={r.code}
              onChange={(e) => {
                manualCode(true);
                update({ code: e.target.value.toUpperCase() });
              }}
              placeholder="Mã viết liền"
            />
            {submitted && !r.code.trim() && (
              <small className="p-validation">Không được để trống</small>
            )}
          </label>
          <label>
            Tên tiếng Anh
            <input
              maxLength={180}
              value={r.english}
              onChange={(e) => update({ english: e.target.value })}
            />
          </label>
          <Selector
            label="Loại thành phần *"
            value={r.type}
            list={types}
            locked={locked}
            set={(type) => update({ type })}
          />
        </div>
        <details className="p-unit">
          <summary aria-invalid={submitted && !r.units.length}>
            Đơn vị áp dụng * · {r.units.join(", ") || "Chọn đơn vị"}{" "}
            <ChevronDown />
          </summary>
          <UnitTree
            value={r.units}
            change={(v) =>
              update({ units: units.filter((x) => v.includes(x)) })
            }
          />
        </details>
        {submitted && !r.units.length && (
          <small className="p-validation">Chọn đơn vị áp dụng</small>
        )}
        {r.units.length > 0 && (
          <div className="p-row p-unit-tags">
            {r.units.map((u) => (
              <button
                key={u}
                aria-label={"Bỏ " + u}
                onClick={() =>
                  update({ units: r.units.filter((v) => v !== u) })
                }
              >
                {u} ×
              </button>
            ))}
          </div>
        )}
        <h3>Cách tính</h3>
        <div className="p-fields">
          <Selector
            label="Tính chất *"
            value={r.nature}
            list={natures}
            locked={locked}
            set={(nature) =>
              update({
                nature,
                kind: "Tiền tệ",
                tax: taxes[0],
                taxable: "",
                exempt: "",
                reduction: false,
                ...(nature === "Khác" ? { cap: "", exceed: false } : {}),
              })
            }
          />
          <Selector
            label="Kiểu giá trị"
            value={r.kind}
            list={kinds}
            locked={!other}
            set={(kind) =>
              update({
                kind,
                ...(["Ngày", "Chữ"].includes(kind)
                  ? { mode: "Công thức", target: "" }
                  : {}),
              })
            }
          />
        </div>
        {income ? (
          <Selector
            label="Tùy chọn thuế"
            value={r.tax}
            list={taxes}
            set={(tax) => update({ tax, exempt: "", taxable: "" })}
          />
        ) : (
          <label className="p-check">
            <input
              type="checkbox"
              checked={r.reduction}
              disabled={locked}
              onChange={(e) => update({ reduction: e.target.checked })}
            />
            Giảm trừ khi tính thuế
          </label>
        )}
        {!other && (
          <>
            {fx("cap", "Định mức")}
            <label
              className="p-check"
              title="Nếu bỏ chọn, kết quả được giới hạn ở định mức."
            >
              <input
                type="checkbox"
                checked={r.exceed}
                onChange={(e) => update({ exceed: e.target.checked })}
              />
              Cho phép giá trị tính vượt quá định mức
            </label>
          </>
        )}
        <div className="p-buttons">
          {(["Công thức", "Cộng tổng", "Mặc định"] as const).map((m) =>
            (m === "Mặc định" && !locked) ||
            (m === "Cộng tổng" && ["Chữ", "Ngày"].includes(r.kind)) ? null : (
              <button
                key={m}
                aria-pressed={r.mode === m}
                onClick={() =>
                  update({
                    mode: m,
                    formula:
                      m === "Mặc định"
                        ? (library.find((i) => i.code === r.code)?.formula ??
                          "")
                        : m === "Cộng tổng"
                          ? ""
                          : r.formula,
                    target: "",
                  })
                }
              >
                {m}
              </button>
            ),
          )}
        </div>
        {r.mode === "Công thức" ? (
          <>
            {fx("formula", "Giá trị")}
            <small>
              Gõ = và tên hoặc mã. Để trống nếu nhập theo kỳ. Dùng dấu chấm cho
              số thập phân.
            </small>
          </>
        ) : r.mode === "Mặc định" ? (
          <p>
            <Info /> Theo công thức mặc định · {r.formula || "Dữ liệu nguồn"}
          </p>
        ) : (
          <div className="p-fields">
            <Selector
              label="Phạm vi cộng"
              list={scopes}
              value={r.scope}
              set={(scope) => update({ scope })}
            />
            <label>
              Thành phần để cộng
              <select
                value={r.target}
                onChange={(e) => update({ target: e.target.value })}
              >
                <option value="">Chọn thành phần</option>
                {items
                  .filter(
                    (i) =>
                      live(i) &&
                      i.code !== r.code &&
                      !["Ngày", "Chữ"].includes(i.kind),
                  )
                  .map((i) => (
                    <option key={i.code} value={i.code}>
                      {i.name}
                    </option>
                  ))}
              </select>
            </label>
          </div>
        )}
        {partial && (
          <>
            <p>Nhập một phần. Phần còn lại sẽ tính từ tổng giá trị.</p>
            <div className="p-fields">
              {fx("taxable", "Phần chịu thuế")}
              {fx("exempt", "Phần miễn thuế")}
            </div>
          </>
        )}
        <button className="p-try" onClick={() => toggle(!simulate)}>
          <Eye />
          {simulate ? "Đóng tính thử" : "Tính thử công thức"} <ArrowRight />
        </button>
        {simulate && <Simulation r={r} items={items} />}
        <Selector
          label="Hiển thị trên phiếu lương"
          value={r.visible}
          list={visibility}
          set={(visible) => update({ visible })}
        />
        <label>
          Mô tả
          <textarea
            maxLength={800}
            value={r.note}
            onChange={(e) => update({ note: e.target.value })}
          />
        </label>
        {used.length > 0 && <p>Ảnh hưởng tới {used.join(", ")}</p>}
      </div>
      {discard && (
        <Panel
          title="Thoát và không lưu?"
          compact
          close={() => ask(false)}
          footer={
            <>
              <button onClick={() => ask(false)}>Ở lại</button>
              <button className="p-danger" onClick={close}>
                Thoát, không lưu
              </button>
            </>
          }
        >
          <p>Dữ liệu đang nhập sẽ không được lưu.</p>
        </Panel>
      )}
    </Panel>
  );
}
export function createDraft(): Draft {
  return { current: blank() };
}
