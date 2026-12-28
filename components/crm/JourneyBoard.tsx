import { useState, useRef, useEffect, type ReactNode } from "react";
import { ChevronLeft, ChevronRight, Route, X } from "lucide-react";
import { buckets } from "../../lib/crm/journey";
import { cash, short, sum, total } from "../../lib/crm/sales-calc";
import type { DB } from "../../lib/crm/sales-model";

export function Rail({
  children,
  label,
  focusIndex = -1,
}: {
  children: ReactNode;
  label: string;
  focusIndex?: number;
}) {
  const viewport = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const node = viewport.current;
    if (!node || focusIndex < 0) return;
    const active = node.children.item(focusIndex);
    if (active instanceof HTMLElement)
      node.scrollLeft =
        active.offsetLeft - (node.clientWidth - active.clientWidth) / 2;
  }, [focusIndex]);
  function scroll(by: number) {
    const el = viewport.current;
    if (el)
      el.scrollBy({
        left: by * Math.max(130, el.clientWidth - 145),
        behavior: matchMedia("(prefers-reduced-motion: reduce)").matches
          ? "instant"
          : "smooth",
      });
  }
  return (
    <div className="vj-rail" role="group" aria-label={label}>
      <button
        className="vj-arrow"
        type="button"
        aria-label="Cuộn trái"
        onClick={() => scroll(-1)}
      >
        <ChevronLeft size={16} />
      </button>
      <div className="vj-track" ref={viewport}>
        {children}
      </div>
      <button
        className="vj-arrow"
        type="button"
        aria-label="Cuộn phải"
        onClick={() => scroll(1)}
      >
        <ChevronRight size={16} />
      </button>
    </div>
  );
}

type BoardProps = {
  db: DB;
  today: string;
  now: string;
  marketing?: boolean;
  href: (id: string) => string;
};
export function JourneyBoard({
  db,
  today,
  now,
  marketing = false,
  href,
}: BoardProps) {
  const [pick, setPick] = useState(-1),
    [onlyLate, filter] = useState(false);
  const data = buckets(db, today, now, marketing);
  const selected = data[pick],
    rows =
      selected?.rows.filter((r) => !onlyLate || selected.late.has(r.id)) ?? [];
  const title = marketing ? "Quy trình Marketing" : "Quy trình Kinh doanh";
  const count = sum(data, (g) => g.rows.length),
    late = sum(data, (g) => g.late.size);
  function toggle(i: number) {
    setPick(i === pick ? -1 : i);
    filter(false);
  }
  return (
    <section className="vj vj-board" aria-label={title}>
      <div className="vj-head">
        <h3>
          <Route size={20} />
          {title}
        </h3>
        <span>
          {count} {marketing ? "khách tiềm năng" : "cơ hội"} ·{" "}
          <b className={late ? "vj-hot" : ""}>{late} quá hạn</b>
        </span>
      </div>
      <Rail label={title}>
        {data.map((group, i) => (
          <button
            key={group.label}
            type="button"
            aria-expanded={pick === i}
            className="vj-stage"
            data-state={
              !marketing && i === 11
                ? "lost"
                : !marketing && i === 10
                  ? "won"
                  : pick === i
                    ? "active"
                    : "base"
            }
            onClick={() => toggle(i)}
          >
            <span>
              {i < 10 && <small>{i + 1}. </small>}
              {group.label}
            </span>
            <b>
              {group.rows.length}{" "}
              <small>{group.valued ? short(group.amount) : "—"}</small>
            </b>
            <small className={group.late.size ? "vj-hot" : ""}>
              {group.late.size} quá hạn
            </small>
          </button>
        ))}
      </Rail>
      {selected && (
        <div className="vj-details">
          <div className="vj-head">
            <strong>
              {selected.label} · {rows.length} hồ sơ
            </strong>
            <label>
              <input
                type="checkbox"
                checked={onlyLate}
                onChange={(e) => filter(e.target.checked)}
              />{" "}
              Chỉ quá hạn
            </label>
            <button
              type="button"
              aria-label="Đóng danh sách"
              onClick={() => toggle(pick)}
            >
              <X size={17} />
            </button>
          </div>
          {!rows.length && <p>Không có hồ sơ ở bước này.</p>}
          <div className="vj-list">
            {rows.map((r) => {
              const d = marketing ? db[r.deal ?? ""] : r;
              return (
                <a key={r.id} href={href(r.id)}>
                  <strong>
                    {r.id} · {r.name}
                  </strong>
                  <span>{r.rep || "Chưa phân công"}</span>
                  <span>{d?.kind === "deal" ? cash(total(d)) : "—"}</span>
                  <span className={selected.late.has(r.id) ? "vj-hot" : ""}>
                    {selected.late.has(r.id) ? "Quá hạn" : r.status}
                  </span>
                </a>
              );
            })}
          </div>
        </div>
      )}
    </section>
  );
}
