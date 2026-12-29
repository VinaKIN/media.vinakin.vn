import {
  ArrowDown,
  ArrowUp,
  ArrowUpDown,
  Filter,
  PenLine,
  ChevronRight,
  Copy,
  Trash2,
  PauseCircle,
  PlayCircle,
} from "lucide-react";
import { useRef, type PointerEvent } from "react";
import { type Item } from "./logic/catalog";
import { type Query, type Column, cell, headings } from "./logic/filter";
import { Syntax } from "./Editor";
import { type Layout, reorder } from "./Panels";

export function Sheet({
  page,
  filter,
  patch,
  layout,
  saveLayout,
  columns,
  selectable,
  selected,
  highlight,
  select,
  open,
  editable,
  criteria,
  action,
}: {
  action: (op: "remove" | "stop" | "resume" | "clone", r: Item) => void;
  page: Item[];
  filter: Query;
  patch: (p: Partial<Query>) => void;
  layout: Layout;
  saveLayout: (v: Layout) => void;
  columns: Column[];
  selectable: boolean;
  selected: string[];
  highlight: string;
  select: (s: string[]) => void;
  open: (r: Item, edit?: boolean) => void;
  editable: boolean;
  criteria: (k: Column, anchor: HTMLButtonElement) => void;
}) {
  const drag = useRef<Column | null>(null);
  const all = page.length > 0 && page.every((r) => selected.includes(r.code));
  const toggle = (codes: string[], checked: boolean) =>
    select(
      checked
        ? [...new Set([...selected, ...codes])]
        : selected.filter((x) => !codes.includes(x)),
    );
  const check = (r: Item) => (
    <input
      type="checkbox"
      aria-label={"Chọn " + r.code}
      checked={selected.includes(r.code)}
      onClick={(e) => e.stopPropagation()}
      onChange={(e) => toggle([r.code], e.target.checked)}
    />
  );
  const chooseAll = (
    <input
      type="checkbox"
      aria-label="Chọn cả trang"
      checked={all}
      ref={(el) => {
        if (el)
          el.indeterminate =
            !all && page.some((r) => selected.includes(r.code));
      }}
      onChange={(e) =>
        toggle(
          page.map((r) => r.code),
          e.target.checked,
        )
      }
    />
  );
  const status = (s: string) => (
    <span className={"p-state" + (s === "Đang theo dõi" ? "" : " paused")}>
      {s}
    </span>
  );
  const edit = (r: Item) => (
    <button
      className="p-icon"
      aria-label={(editable ? "Sửa " : "Mở ") + r.code}
      title={editable ? "Sửa" : "Xem chi tiết"}
      onClick={(e) => {
        e.stopPropagation();
        open(r, editable);
      }}
    >
      {editable ? <PenLine /> : <ChevronRight />}
    </button>
  );
  const actions = (r: Item) => (
    <div className="p-quick" onClick={(e) => e.stopPropagation()}>
      <button
        className="p-icon p-warn"
        title={r.status === "Đang theo dõi" ? "Ngừng theo dõi" : "Theo dõi lại"}
        aria-label={
          (r.status === "Đang theo dõi" ? "Ngừng theo dõi " : "Theo dõi lại ") +
          r.code
        }
        onClick={() =>
          action(r.status === "Đang theo dõi" ? "stop" : "resume", r)
        }
      >
        {r.status === "Đang theo dõi" ? <PauseCircle /> : <PlayCircle />}
      </button>
      <button
        className="p-icon"
        title="Nhân bản"
        aria-label={"Nhân bản " + r.code}
        onClick={() => action("clone", r)}
      >
        <Copy />
      </button>
      {edit(r)}
      <button
        className="p-icon p-remove"
        title="Xóa"
        aria-label={"Xóa " + r.code}
        onClick={() => action("remove", r)}
      >
        <Trash2 />
      </button>
    </div>
  );
  const width = (k: Column) => layout.width[k] ?? 156;
  const pinned = columns.filter((k) => layout.pins.includes(k));
  const position = (k: Column) =>
    pinned.includes(k)
      ? {
          position: "sticky" as const,
          left:
            (selectable ? 44 : 0) +
            pinned
              .slice(0, pinned.indexOf(k))
              .reduce((a, b) => a + width(b), 0),
        }
      : undefined;
  function resize(e: PointerEvent, k: Column) {
    e.preventDefault();
    e.stopPropagation();
    const x = e.clientX,
      table = e.currentTarget.closest("table")!,
      col = table.querySelector<HTMLElement>(".col-" + k)!;
    const start = table.offsetWidth;
    let px = width(k);
    function move(ev: globalThis.PointerEvent) {
      px = Math.min(540, Math.max(115, width(k) + ev.clientX - x));
      table.style.width = start + px - width(k) + "px";
      col.style.width = px + "px";
    }
    function done() {
      window.removeEventListener("pointermove", move);
      window.removeEventListener("pointerup", done);
      window.removeEventListener("pointercancel", done);
      saveLayout({ ...layout, width: { ...layout.width, [k]: px } });
    }
    window.addEventListener("pointermove", move);
    window.addEventListener("pointerup", done);
    window.addEventListener("pointercancel", done);
  }
  return (
    <>
      <div
        className="p-grid"
        tabIndex={0}
        role="region"
        aria-label="Bảng thành phần"
      >
        <table
          style={{
            width: columns.reduce(
              (a, k) => a + width(k),
              (selectable ? 44 : 0) + 50,
            ),
          }}
        >
          <colgroup>
            {selectable && <col style={{ width: 44 }} />}
            {columns.map((k) => (
              <col className={"col-" + k} key={k} style={{ width: width(k) }} />
            ))}
            <col style={{ width: 50 }} />
          </colgroup>
          <thead>
            <tr>
              {selectable && <th className="p-first">{chooseAll}</th>}
              {columns.map((k) => (
                <th
                  key={k}
                  style={position(k)}
                  aria-sort={
                    filter.sort !== k
                      ? "none"
                      : filter.desc
                        ? "descending"
                        : "ascending"
                  }
                  onDragOver={(e) => {
                    if (drag.current) {
                      e.preventDefault();
                      e.currentTarget.dataset.drop = "true";
                    }
                  }}
                  onDragLeave={(e) => delete e.currentTarget.dataset.drop}
                  onDrop={(e) => {
                    delete e.currentTarget.dataset.drop;
                    e.preventDefault();
                    if (drag.current)
                      saveLayout({
                        ...layout,
                        order: reorder(layout.order, drag.current, k),
                      });
                    drag.current = null;
                  }}
                >
                  <div>
                    <button
                      className="p-sort"
                      draggable
                      onDragStart={(e) => {
                        drag.current = k;
                        e.dataTransfer.setData("text/plain", k);
                      }}
                      onDragEnd={() => {
                        drag.current = null;
                      }}
                      onClick={() =>
                        patch({
                          sort: k,
                          desc: filter.sort === k && !filter.desc,
                        })
                      }
                      title={headings[k]}
                    >
                      <span>{headings[k]}</span>
                      {filter.sort !== k ? (
                        <ArrowUpDown />
                      ) : filter.desc ? (
                        <ArrowDown />
                      ) : (
                        <ArrowUp />
                      )}
                    </button>
                    <button
                      className="p-icon"
                      title="Lọc cột"
                      aria-label={"Lọc " + headings[k]}
                      aria-pressed={filter.rules.some((x) => x.key === k)}
                      onClick={(e) => criteria(k, e.currentTarget)}
                    >
                      <Filter />
                    </button>
                  </div>
                  <i
                    className="p-resize"
                    onPointerDown={(e) => resize(e, k)}
                    title="Kéo để đổi chiều rộng"
                  />
                </th>
              ))}
              <th className="p-last" aria-label="Thao tác" />
            </tr>
          </thead>
          <tbody>
            {page.map((r) => (
              <tr
                key={r.code}
                onClick={() => open(r)}
                className={
                  selected.includes(r.code)
                    ? "picked"
                    : highlight === r.code
                      ? "pa-saved"
                      : ""
                }
              >
                {selectable && (
                  <td className="p-first" onClick={(e) => e.stopPropagation()}>
                    {check(r)}
                  </td>
                )}
                {columns.map((k) => (
                  <td key={k} style={position(k)} title={cell(r, k)}>
                    {k === "code" || k === "name" ? (
                      <button className={"p-" + k}>{cell(r, k)}</button>
                    ) : k === "status" ? (
                      status(r.status)
                    ) : k === "formula" && cell(r, k) ? (
                      <Syntax value={cell(r, k)} />
                    ) : (
                      cell(r, k) || "_"
                    )}
                  </td>
                ))}
                <td className="p-last">{editable ? actions(r) : edit(r)}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <div className="p-cards">
        {selectable && <label>{chooseAll}Chọn cả trang</label>}
        {page.map((r) => (
          <article
            key={r.code}
            className={
              selected.includes(r.code)
                ? "picked"
                : highlight === r.code
                  ? "pa-saved"
                  : ""
            }
          >
            <div className="p-row">
              {selectable && check(r)}
              <button className="p-card-name" onClick={() => open(r)}>
                {r.name}
                <small>{r.code}</small>
              </button>
              {edit(r)}
            </div>
            <div className="p-row">
              <small>
                {r.type} · {r.nature}
              </small>
              {status(r.status)}
            </div>
          </article>
        ))}
      </div>
    </>
  );
}
