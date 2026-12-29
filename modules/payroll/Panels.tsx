import { useLayoutEffect, useRef, useState, type ReactNode } from "react";
import {
  X,
  ChevronRight,
  Check,
  Search,
  ArrowDown,
  ArrowUp,
  Pin,
  RotateCcw,
  Filter,
  Trash2,
  Building2,
} from "lucide-react";
import { units, fold, type Item } from "./logic/catalog";
import {
  cell,
  keys,
  headings,
  categorical,
  ops,
  type Rule,
  type Column,
  common,
} from "./logic/filter";
export function Panel({
  title,
  heading,
  children,
  close,
  footer,
  wide = false,
  side = false,
  compact = false,
}: {
  title: string;
  heading?: ReactNode;
  children: ReactNode;
  close: () => void;
  footer?: ReactNode;
  wide?: boolean;
  side?: boolean;
  compact?: boolean;
}) {
  const ref = useRef<HTMLDialogElement>(null);
  useLayoutEffect(() => {
    const d = ref.current!,
      origin = document.activeElement;
    d.showModal();
    d.querySelector<HTMLElement>("[data-first]")?.focus();
    return () => {
      d.close();
      if (origin instanceof HTMLElement) origin.focus({ preventScroll: true });
    };
  }, []);
  return (
    <dialog
      ref={ref}
      className={
        "pc modal73" +
        (side ? " slide" : "") +
        (wide ? " wide" : "") +
        (compact ? " small" : "")
      }
      aria-label={title}
      onCancel={(e) => {
        if (e.target !== e.currentTarget) return;
        e.stopPropagation();
        e.preventDefault();
        close();
      }}
      onClick={(e) => {
        if (e.target === ref.current) {
          const rect = e.currentTarget.getBoundingClientRect();
          if (
            e.clientX < rect.left ||
            e.clientX > rect.right ||
            e.clientY < rect.top ||
            e.clientY > rect.bottom
          )
            close();
        }
      }}
    >
      <div className="p-head">
        {heading ?? <h2>{title}</h2>}
        <button className="p-icon" aria-label="Đóng" onClick={close}>
          <X />
        </button>
      </div>
      <div className="p-scroll">{children}</div>
      {footer && <div className="p-foot">{footer}</div>}
    </dialog>
  );
}
export function UnitTree({
  value,
  change,
}: {
  value: string[];
  change: (v: string[]) => void;
}) {
  const [expanded, set] = useState(true),
    [inactive, include] = useState(value.includes(units[4]));
  return (
    <div className="p-tree">
      <div className="p-row">
        <button
          className="p-icon"
          aria-label="Thu mở đơn vị"
          aria-expanded={expanded}
          onClick={() => set(!expanded)}
        >
          <ChevronRight
            style={{ transform: expanded ? "rotate(90deg)" : "none" }}
          />
        </button>
        <label>
          <input
            type="checkbox"
            checked={value.includes(units[0])}
            onChange={(e) => change(e.target.checked ? [units[0]] : [])}
          />
          <Building2 />
          VinaKIN · Toàn công ty
        </label>
      </div>
      {expanded &&
        units.slice(1, inactive ? 5 : 4).map((x) => (
          <label key={x}>
            <input
              type="checkbox"
              checked={value.includes(x)}
              onChange={(e) =>
                change(
                  e.target.checked
                    ? [...value.filter((y) => y !== units[0]), x]
                    : value.filter((y) => y !== x),
                )
              }
            />
            {x}
          </label>
        ))}
      <label>
        <input
          type="checkbox"
          checked={inactive}
          onChange={(e) => {
            include(e.target.checked);
            if (!e.target.checked) change(value.filter((x) => x !== units[4]));
          }}
        />
        Hiển thị đơn vị ngừng theo dõi
      </label>
    </div>
  );
}
export function Criteria({
  items,
  initial,
  only,
  anchor,
  onApply,
  close,
}: {
  items: Item[];
  initial: Rule[];
  only?: Column;
  anchor?: HTMLButtonElement;
  onApply: (v: Rule[]) => void;
  close: () => void;
}) {
  const ref = useRef<HTMLElement>(null);
  const closeRef = useRef(close);
  useLayoutEffect(() => {
    closeRef.current = close;
  }, [close]);
  useLayoutEffect(() => {
    const el = ref.current;
    if (!el) return;
    function key(e: KeyboardEvent) {
      if (e.key === "Escape") closeRef.current();
    }
    function click(e: PointerEvent) {
      if (
        anchor &&
        !el?.contains(e.target as Node) &&
        !anchor.contains(e.target as Node)
      )
        closeRef.current();
    }
    function place() {
      if (!anchor || !el) return;
      const rect = anchor.getBoundingClientRect();
      el.style.left =
        Math.max(
          8,
          Math.min(
            innerWidth - el.offsetWidth - 8,
            rect.right - el.offsetWidth,
          ),
        ) + "px";
      el.style.top =
        Math.max(
          8,
          Math.min(innerHeight - el.offsetHeight - 8, rect.bottom + 6),
        ) + "px";
    }
    place();
    el.querySelector<HTMLElement>(
      anchor
        ? ".p-criteria input,.p-criteria select:last-child"
        : "input[type=search]",
    )?.focus({ preventScroll: true });
    document.addEventListener("keydown", key);
    document.addEventListener("pointerdown", click);
    window.addEventListener("resize", place);
    window.addEventListener("scroll", place, true);
    return () => {
      document.removeEventListener("keydown", key);
      document.removeEventListener("pointerdown", click);
      window.removeEventListener("resize", place);
      window.removeEventListener("scroll", place, true);
      anchor?.focus({ preventScroll: true });
    };
  }, [anchor]);
  const make = (key: Column): Rule => ({
    key,
    op: categorical(key) ? "Bằng" : "Chứa",
    value: "",
  });
  const [rules, set] = useState(
      only ? [initial.find((v) => v.key === only) ?? make(only)] : initial,
    ),
    [q, search] = useState("");
  const update = (r: Rule) => set([...rules.filter((x) => x.key !== r.key), r]);
  const apply = (v: Rule[]) => {
    onApply(only ? [...initial.filter((x) => x.key !== only), ...v] : v);
    close();
  };
  return (
    <section
      ref={ref}
      className={only ? "p-filter p-popover" : "p-filter"}
      aria-label={only ? "Lọc " + headings[only] : "Bộ lọc"}
    >
      <div className="p-row">
        <Filter />
        <b>{only ? "Lọc " + headings[only] : "Bộ lọc"}</b>
        <button
          className="p-icon p-push"
          aria-label="Đóng bộ lọc"
          onClick={close}
        >
          <X />
        </button>
      </div>
      {!only && (
        <input
          type="search"
          aria-label="Tìm trường lọc"
          value={q}
          onChange={(e) => search(e.target.value)}
          placeholder="Tìm trường lọc"
        />
      )}
      <div className="p-criteria">
        {(only
          ? [only]
          : keys.filter((k) => fold(headings[k]).includes(fold(q)))
        ).map((k) => {
          const r = rules.find((x) => x.key === k),
            list = categorical(k);
          return (
            <div key={k}>
              {!only && (
                <label>
                  <input
                    type="checkbox"
                    checked={!!r}
                    onChange={() =>
                      r
                        ? set(rules.filter((x) => x.key !== k))
                        : update(make(k))
                    }
                  />
                  {headings[k]}
                </label>
              )}
              {r && (
                <>
                  <select
                    aria-label={"Toán tử " + headings[k]}
                    value={r.op}
                    onChange={(e) =>
                      update({ ...r, op: e.target.value as Rule["op"] })
                    }
                  >
                    {ops
                      .filter((o) => !list || o === "Bằng" || o === "Khác")
                      .map((s) => (
                        <option key={s}>{s}</option>
                      ))}
                  </select>
                  {list ? (
                    <select
                      aria-label={"Giá trị " + headings[k]}
                      value={r.value}
                      onChange={(e) => update({ ...r, value: e.target.value })}
                    >
                      <option value="">Chọn giá trị</option>
                      {[
                        ...new Set(
                          items.map((i) => cell(i, k)).filter(Boolean),
                        ),
                      ].map((s) => (
                        <option key={s}>{s}</option>
                      ))}
                    </select>
                  ) : (
                    !r.op.endsWith("rống") && (
                      <input
                        maxLength={600}
                        aria-label={"Giá trị " + headings[k]}
                        value={r.value}
                        placeholder="Nhập giá trị"
                        onChange={(e) =>
                          update({ ...r, value: e.target.value })
                        }
                      />
                    )
                  )}
                </>
              )}
            </div>
          );
        })}
      </div>
      <div className="p-row">
        <button onClick={() => apply([])}>Bỏ lọc</button>
        {only && <button onClick={close}>Hủy</button>}
        <button
          className="p-primary p-push"
          disabled={rules.some(
            (r) => !r.op.endsWith("rống") && !r.value.trim(),
          )}
          onClick={() => apply(rules)}
        >
          Áp dụng
        </button>
      </div>
    </section>
  );
}
export type Layout = {
  order: Column[];
  shown: Column[];
  pins: Column[];
  width: Partial<Record<Column, number>>;
};
export function layout(advanced: boolean, system = false): Layout {
  return {
    order: keys,
    shown: system
      ? ["code", "name", "type", "nature", "kind", "formula"]
      : advanced
        ? common
        : ["code", "name", "type", "nature", "formula", "status"],
    pins: ["code"],
    width: { name: 230, formula: 230, code: 174, status: 161 },
  };
}
export function reorder(all: Column[], k: Column, to: Column) {
  const next = all.slice();
  const i = next.indexOf(k),
    j = next.indexOf(to);
  if (i >= 0 && j >= 0) {
    next.splice(i, 1);
    next.splice(j, 0, k);
  }
  return next;
}
export function Columns({
  value,
  apply,
  close,
  advanced,
  system = false,
}: {
  value: Layout;
  apply: (v: Layout) => void;
  close: () => void;
  advanced: boolean;
  system?: boolean;
}) {
  const [v, set] = useState(value),
    [q, search] = useState(""),
    [drag, move] = useState<Column>();
  const switcher = (k: Column, field: "pins" | "shown") =>
    set({
      ...v,
      [field]: v[field].includes(k)
        ? v[field].filter((y) => y !== k)
        : [...v[field], k],
    });
  const shift = (k: Column, to: Column) =>
    set({ ...v, order: reorder(v.order, k, to) });
  return (
    <Panel
      side
      title="Tùy chỉnh cột"
      close={close}
      footer={
        <>
          <button onClick={() => set(layout(advanced, system))}>
            <RotateCcw />
            Khôi phục mặc định
          </button>
          <button onClick={close}>Hủy</button>
          <button
            className="p-primary"
            disabled={!v.shown.length}
            onClick={() => {
              apply(v);
              close();
            }}
          >
            <Check />
            Lưu
          </button>
        </>
      }
    >
      <label className="p-search">
        <Search />
        <input
          type="search"
          aria-label="Tìm cột"
          placeholder="Tìm cột"
          onChange={(e) => search(e.target.value)}
        />
      </label>
      <p>
        Kéo dòng để đổi thứ tự. Có thể ghim hai cột. Số bên phải là độ rộng theo
        px.
      </p>
      {v.order.map(
        (k, i) =>
          fold(headings[k]).includes(fold(q)) && (
            <div
              className="p-row p-col-item"
              key={k}
              draggable
              onDragStart={(e) => {
                move(k);
                e.dataTransfer.setData("text/plain", k);
              }}
              onDragOver={(e) => e.preventDefault()}
              onDrop={(e) => {
                e.preventDefault();
                if (drag) shift(drag, k);
                move(undefined);
              }}
              onDragEnd={() => move(undefined)}
            >
              <label>
                <input
                  type="checkbox"
                  checked={v.shown.includes(k)}
                  onChange={() => switcher(k, "shown")}
                />
                {headings[k]}
              </label>
              <input
                type="number"
                aria-label={"Độ rộng " + headings[k]}
                min={122}
                max={500}
                value={v.width[k] ?? 182}
                onChange={(e) =>
                  set({
                    ...v,
                    width: { ...v.width, [k]: Number(e.target.value) },
                  })
                }
                onBlur={() =>
                  set({
                    ...v,
                    width: {
                      ...v.width,
                      [k]: Math.min(500, Math.max(122, v.width[k] ?? 160)),
                    },
                  })
                }
              />
              <button
                className="p-icon"
                title="Ghim cột"
                aria-label={"Ghim " + headings[k]}
                disabled={!v.pins.includes(k) && v.pins.length >= 2}
                aria-pressed={v.pins.includes(k)}
                onClick={() => switcher(k, "pins")}
              >
                <Pin />
              </button>
              <button
                className="p-icon"
                aria-label={"Đưa lên " + headings[k]}
                disabled={!i}
                onClick={() => shift(k, v.order[i - 1])}
              >
                <ArrowUp />
              </button>
              <button
                className="p-icon"
                aria-label={"Đưa xuống " + headings[k]}
                disabled={i === v.order.length - 1}
                onClick={() => shift(k, v.order[i + 1])}
              >
                <ArrowDown />
              </button>
            </div>
          ),
      )}
    </Panel>
  );
}
export function Confirm({
  message,
  run,
  close,
  busy,
  error,
  danger = false,
  action = "Đồng ý",
}: {
  message: string;
  run: () => void;
  close: () => void;
  busy: boolean;
  error: string;
  danger?: boolean;
  action?: string;
}) {
  return (
    <Panel
      compact
      title="Xác nhận thao tác"
      close={busy ? () => {} : close}
      footer={
        <>
          <button disabled={busy} onClick={close}>
            Hủy
          </button>
          <button
            className={danger ? "p-danger" : "p-primary"}
            disabled={busy}
            onClick={run}
          >
            {danger && <Trash2 />}
            {busy ? "Đang lưu…" : action}
          </button>
        </>
      }
    >
      <p>{message}</p>
      {error && <p role="alert">{error}</p>}
    </Panel>
  );
}
