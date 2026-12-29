import { useEffect, useRef, useState } from "react";
import {
  Calculator,
  ArrowLeft,
  Languages,
  Ellipsis,
  Variable,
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
export function FormulaEditor({
  label,
  value,
  set,
  items,
  disabled = false,
}: {
  label: string;
  value: string;
  set: (s: string) => void;
  items: Item[];
  disabled?: boolean;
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
  const show = open && suggestions.length > 0 && !disabled;
  const listId = "suggest-" + label.replaceAll(" ", "-");
  const [needle, search] = useState("");
  const parameters = items
    .filter(
      (i) => live(i) && fold(i.name + " " + i.code).includes(fold(needle)),
    )
    .slice(0, 6);
  function insert(code: string, exact = false) {
    const from = exact ? (ref.current?.selectionStart ?? value.length) : start;
    const head =
      (value.startsWith("=") ? "" : "=") + value.slice(0, from) + code;
    const end = ref.current?.selectionEnd ?? pos;
    if (head.length + value.length - end > 600) return;
    set(head + value.slice(end));
    at(head.length);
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
        onDragOver={(e) => {
          if (e.dataTransfer.types.includes("application/x-pay-code")) {
            e.preventDefault();
            e.currentTarget.dataset.drop = "true";
          }
        }}
        onDragLeave={(e) => delete e.currentTarget.dataset.drop}
        onDrop={(e) => {
          e.preventDefault();
          delete e.currentTarget.dataset.drop;
          const code = e.dataTransfer.getData("application/x-pay-code");
          if (!disabled && items.some((x) => live(x) && x.code === code))
            insert(code, true);
        }}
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
        disabled={disabled}
        aria-activedescendant={show ? listId + "-" + index : undefined}
        placeholder={
          label.startsWith("Phần ")
            ? "Chỉ cần nhập giá trị cho 1 trong 2 phần chịu thuế và miễn thuế"
            : "Tự động gợi ý công thức và tham số khi gõ"
        }
        onSelect={(e) => at(e.currentTarget.selectionStart ?? 0)}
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
          toggle(
            /[\p{L}_ =]$/u.test(
              s.slice(0, e.target.selectionStart ?? s.length),
            ),
          );
          set(s);
        }}
        onKeyDown={(e) => {
          if ((e.key === "ArrowDown" || e.key === "ArrowUp") && !show) {
            e.preventDefault();
            toggle(true);
            pick(0);
            return;
          }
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
          if (e.key === "Enter" || (e.key === "Tab" && !e.shiftKey && term)) {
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
              id={listId + "-" + i}
              tabIndex={-1}
              aria-selected={index === i}
              onMouseDown={(e) => e.preventDefault()}
              onClick={() => insert(c)}
            >
              <Variable />
              <b>{n}</b>
              <small>({c})</small>
            </button>
          ))}
        </div>
      )}
      {value && <Syntax value={value} />}
      {label === "Giá trị" && !disabled && (
        <details className="pa-formulas">
          <summary>Kéo thả tham số</summary>
          <input
            aria-label="Tìm tham số"
            placeholder="Tìm tên hoặc mã"
            value={needle}
            onChange={(e) => search(e.target.value)}
          />
          <small>Chọn hoặc kéo mã vào công thức để chèn tại con trỏ.</small>
          <div className="pa-choices">
            {parameters.map((x) => (
              <button
                type="button"
                key={x.code}
                title={x.name}
                draggable
                onDragStart={(e) =>
                  e.dataTransfer.setData("application/x-pay-code", x.code)
                }
                onClick={() => insert(x.code, true)}
              >
                {x.code}
              </button>
            ))}
            {!parameters.length && <span>Không tìm thấy tham số</span>}
          </div>
        </details>
      )}
    </div>
  );
}
function Choices<T extends string>({
  label,
  value,
  list,
  set,
}: {
  label: string;
  value: T;
  list: readonly T[];
  set: (x: T) => void;
}) {
  return (
    <div className="pc12-choices" role="radiogroup" aria-label={label}>
      <b>{label}</b>
      <div className="p-row">
        {list.map((x) => (
          <label key={x} className="p-check">
            <input
              type="radio"
              name={label}
              checked={x === value}
              onChange={() => set(x)}
            />
            {x === "Khi khác 0" ? "Chỉ hiển thị nếu giá trị khác 0" : x}
          </label>
        ))}
      </div>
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
      {!!codes.length && (
        <div className="pa-flow">
          <span>{codes.join(", ")}</span> → <b>{r.code || "Thành phần mới"}</b>
        </div>
      )}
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
  const [quick, unitDialog] = useState(false),
    [selection, choose] = useState<string[]>(r.units);
  const [englishHint, hint] = useState("");
  const [submitted, submitAttempt] = useState(false);
  const scroll = useRef<HTMLDivElement>(null);
  const [invalid, identify] = useState("");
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
    identify("");
    set({ ...r, ...patch });
  };
  const fx = (key: "cap" | "formula" | "taxable" | "exempt", label: string) => (
    <FormulaEditor
      label={label}
      disabled={
        key === "taxable" ? !!r.exempt : key === "exempt" ? !!r.taxable : false
      }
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
      const reason = (e as Error).message;
      const field = !r.name.trim()
        ? "name"
        : !r.units.length
          ? "unit"
          : !r.code.trim() || /^Mã |^Không thể đổi mã/.test(reason)
            ? "code"
            : "formula";
      identify(field);
      requestAnimationFrame(() => {
        const root = scroll.current;
        const target = root?.querySelector<HTMLElement>(
          field === "formula"
            ? '[aria-label="Giá trị"], .p-fx input:not(:disabled), [aria-invalid=true]'
            : '[data-pay-field="' + field + '"]',
        );
        const focus = target ?? root;
        focus?.scrollIntoView({ block: target ? "center" : "start" });
        target?.focus({ preventScroll: true });
      });
    }
  }
  const feedback = (problem || error) && <p role="alert">{problem || error}</p>;
  if (draft.readOnly)
    return (
      <Panel
        wide
        title={r.name}
        close={back}
        heading={
          <>
            <button className="p-icon" aria-label="Quay lại" onClick={back}>
              <ArrowLeft />
            </button>
            <h2>{r.name}</h2>
            {editable && (
              <>
                <button
                  className="p-primary"
                  onClick={() => switchTo({ ...draft, readOnly: false })}
                >
                  <PenLine />
                  Sửa
                </button>
                <details className="p-extra">
                  <summary aria-label="Chức năng khác" title="Chức năng khác">
                    <Ellipsis />
                  </summary>
                  <div className="p-fly">
                    <button onClick={() => switchTo(duplicate(r))}>
                      <Copy />
                      Nhân bản
                    </button>
                    <button className="p-remove" onClick={remove}>
                      Xóa
                    </button>
                  </div>
                </details>
              </>
            )}
          </>
        }
      >
        <div className="pc12-detail">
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
                    cell(r, k) || "_"
                  )}
                  {k === "units" && editable && (
                    <button
                      className="p-icon"
                      aria-label="Sửa nhanh đơn vị"
                      onClick={() => {
                        choose(r.units);
                        unitDialog(true);
                      }}
                    >
                      <PenLine />
                    </button>
                  )}
                </dd>
              </div>
            ))}
          </dl>
          {!other && (
            <p>
              Cho phép giá trị tính vượt quá định mức ·{" "}
              {r.exceed ? "Có" : "Không"}
            </p>
          )}
          {partial && (
            <p>
              Phần {r.taxable ? "chịu thuế" : "miễn thuế"}{" "}
              <Syntax value={r.taxable || r.exempt} />
            </p>
          )}
          <h3>Đang sử dụng</h3>
          <p>
            {used.join(", ") || "Chưa có công thức hay phiếu mẫu tham chiếu."}
          </p>
        </div>
        {quick && (
          <Panel
            compact
            title="Sửa nhanh đơn vị"
            close={() => {
              if (!busy) unitDialog(false);
            }}
            footer={
              <>
                {feedback}
                <button disabled={busy} onClick={() => unitDialog(false)}>
                  Hủy bỏ
                </button>
                <button
                  className="p-primary"
                  disabled={busy || !selection.length}
                  onClick={() =>
                    save(
                      {
                        action: "save",
                        previous: r.code,
                        item: {
                          ...r,
                          units: units.filter((u) => selection.includes(u)),
                        },
                      },
                      false,
                    )
                  }
                >
                  Lưu
                </button>
              </>
            }
          >
            <UnitTree value={selection} change={choose} />
          </Panel>
        )}
      </Panel>
    );
  return (
    <Panel
      wide
      title={draft.original ? "Sửa thành phần" : "Thêm thành phần"}
      heading={
        <>
          <button className="p-icon" aria-label="Quay lại" onClick={back}>
            <ArrowLeft />
          </button>
          <h2>{draft.original ? "Sửa thành phần" : "Thêm thành phần"}</h2>
        </>
      }
      close={back}
      footer={
        <>
          {feedback}
          <button disabled={busy} onClick={back}>
            Hủy bỏ
          </button>
          {!draft.original && (
            <button
              className="pc12-outline"
              disabled={busy}
              onClick={() => submit(true)}
            >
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
      <div className="p-editor" data-error-field={invalid} ref={scroll}>
        <div className="p-row">
          <span className="p-tag">{r.origin}</span>
          <small>* Bắt buộc</small>
        </div>
        <h3>Thông tin thành phần</h3>
        <div className="p-fields">
          <label>
            Tên thành phần *
            <input
              data-pay-field="name"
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
            Tên tiếng Anh
            <span className="pc12-language">
              <input
                aria-label="Tên tiếng Anh"
                maxLength={180}
                value={r.english}
                onChange={(e) => {
                  update({ english: e.target.value });
                  hint("");
                }}
              />
              {draft.original && (
                <button
                  type="button"
                  className="p-icon"
                  title="Tra tên tiếng Anh trong từ điển trên máy"
                  aria-label="Gợi ý tiếng Anh"
                  onClick={() => {
                    const words: Record<string, string> = {
                      bhxh: "Social insurance",
                      bhyt: "Health insurance",
                      bhtn: "Unemployment insurance",
                      "cong doan phi": "Union dues",
                      "luong co ban": "Basic salary",
                      "tong thu nhap": "Total income",
                      "tong khau tru": "Total deductions",
                      "thuc linh": "Net pay",
                      "tam ung": "Advance",
                      "ho ten": "Full name",
                      "luong ky nay": "Current salary",
                      "phu cap": "Allowance",
                      "tien thuong": "Bonus",
                    };
                    hint(
                      words[fold(r.name)] ??
                        "Chưa có trong từ điển. Vui lòng nhập tên tiếng Anh.",
                    );
                  }}
                >
                  <Languages />
                </button>
              )}
            </span>
            {englishHint && (
              <small role="status">
                {englishHint}{" "}
                {!englishHint.startsWith("Chưa") && (
                  <button
                    onClick={() => {
                      update({ english: englishHint });
                      hint("");
                    }}
                  >
                    Dùng gợi ý
                  </button>
                )}
              </small>
            )}
          </label>
          <label>
            Mã thành phần *
            <input
              data-pay-field="code"
              aria-invalid={(submitted && !r.code.trim()) || invalid === "code"}
              maxLength={100}
              disabled={locked}
              value={r.code}
              onChange={(e) => {
                manualCode(true);
                update({ code: e.target.value.toUpperCase() });
              }}
              placeholder="Nhập mã viết liền"
            />
            {submitted && !r.code.trim() && (
              <small className="p-validation">Không được để trống</small>
            )}
          </label>
        </div>
        <details className="p-unit">
          <summary
            data-pay-field="unit"
            aria-invalid={submitted && !r.units.length}
          >
            Đơn vị áp dụng *{" "}
            <span>{r.units.length ? "Thay đổi đơn vị" : "Chọn đơn vị"}</span>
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
          <small className="p-validation">Không được để trống</small>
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
        <Selector
          label="Loại thành phần *"
          value={r.type}
          list={types}
          locked={locked}
          set={(type) => update({ type })}
        />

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
        </div>
        {income ? (
          <Choices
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
              Cho phép giá trị tính vượt quá định mức <Info />
            </label>
          </>
        )}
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

        <div
          className="pc12-choices"
          role="radiogroup"
          aria-label="Cách xác định giá trị"
        >
          <b>Cách xác định giá trị</b>
          <div>
            {(["Cộng tổng", "Công thức", "Mặc định"] as const).map((m) =>
              (m === "Mặc định" && !locked) ||
              (m === "Cộng tổng" && ["Chữ", "Ngày"].includes(r.kind)) ? null : (
                <label key={m} className="p-check">
                  <input
                    type="radio"
                    name="formula-mode"
                    checked={r.mode === m}
                    onChange={() =>
                      update({
                        mode: m,
                        formula:
                          m === "Mặc định"
                            ? (library.find((i) => i.code === r.code)
                                ?.formula ?? "")
                            : m === "Cộng tổng" || r.mode === "Mặc định"
                              ? ""
                              : r.formula,
                        target: "",
                      })
                    }
                  />
                  {m === "Cộng tổng"
                    ? "Tự động cộng tổng giá trị của các nhân viên"
                    : m === "Công thức"
                      ? "Tính theo công thức tự đặt"
                      : "Theo công thức mặc định của chương trình"}
                  {m === "Mặc định" && (
                    <span title="Dùng lại công thức gốc trong danh mục hệ thống.">
                      <Info />
                    </span>
                  )}
                </label>
              ),
            )}
          </div>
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
          <div className="p-fields pc12-aggregate">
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
                <option value="">Chọn thành phần lương để cộng giá trị</option>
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
            <small title="Phạm vi cộng" className="pc12-scope">
              <Info />{" "}
              {r.scope === scopes[0]
                ? "Nhân viên cùng đơn vị với người được tính."
                : r.scope === scopes[1]
                  ? "Nhân viên thuộc quyền quản lý."
                  : "Các đơn vị trong cơ cấu tổ chức."}
            </small>
          </div>
        )}
        {partial && (
          <>
            <p>
              <b>Trong đó:</b> Nhập một phần. Phần còn lại sẽ tính từ tổng giá
              trị.
            </p>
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
        <label>
          Mô tả
          <textarea
            maxLength={800}
            value={r.note}
            onChange={(e) => update({ note: e.target.value })}
          />
        </label>
        <Choices
          label="Hiển thị trên phiếu lương"
          value={r.visible}
          list={visibility}
          set={(visible) => update({ visible })}
        />
        <div className="p-pair">
          <b>Nguồn tạo</b>
          <span>{r.origin}</span>
        </div>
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
