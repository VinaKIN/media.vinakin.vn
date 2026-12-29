import { useState } from "react";
import { Search } from "lucide-react";
import { types, type Item } from "./logic/catalog";
import { filterRows, emptyQuery } from "./logic/filter";
import { Pagination } from "./Pagination";
import { Panel } from "./Panels";

export function Picker({
  items,
  close,
  add,
  busy,
  error,
}: {
  items: Item[];
  close: () => void;
  add: (codes: string[]) => void;
  busy: boolean;
  error: string;
}) {
  const [q, search] = useState(""),
    [type, choose] = useState(""),
    [selected, select] = useState<string[]>([]),
    [offset, page] = useState(0),
    [size, resize] = useState(25);
  const rows = filterRows(items, {
    ...emptyQuery,
    screen: "pick",
    q,
    rules: type ? [{ key: "type", op: "Bằng", value: type }] : [],
  });
  const subset = rows.slice(offset, offset + size);
  const toggle = (codes: string[], checked: boolean) =>
    select(
      checked
        ? [...new Set([...selected, ...codes])]
        : selected.filter((k) => !codes.includes(k)),
    );
  return (
    <Panel
      wide
      title="Thêm từ danh mục của hệ thống"
      close={() => {
        if (!busy) close();
      }}
      footer={
        <>
          {error && <p role="alert">{error}</p>}
          <b className="p-count">{selected.length} đã chọn</b>
          <button disabled={busy} onClick={close}>
            Hủy bỏ
          </button>
          <button
            className="p-primary"
            disabled={!selected.length || busy}
            onClick={() => add(selected)}
          >
            {busy ? "Đang thêm…" : "Đồng ý"}
          </button>
        </>
      }
    >
      <p>Chỉ hiện thành phần chưa thêm vào danh mục VinaKIN.</p>
      <div className="p-row">
        <label className="p-search">
          <Search />
          <input
            data-first
            type="search"
            placeholder="Tìm tên hoặc mã…"
            aria-label="Tìm trong thư viện"
            maxLength={160}
            value={q}
            onChange={(e) => {
              search(e.target.value);
              page(0);
            }}
          />
        </label>
        <select
          aria-label="Loại thành phần"
          value={type}
          onChange={(e) => {
            choose(e.target.value);
            page(0);
          }}
        >
          <option value="">Tất cả loại thành phần</option>
          {types.map((t) => (
            <option key={t}>{t}</option>
          ))}
        </select>
      </div>
      {subset.length ? (
        <div className="p-library-grid">
          <table>
            <thead>
              <tr>
                <th>
                  <input
                    type="checkbox"
                    aria-label="Chọn cả trang"
                    checked={subset.every((r) => selected.includes(r.code))}
                    ref={(el) => {
                      if (el)
                        el.indeterminate =
                          subset.some((r) => selected.includes(r.code)) &&
                          !subset.every((r) => selected.includes(r.code));
                    }}
                    onChange={(e) =>
                      toggle(
                        subset.map((r) => r.code),
                        e.target.checked,
                      )
                    }
                  />
                </th>
                <th>Mã thành phần</th>
                <th>Tên thành phần</th>
                <th>Loại thành phần</th>
                <th>Kiểu giá trị</th>
              </tr>
            </thead>
            <tbody>
              {subset.map((r) => (
                <tr
                  key={r.code}
                  onClick={() => toggle([r.code], !selected.includes(r.code))}
                >
                  <td>
                    <input
                      type="checkbox"
                      aria-label={"Chọn " + r.code}
                      checked={selected.includes(r.code)}
                      onClick={(e) => e.stopPropagation()}
                      onChange={(e) => toggle([r.code], e.target.checked)}
                    />
                  </td>
                  <td title={r.code}>{r.code}</td>
                  <td title={r.name}>{r.name}</td>
                  <td>{r.type}</td>
                  <td>{r.kind}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      ) : (
        <p>
          {q || type
            ? "Không có kết quả phù hợp."
            : "Đã thêm hết các thành phần trong thư viện."}
        </p>
      )}
      <Pagination
        offset={offset}
        size={size}
        total={rows.length}
        change={(n, s) => {
          page(n);
          resize(s);
        }}
      />
    </Panel>
  );
}
