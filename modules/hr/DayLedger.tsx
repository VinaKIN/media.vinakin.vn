import { useState } from "react";
import { ArrowRight, ChevronLeft, ChevronRight, ListChecks } from "lucide-react";
import { attendance, scheduleOn, stamp, type Day } from "./logic/calendar";
import { organs } from "./types";
import { Avatar, Empty, useHr, type Filter } from "./ui";

const keyOf = (row: Day) => row.p.id + "/" + row.d;
function Status({ row }: { row: Day }) {
  const tone =
    row.late || row.early || row.missing
      ? "alert"
      : row.pending || row.unresolved
        ? "waiting"
        : row.arrive
          ? "good"
          : "neutral";
  return (
    <span className="cc-status" data-tone={tone}>
      {row.status}
    </span>
  );
}

function DaySummary({ row }: { row: Day }) {
  const { db, show } = useHr();
  const { shift, p, d } = row;
  const delay = [row.late && "Muộn " + row.late + " phút", row.early && "Về sớm " + row.early + " phút"]
    .filter(Boolean)
    .join(" · ");
  return (
    <section className="cc-card cc-summary" aria-live="polite">
      <div className="cc-caption">Chi tiết ngày công</div>
      <div className="cc-person">
        <Avatar p={p} />
        <span>
          <b>{p.name}</b>
          <small>
            {organs[p.org]} · {stamp(d)}
          </small>
        </span>
      </div>
      <dl>
        <div>
          <dt>Ca làm việc</dt>
          <dd>
            {row.scheduled
              ? shift.start + " – " + (scheduleOn(db, p, d).short ? shift.sat : shift.end)
              : "Không có ca"}
          </dd>
        </div>
        <div>
          <dt>Giờ vào</dt>
          <dd>{row.arrive || "—"}</dd>
        </div>
        <div>
          <dt>Giờ ra</dt>
          <dd>{row.depart || "—"}</dd>
        </div>
        <div>
          <dt>Trạng thái</dt>
          <dd>
            <Status row={row} />
          </dd>
        </div>
      </dl>
      {(delay || row.warnings.length > 0) && <p>{[delay, ...row.warnings].filter(Boolean).join(" · ")}</p>}
      <button className="cc-primary" onClick={() => show({ type: "day", employee: p.id, day: d })}>
        <ListChecks size={17} />
        Mở đối chiếu
      </button>
    </section>
  );
}

export function DayLedger({ data, compare = false }: { data: Day[]; compare?: boolean }) {
  const { filter, term, from, to, me } = useHr();
  return <Ledger key={JSON.stringify([filter, term, from, to, me.id])} data={data} compare={compare} />;
}

function Ledger({ data, compare }: { data: Day[]; compare: boolean }) {
  const { rows, show, go, filter, filterBy, from, to, db } = useHr();
  const [page, setPage] = useState(0);
  const [current, select] = useState("");
  const size = 4;
  const start = Math.min(page, Math.max(0, Math.ceil(data.length / size) - 1)) * size;
  const group = data.slice(start, start + size);
  const picked = group.find((r) => keyOf(r) === current) ?? group[0];
  const stats = attendance(rows);
  const dates = from !== to;
  const totals = [
    ["", dates ? "Lượt" : "Nhân viên", rows.length],
    ["Có mốc vào", "Đã vào ca", stats.count],
    ["Chưa có mốc", "Chưa vào", stats.absent.length],
    ["Đi muộn", "Đi muộn", rows.filter((r) => r.late > 0).length],
  ] as const;
  const scope: Partial<Filter> = { org: filter.org, shift: filter.shift, from, to, status: filter.status };
  return (
    <>
      {compare && (
        <section className="cc-card cc-counts" aria-label="Số liệu đối chiếu">
          {totals.map(([value, label, count]) => (
            <button
              key={label}
              aria-pressed={filter.status === value}
              onClick={() => filterBy({ status: value })}
            >
              <b>{count}</b>
              {label}
            </button>
          ))}
        </section>
      )}
      <div className={compare ? "cc-compare" : "cc-watchlist"}>
        <section className="cc-card cc-list">
          <div className="cc-list-head">
            <h3>
              {filter.status
                ? filter.status + " · " + data.length
                : compare
                  ? dates
                    ? "Bảng công theo ngày"
                    : "Bảng công ngày"
                  : dates
                    ? "Theo dõi theo kỳ"
                    : "Theo dõi trong ngày"}
            </h3>
            <div className="cc-tabs">
              {[
                ["", "Tất cả"],
                ["Chưa có mốc", "Chưa vào"],
                ["Đi muộn", "Đi muộn"],
              ].map(([status, title]) => (
                <button
                  key={title}
                  aria-pressed={filter.status === status}
                  onClick={() => filterBy({ status })}
                >
                  {title}
                </button>
              ))}
            </div>
          </div>
          <div className="cc-record cc-column-labels">
            <span>Nhân viên</span>
            {!compare && <span className="cc-unit">Đơn vị</span>}
            <span>Giờ vào</span>
            <span>Trạng thái</span>
          </div>
          {!data.length && <Empty>Không có ngày công phù hợp. Hãy kiểm tra bộ lọc.</Empty>}
          {group.map((row) => (
            <button
              key={keyOf(row)}
              className="cc-record"
              aria-pressed={compare ? row === picked : undefined}
              onClick={() => {
                if (compare && window.matchMedia("(min-width: 901px)").matches) select(keyOf(row));
                else show({ type: "day", employee: row.p.id, day: row.d });
              }}
            >
              <span className="cc-person">
                <Avatar p={row.p} />
                <span>
                  {row.p.name}
                  {(dates || compare) && <small>{dates ? stamp(row.d) : organs[row.p.org]}</small>}
                </span>
              </span>
              {!compare && <span className="cc-unit">{organs[row.p.org]}</span>}
              <span>{row.arrive || "—"}</span>
              <Status row={row} />
              <ChevronRight size={15} />
            </button>
          ))}
          <div className="cc-pages">
            <span aria-live="polite">
              {data.length ? start + 1 : 0}–{start + group.length} / {data.length}
            </span>
            {!compare && !db.system?.hidden.includes("detail") && (
              <button onClick={() => go("detail", scope)}>
                Bảng công
                <ArrowRight size={15} />
              </button>
            )}
            <button aria-label="Trang trước" disabled={!start} onClick={() => setPage(start / size - 1)}>
              <ChevronLeft size={17} />
            </button>
            <button
              aria-label="Trang sau"
              disabled={start + size >= data.length}
              onClick={() => setPage(start / size + 1)}
            >
              <ChevronRight size={17} />
            </button>
          </div>
        </section>
        {compare && picked && <DaySummary row={picked} />}
      </div>
    </>
  );
}
