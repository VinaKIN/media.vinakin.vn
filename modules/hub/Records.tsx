import { useState } from "react";
import { FolderOpen, Search, Sparkles, ChevronRight } from "lucide-react";
import type { Hub } from "./state";
import { link, related, searchRows } from "./logic/overview";
import { ClientHistory } from "./Guided";
import { Topic } from "./Topic";
import { Rows } from "./HomeBoard";

export function Records({
  h,
  open,
  analyze,
  minimize,
  initial = "",
}: {
  h: Hub;
  open: (room: string) => void;
  analyze: () => void;
  minimize: () => void;
  initial?: string;
}) {
  const [query, setQuery] = useState(initial);
  const [limit, setLimit] = useState(8);
  const r = h.subject;
  const searching = !!query.trim();
  const rows = searching
    ? searchRows(h.db, query)
    : r
      ? related(h.db, r).filter(
          (row) =>
            r.kind !== "customer" ||
            !["order", "activity", "deal", "quote"].includes(row.kind),
        )
      : h.x.customers;

  return (
    <div
      className="vh-content vh-records"
      onClick={(e) => {
        if (
          e.target instanceof Element &&
          e.target.closest("a[href]") &&
          !e.ctrlKey &&
          !e.metaKey &&
          !e.shiftKey
        )
          minimize();
      }}
    >
      <label className="vh-search">
        <Search />
        <input
          type="search"
          aria-label="Tìm hồ sơ CRM"
          placeholder="Mã hồ sơ, tên khách, phụ trách…"
          value={query}
          onChange={(e) => {
            setQuery(e.target.value);
            setLimit(8);
          }}
        />
      </label>
      {r && !searching && (
        <section className="vh-record-card">
          <small>Hồ sơ đang xem</small>
          <a className="vh-line" href={link(r, h.portable)}>
            <FolderOpen />
            <span>
              <b>
                {r.id} · {r.name}
              </b>
              <small>{[r.status, r.rep].filter(Boolean).join(" · ")}</small>
            </span>
            <ChevronRight />
          </a>
          {r.kind === "customer" && <ClientHistory h={h} client={r.id} />}
          <Topic key={r.id} h={h} open={open} />
          <button className="vh-line" onClick={analyze}>
            <Sparkles />
            Hỏi AI về hồ sơ
          </button>
        </section>
      )}
      <h3>
        {searching ? "Kết quả" : r ? "Liên quan" : "Khách hàng"} · {rows.length}
      </h3>
      <Rows h={h} rows={rows.slice(0, limit)} />
      {rows.length > limit && (
        <button className="vh-line" onClick={() => setLimit(limit + 8)}>
          Xem thêm
        </button>
      )}
    </div>
  );
}
