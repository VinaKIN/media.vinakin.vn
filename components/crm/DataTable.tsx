import { useState, useRef, type ReactNode } from "react";
import { ChevronRight, Search, X, Pencil } from "lucide-react";
import type { DemoTable, TableRow } from "../../lib/crm/presentation";
import { searchKey } from "../../lib/crm/customer-demo";
import { statusTone } from "../../lib/crm/tone";
import { Avatar } from "./Mark";
import { RowTags } from "./relations/RelationUI";
import { ResizeHandle } from "./record/GridControls";
import { useOptionalSales } from "./useSales";

const isClient = (header: string) => header.startsWith("Khách hàng");

export function DataTable({
  data,
  compact = false,
  actions,
  notice,
  onEdit,
  controls,
}: {
  data: DemoTable;
  compact?: boolean;
  actions?: ReactNode;
  notice?: ReactNode;
  onEdit?: (code: string) => void;
  controls?: {
    ids: string[];
    selected: string[];
    numeric: boolean[];
    select?: (ids: string[], on: boolean) => void;
    order: (i: number, multi?: boolean) => void;
    fields?: {
      widths: (number | undefined)[];
      move: (from: number, to: number) => void;
      resize: (i: number, width: number) => void;
      search?: (i: number, query: string) => void;
      terms: string[];
      ranks: number[];
      sums: string[];
    };
    // The column the list is sorted by, or -1.
    sorted: number;
    desc: boolean;
    open: (i: number) => void;
    preview?: (i: number) => ReactNode;
    linkedCell?: (i: number, j: number) => ReactNode;
  };
}) {
  const model = useOptionalSales();
  const [search, filter] = useState("");
  const [selected, select] = useState<TableRow>();
  const dialog = useRef<HTMLDialogElement>(null);
  const moving = useRef<number | null>(null);
  const keyword = searchKey(search);
  const rows = data.rows.filter((r) =>
    searchKey([...r.cells, r.search].join(" ")).includes(keyword),
  );
  if (controls) {
    const c = controls,
      fields = c.fields;
    const cell = (i: number) => {
      const width = fields?.widths[i];
      return width ? { width, minWidth: width, maxWidth: width } : undefined;
    };
    return (
      <div className="scroll sx-rows">
        {/* On a phone the rows are cards without a head, so it moves here. */}
        <div className="sx-rows-bar">
          {c.select && (
            <label>
              <input
                type="checkbox"
                checked={
                  !!c.ids.length && c.ids.every((id) => c.selected.includes(id))
                }
                onChange={(e) => c.select?.(c.ids, e.target.checked)}
              />
              Chọn cả trang
            </label>
          )}
          <select
            aria-label="Sắp xếp theo"
            value={c.sorted}
            onChange={(e) => c.order(Number(e.target.value))}
          >
            <option value={-1} disabled>
              Sắp xếp
            </option>
            {data.headers.map((h, i) => (
              <option key={h} value={i}>
                {h}
              </option>
            ))}
          </select>
          {c.sorted >= 0 && (
            <button onClick={() => c.order(c.sorted)}>
              {c.desc ? "Giảm dần" : "Tăng dần"}
            </button>
          )}
        </div>
        <table>
          <caption className="sx-sr">{data.heading}</caption>
          <thead>
            <tr>
              {data.headers.map((h, i) => (
                <th
                  key={h + i}
                  className={c.numeric[i] ? "sx-number" : ""}
                  style={cell(i)}
                  aria-sort={
                    c.sorted === i
                      ? c.desc
                        ? "descending"
                        : "ascending"
                      : undefined
                  }
                  onDragOver={(e) => {
                    if (i && moving.current !== null) e.preventDefault();
                  }}
                  onDrop={(e) => {
                    if (i && moving.current !== null) {
                      e.preventDefault();
                      fields?.move(moving.current, i);
                      moving.current = null;
                    }
                  }}
                >
                  {!i && c.select && (
                    <label
                      className="sx-check"
                      onClick={(e) => e.stopPropagation()}
                    >
                      <input
                        type="checkbox"
                        aria-label="Chọn cả trang"
                        checked={
                          !!c.ids.length &&
                          c.ids.every((id) => c.selected.includes(id))
                        }
                        onChange={(e) => c.select?.(c.ids, e.target.checked)}
                      />
                    </label>
                  )}
                  <button
                    type="button"
                    draggable={!!fields && i > 0}
                    onDragStart={(e) => {
                      moving.current = i;
                      e.dataTransfer.setData("text/plain", h);
                    }}
                    onDragEnd={() => {
                      moving.current = null;
                    }}
                    title={h + " · Bấm để sắp xếp, giữ Shift để thêm tiêu chí"}
                    onClick={(e) => c.order(i, e.shiftKey)}
                  >
                    {h}{" "}
                    {fields?.ranks[i]
                      ? (fields.ranks[i] > 0 ? "↑" : "↓") +
                        (fields.ranks.filter(Boolean).length > 1
                          ? Math.abs(fields.ranks[i])
                          : "")
                      : "↕"}
                  </button>
                  {fields && (
                    <ResizeHandle
                      label={h}
                      value={fields.widths[i]}
                      resize={(n) => fields.resize(i, n)}
                    />
                  )}
                  {fields?.search && (
                    <input
                      aria-label={"Lọc cột " + h}
                      className="vg-term"
                      placeholder="Lọc…"
                      type="search"
                      value={fields.terms[i]}
                      onChange={(e) => fields.search?.(i, e.target.value)}
                    />
                  )}
                </th>
              ))}
              <th aria-label="Mở" />
            </tr>
          </thead>
          <tbody>
            {data.rows.map((r, i) => (
              <tr
                key={c.ids[i]}
                data-rel-focus={model?.highlight?.id === c.ids[i] || undefined}
                onClick={(e) => {
                  if (
                    window.getSelection()?.isCollapsed === false &&
                    !(e.target instanceof Element && e.target.closest("button"))
                  )
                    return;
                  c.open(i);
                }}
              >
                {r.cells.map((v, j) => (
                  <td
                    key={j}
                    className={c.numeric[j] ? "sx-number" : ""}
                    style={cell(j)}
                    title={v}
                    data-label={data.headers[j]}
                  >
                    {!j ? (
                      <>
                        {c.select && (
                          <label
                            className="sx-check"
                            onClick={(e) => e.stopPropagation()}
                          >
                            <input
                              aria-label={"Chọn " + c.ids[i]}
                              type="checkbox"
                              checked={c.selected.includes(c.ids[i])}
                              onClick={(e) => e.stopPropagation()}
                              onChange={(e) =>
                                c.select?.([c.ids[i]], e.target.checked)
                              }
                            />
                          </label>
                        )}
                        <button className="record">
                          {c.preview && (
                            <span className="sx-thumb" aria-hidden="true">
                              {c.preview(i)}
                            </span>
                          )}
                          {isClient(data.headers[j]) && <Avatar name={v} />}
                          {v}
                        </button>
                        <RowTags id={c.ids[i]} />
                      </>
                    ) : /^(Đỏ|Vàng|Xanh lá|Xanh dương)(, |$)/.test(v) ? (
                      v.split(", ").map((tag) => (
                        <span key={tag} className="sx-tag" data-color={tag}>
                          {tag}
                        </span>
                      ))
                    ) : statusTone(v) ? (
                      <span className={"status " + statusTone(v)}>{v}</span>
                    ) : isClient(data.headers[j]) ? (
                      <>
                        <Avatar name={v} />
                        {c.linkedCell?.(i, j) ?? v}
                      </>
                    ) : (
                      (c.linkedCell?.(i, j) ?? v)
                    )}
                  </td>
                ))}
                <td>
                  <ChevronRight size={15} />
                </td>
              </tr>
            ))}
          </tbody>
          {fields?.sums.some(Boolean) && (
            <tfoot>
              <tr>
                {fields.sums.map((v, j) => (
                  <td
                    key={j}
                    data-label={data.headers[j]}
                    className={j ? "sx-number" : ""}
                  >
                    {j ? v : "Tổng kết quả"}
                  </td>
                ))}
                <td />
              </tr>
            </tfoot>
          )}
        </table>
      </div>
    );
  }
  return (
    <section className="panel data-table">
      <div className="section-title">
        <h2>
          {data.heading} <span className="count">{rows.length}</span>
        </h2>
        <div className="table-actions">
          {!compact && (
            <label className="finder">
              <Search size={15} />
              <input
                type="search"
                placeholder={
                  onEdit
                    ? "Tên, mã, điện thoại, email…"
                    : "Tìm trong danh sách…"
                }
                aria-label={"Tìm trong " + data.heading}
                value={search}
                onChange={(e) => filter(e.target.value)}
              />
            </label>
          )}
          {actions}
        </div>
      </div>
      {notice}
      <div className="scroll">
        <table>
          <thead>
            <tr>
              {data.headers.map((h) => (
                <th key={h}>{h}</th>
              ))}
              <th aria-label="Chi tiết" />
            </tr>
          </thead>
          <tbody>
            {rows.map((r) => (
              <tr
                key={r.localCode ?? r.cells.join("|")}
                onClick={() => {
                  if (r.localCode && onEdit) return onEdit(r.localCode);
                  select(r);
                  dialog.current?.showModal();
                }}
              >
                {r.cells.map((v, i) => (
                  <td key={i}>
                    {i === 0 ? (
                      <button type="button" className="record">
                        <span>
                          {isClient(data.headers[i]) && <Avatar name={v} />}
                          {v}
                        </span>
                        {r.caption && <small>{r.caption}</small>}
                      </button>
                    ) : /^(Đã giao|Đàm phán|Trong hạn)/.test(v) ? (
                      <span className="status green">{v}</span>
                    ) : /^(Khẩn|Quá hạn)/.test(v) ? (
                      <span className="status red">{v}</span>
                    ) : /^(Đang giao|Chờ |Báo giá|Cao)/.test(v) ? (
                      <span className="status gold">{v}</span>
                    ) : isClient(data.headers[i]) ? (
                      <>
                        <Avatar name={v} />
                        {v}
                      </>
                    ) : (
                      v
                    )}
                  </td>
                ))}
                <td>
                  {r.localCode ? (
                    <Pencil size={15} aria-label="Chỉnh sửa" />
                  ) : (
                    <ChevronRight size={15} />
                  )}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      {!rows.length && (
        <p className="no-results">Không tìm thấy dữ liệu phù hợp.</p>
      )}
      <dialog
        className="panel"
        aria-label="Chi tiết minh họa"
        ref={dialog}
        onClick={(e) => {
          if (e.target === e.currentTarget) dialog.current?.close();
        }}
      >
        {selected && (
          <div>
            <div className="section-title">
              <span>Thông tin chi tiết</span>
              <button
                className="round"
                aria-label="Đóng"
                onClick={() => dialog.current?.close()}
              >
                <X size={18} />
              </button>
            </div>
            <h2>{selected.cells[0]}</h2>
            <dl>
              {selected.cells.slice(1).map((v, i) => (
                <div key={i}>
                  <dt>{data.headers[i + 1]}</dt>
                  <dd>{v}</dd>
                </div>
              ))}
            </dl>
            <p>{selected.more}</p>
          </div>
        )}
      </dialog>
    </section>
  );
}
