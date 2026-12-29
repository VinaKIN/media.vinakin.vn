import {
  ChevronsLeft,
  ChevronLeft,
  ChevronRight,
  ChevronsRight,
} from "lucide-react";
export function Pagination({
  total,
  offset,
  size,
  change,
}: {
  total: number;
  offset: number;
  size: number;
  change: (offset: number, size: number) => void;
}) {
  const last = Math.max(0, Math.floor((total - 1) / size) * size);
  return (
    <div className="p-pages">
      <span aria-live="polite">
        Tổng số: <b>{total}</b>
      </span>
      <label>
        Số dòng/trang{" "}
        <select
          aria-label="Số dòng mỗi trang"
          value={size}
          onChange={(e) => change(0, Number(e.target.value))}
        >
          {[25, 50, 100].map((n) => (
            <option key={n}>{n}</option>
          ))}
        </select>
      </label>
      <span>
        {total ? offset + 1 : 0} - {Math.min(total, offset + size)}
      </span>
      {(
        [
          ["Trang đầu", 0, ChevronsLeft],
          ["Trang trước", Math.max(0, offset - size), ChevronLeft],
          ["Trang sau", Math.min(last, offset + size), ChevronRight],
          ["Trang cuối", last, ChevronsRight],
        ] as const
      ).map(([title, next, Icon]) => (
        <button
          key={title}
          className="p-icon"
          title={title}
          aria-label={title}
          disabled={next === offset}
          onClick={() => change(next, size)}
        >
          <Icon />
        </button>
      ))}
    </div>
  );
}
