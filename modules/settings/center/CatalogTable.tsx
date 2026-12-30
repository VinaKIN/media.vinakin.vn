import { useState, type ReactNode } from "react";
import {
  ChevronRight,
  ArrowUpRight,
  Columns3,
  Download,
  ListTree,
} from "lucide-react";
import { searchApp } from "../../../components/crm/launcher-behavior";
import type { Context } from "../Center";
import type { Item } from "../logic/registry";
import { workbook } from "./DirectoryExcel";
type Line = {
  id: string;
  cells: string[];
  href?: string;
  item?: Item;
  muted?: boolean;
  extra?: ReactNode;
  depth?: number;
};
export function Listing({
  ctx,
  filters = [],
  allLabels,
  hidden = [],
  hierarchy,
  title,
  cols,
  lines,
  edit,
  tools,
  selection,
  description,
}: {
  ctx?: Context;
  filters?: number[];
  allLabels?: Record<number, string>;
  hidden?: number[];
  hierarchy?: boolean;
  title: string;
  cols: string[];
  lines: Line[];
  edit?: (r: Item) => void;
  tools?: ReactNode;
  selection?: {
    ids: string[];
    can: (row: Item) => boolean;
    set: (ids: string[]) => void;
  };
  description?: string;
}) {
  const [q, filter] = useState(""),
    [sort, order] = useState(-1),
    [desc, reverse] = useState(false),
    [page, turn] = useState(0);
  const code = "vk.catalog.columns.1." + ctx?.actor + "." + title;
  const [hide, setHidden] = useState<number[]>(() => {
      try {
        const arr = JSON.parse(localStorage.getItem(code) ?? "null");
        if (Array.isArray(arr))
          return arr.map((n) => cols.indexOf(n)).filter((i) => i > 0);
      } catch {}
      return hidden;
    }),
    [facets, setFacets] = useState<Record<number, string>>({}),
    [expand, toggle] = useState(false),
    [tree, indent] = useState(!!hierarchy);
  const set = (v: number[]) => {
    setHidden(v);
    try {
      localStorage.setItem(code, JSON.stringify(v.map((i) => cols[i])));
    } catch {}
  };
  const hasExtra = lines.some((l) => l.extra);
  const result = lines.filter(
    (r) =>
      filters.every(
        (i) => !facets[i] || facets[i] === (r.cells[i] || "Chưa có"),
      ) && searchApp([r.id, ...r.cells].join(" ")).includes(searchApp(q)),
  );
  if (sort >= 0)
    result.sort(
      (a, b) =>
        a.cells[sort].localeCompare(b.cells[sort], "vi", { numeric: true }) *
        (desc ? -1 : 1),
    );
  const first =
    Math.min(page, Math.max(0, Math.ceil(result.length / 20) - 1)) * 20;
  const pageIds = selection
    ? result
        .slice(first, first + 20)
        .filter((r) => r.item && selection.can(r.item))
        .map((r) => r.id)
    : [];
  const checked =
    !!pageIds.length && pageIds.every((id) => selection?.ids.includes(id));
  return (
    <article className="vk-panel">
      <div className="vk-bar">
        <h2>
          {title}
          <span className="sc-flag">{result.length}</span>
        </h2>
        <div className="vk-tools">
          {tools}
          {ctx && (
            <button
              aria-expanded={expand}
              aria-label="Chọn cột"
              title="Chọn cột"
              onClick={() => toggle(!expand)}
            >
              <Columns3 size={16} />
              <span>Chọn cột</span>
            </button>
          )}
          {ctx && ctx.actor === "director" && result.length > 0 && (
            <button
              onClick={() => {
                const pick = (arr: string[]) =>
                  arr.filter((_, i) => !hide.includes(i));
                const data = [
                  ["Mã", ...pick(cols)],
                  ...result.map((r) => [r.id, ...pick(r.cells)]),
                ];
                ctx.change(
                  ctx.book,
                  "Xuất Excel · " + title + " · " + result.length + " dòng",
                  undefined,
                  () => workbook(title, data),
                );
              }}
            >
              <Download size={16} />
              Xuất Excel
            </button>
          )}
        </div>
      </div>
      {description && <p>{description}</p>}
      {expand && (
        <div className="dc-cols">
          <div className="vk-tools">
            <b>Cột hiển thị</b>
            <button onClick={() => set([])}>Hiện tất cả</button>
            <button onClick={() => set(hidden)}>Mặc định</button>
          </div>
          <div className="vk-checks">
            {cols.map((c, i) => (
              <label key={c}>
                <input
                  type="checkbox"
                  disabled={!i}
                  checked={!hide.includes(i)}
                  onChange={(e) =>
                    set(
                      e.target.checked
                        ? hide.filter((x) => x !== i)
                        : [...hide, i],
                    )
                  }
                />
                {c}
              </label>
            ))}
          </div>
        </div>
      )}
      <div className="vk-tools vk-filter">
        <input
          type="search"
          aria-label={"Tìm trong " + title}
          placeholder="Tìm theo tên, mã hoặc nội dung…"
          value={q}
          onChange={(e) => {
            filter(e.target.value);
            turn(0);
          }}
        />
        {filters.map((i) => (
          <select
            key={i}
            aria-label={"Lọc " + cols[i]}
            value={facets[i] ?? ""}
            onChange={(e) => {
              setFacets({ ...facets, [i]: e.target.value });
              turn(0);
            }}
          >
            <option value="">{allLabels?.[i] ?? cols[i] + " · Tất cả"}</option>
            {[...new Set(lines.map((r) => r.cells[i] || "Chưa có"))]
              .sort((a, b) => a.localeCompare(b, "vi"))
              .map((v) => (
                <option key={v}>{v}</option>
              ))}
          </select>
        ))}
        {hierarchy && (
          <button
            aria-pressed={tree && sort < 0}
            onClick={() => {
              indent(!tree || sort >= 0);
              order(-1);
              turn(0);
            }}
          >
            <ListTree size={16} />
            Cây nhóm
          </button>
        )}
        {(q || Object.values(facets).some(Boolean)) && (
          <button
            onClick={() => {
              filter("");
              setFacets({});
              turn(0);
            }}
          >
            Bỏ lọc
          </button>
        )}
        <small>
          {result.length
            ? "Hiển thị " +
              (first + 1) +
              "–" +
              Math.min(first + 20, result.length) +
              " / " +
              result.length
            : "0 kết quả"}
        </small>
      </div>
      {result.length ? (
        <div className="vk-scroll" tabIndex={0}>
          <table className="vk-table">
            <thead>
              <tr>
                {cols.map(
                  (c, i) =>
                    !hide.includes(i) && (
                      <th
                        key={c}
                        aria-sort={
                          sort === i
                            ? desc
                              ? "descending"
                              : "ascending"
                            : "none"
                        }
                      >
                        {selection && i === 0 && (
                          <input
                            aria-label="Chọn cả trang"
                            type="checkbox"
                            disabled={!pageIds.length}
                            checked={checked}
                            onChange={() =>
                              selection.set(
                                checked
                                  ? selection.ids.filter(
                                      (id) => !pageIds.includes(id),
                                    )
                                  : [
                                      ...new Set([
                                        ...selection.ids,
                                        ...pageIds,
                                      ]),
                                    ],
                              )
                            }
                          />
                        )}
                        <button
                          onClick={() => {
                            order(i);
                            reverse(i === sort && !desc);
                            turn(0);
                          }}
                        >
                          {c} {sort === i ? (desc ? "↓" : "↑") : ""}
                        </button>
                      </th>
                    ),
                )}
                {hasExtra && <th>Thao tác</th>}
              </tr>
            </thead>
            <tbody>
              {result.slice(first, first + 20).map((r) => (
                <tr key={r.id}>
                  {r.cells.map((v, i) =>
                    hide.includes(i) ? null : i ? (
                      <td key={i} data-column={cols[i]}>
                        {/^(Đang dùng|Ngừng dùng|Đã ghép|Chưa ghép|Có phát sinh|Chưa phát sinh|Đang bán|Ngừng bán|Chờ kích hoạt|Hoạt động|Tạm ngưng)$/.test(
                          v,
                        ) ? (
                          <span
                            className="dc-pill"
                            data-low={/^(Chưa|Ngừng|Tạm|Chờ)/.test(v)}
                          >
                            {v}
                          </span>
                        ) : (
                          v || "—"
                        )}
                      </td>
                    ) : (
                      <th scope="row" key={i}>
                        {selection && r.item && selection.can(r.item) && (
                          <input
                            type="checkbox"
                            aria-label={"Chọn " + v}
                            checked={selection.ids.includes(r.id)}
                            onChange={(e) =>
                              selection.set(
                                e.target.checked
                                  ? [...selection.ids, r.id]
                                  : selection.ids.filter((id) => id !== r.id),
                              )
                            }
                          />
                        )}
                        {r.item ? (
                          <button
                            style={
                              tree && sort < 0 && r.depth
                                ? { paddingLeft: Math.min(r.depth, 5) * 20 }
                                : undefined
                            }
                            onClick={() => edit?.(r.item!)}
                          >
                            {tree && sort < 0 && !!r.depth && (
                              <span aria-hidden="true">↳</span>
                            )}
                            <span>
                              {v}
                              <small>{r.id}</small>
                            </span>
                            <ChevronRight size={16} />
                          </button>
                        ) : r.href ? (
                          <a href={r.href}>
                            <span>
                              {v}
                              <small>{r.id}</small>
                            </span>
                            <ArrowUpRight size={15} />
                          </a>
                        ) : (
                          v
                        )}
                      </th>
                    ),
                  )}
                  {hasExtra && <td>{r.extra}</td>}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      ) : (
        <p className="sc-tip">
          {q || Object.values(facets).some(Boolean)
            ? "Không có kết quả phù hợp. Thử bỏ lọc."
            : "Chưa có hồ sơ ở mục này."}
        </p>
      )}
      {result.length > 20 && (
        <div className="vk-tools">
          <button disabled={!first} onClick={() => turn(first / 20 - 1)}>
            Trang trước
          </button>
          <button
            disabled={first + 20 >= result.length}
            onClick={() => turn(first / 20 + 1)}
          >
            Trang sau
          </button>
        </div>
      )}
    </article>
  );
}
