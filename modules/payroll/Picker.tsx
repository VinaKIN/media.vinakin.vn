import { useState } from "react";
import { Search } from "lucide-react";
import { types, type Item } from "./logic/catalog";
import { filterRows, emptyQuery } from "./logic/filter";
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
    [offset, page] = useState(0);
  const rows = filterRows(items, {
    ...emptyQuery,
    screen: "pick",
    q,
    rules: type ? [{ key: "type", op: "Bằng", value: type }] : [],
  });
  const subset = rows.slice(offset, offset + 25);
  const toggle = (codes: string[], checked: boolean) =>
    select(
      checked
        ? [...new Set([...selected, ...codes])]
        : selected.filter((k) => !codes.includes(k)),
    );
  return (
    <Panel
      wide
      title="Chọn từ danh mục của hệ thống"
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
        <div className="p-library">
          <label>
            <input
              type="checkbox"
              aria-label="Chọn cả trang"
              checked={subset.every((r) => selected.includes(r.code))}
              onChange={(e) =>
                toggle(
                  subset.map((r) => r.code),
                  e.target.checked,
                )
              }
            />
            Chọn cả trang
          </label>
          {subset.map((r) => (
            <label key={r.code}>
              <input
                type="checkbox"
                checked={selected.includes(r.code)}
                onChange={(e) => toggle([r.code], e.target.checked)}
              />
              <span>
                {r.name}
                <small>{r.code}</small>
              </span>
              <small>
                {r.type} · {r.kind}
              </small>
            </label>
          ))}
        </div>
      ) : (
        <p>
          {q || type
            ? "Không có kết quả phù hợp."
            : "Đã thêm hết các thành phần trong thư viện."}
        </p>
      )}
      <div className="p-pages">
        <b>
          {rows.length ? offset + 1 : 0}–{offset + subset.length} /{" "}
          {rows.length}
        </b>
        <button disabled={!offset} onClick={() => page(offset - 25)}>
          Trang trước
        </button>
        <button
          disabled={offset + 25 >= rows.length}
          onClick={() => page(offset + 25)}
        >
          Trang sau
        </button>
      </div>
    </Panel>
  );
}
