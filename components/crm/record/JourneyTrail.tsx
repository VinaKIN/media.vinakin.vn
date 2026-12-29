import { useState } from "react";
import {
  ArrowUpRight,
  ChevronDown,
  History,
  PhoneCall,
  ShieldCheck,
} from "lucide-react";
import { cash, debt, total, vi } from "../../../lib/crm/sales-calc";
import { isOpenTask, type Row } from "../../../lib/crm/sales-model";
import type { JourneyProfile as Path } from "../../../lib/crm/journey";
import { noContact } from "../../../lib/crm/web-view";
import { useSales } from "../useSales";
import { slugOf } from "../RecordLink";

type Props = { path: Path; customer: Row; deal?: Row };

export function HomeownerCheck({ path, customer, deal }: Props) {
  const m = useSales();
  const called = path.sale.at >= 2;
  const stop = noContact(customer) || !!(path.link && noContact(path.link));
  const planned = path.activities.find(
    (a) => a.group === "Cuộc gọi" && isOpenTask(a),
  );
  const canPlan =
    customer.active && !stop && (!deal || deal.status === "Đang mở");
  return (
    <div className="jp-insight" data-warn="true">
      <ShieldCheck size={19} />
      <div>
        <strong>
          {stop ? "Đã từ chối liên hệ" : "Chưa đủ xác nhận để chuyển đại lý"}
        </strong>
        <span>
          {called ? "Đã có cuộc gọi. " : ""}
          Cần sự đồng ý trên biểu mẫu và xác nhận lại trong cuộc gọi.
        </span>
      </div>
      {canPlan && !called && (
        <a
          href={m.href(
            "crm-activities",
            planned
              ? { view: planned.id }
              : {
                  view: "new",
                  from: deal?.id ?? customer.id,
                  type: "Cuộc gọi",
                },
          )}
        >
          <PhoneCall size={15} />
          {planned ? "Xem cuộc gọi" : "Lên lịch gọi"}
        </a>
      )}
    </div>
  );
}

export function DealerCheck({ path }: { path: Path }) {
  const m = useSales();
  const order =
    path.orderHistory.find(
      (o) => o.status !== "Đã hủy" && o.status !== "Đã giao",
    ) ??
    path.orders.find((o) => debt(o) > 0) ??
    path.orders[0];
  const quote = path.quotes[0];
  const item = order ?? quote;
  if (!item) return null;
  const waiting = !order && quote?.status === "Đã gửi";
  const due = order
    ? order.status === "Đã giao"
      ? undefined
      : order.deadline
    : waiting
      ? quote.until
      : undefined;
  const title = waiting
    ? due && due < m.today
      ? "Báo giá đã hết hạn"
      : "Chờ khách phản hồi"
    : item.status;
  return (
    <div className="jp-insight" data-warn={waiting || (!!due && due < m.today)}>
      <ArrowUpRight size={18} />
      <div>
        <strong>
          {item.id} · {title}
        </strong>
        <span>
          {cash(total(item))}
          {due && (order ? " · Hạn giao " : " · Hiệu lực đến ") + vi(due)}
          {order?.status === "Đã giao" &&
            " · Còn phải thu " + cash(debt(order))}
        </span>
      </div>
      <a href={m.href(slugOf(item), { view: item.id })}>
        {order ? "Xem đơn hàng" : "Xem báo giá"}
      </a>
    </div>
  );
}

const groups = ["Tất cả", "Hoạt động", "Báo giá", "Đơn hàng"] as const;
type Group = (typeof groups)[number];

export function JourneyTrail({ path, deal }: { path: Path; deal?: Row }) {
  const m = useSales();
  const [view, pick] = useState<Group>("Tất cả");
  const entries = [
    ...path.activities.map((row) => ({
      row,
      date: row.date,
      kind: "Hoạt động",
    })),
    ...path.quotes.map((row) => ({
      row,
      date: row.sent || row.date,
      kind: "Báo giá",
    })),
    ...path.orderHistory.map((row) => ({
      row,
      date: row.date,
      kind: "Đơn hàng",
    })),
    ...(path.link
      ? [{ row: path.link, date: path.link.date, kind: "Tiềm năng" }]
      : []),
  ].sort(
    (a, b) => b.date.localeCompare(a.date) || b.row.id.localeCompare(a.row.id),
  );
  if (!entries.length) return null;
  const shown = entries.filter((e) => view === "Tất cả" || e.kind === view);
  return (
    <details className="jp-trail">
      <summary>
        <History size={16} />
        <b>Hồ sơ liên quan{deal ? " · " + deal.id : ""}</b>
        <span>{entries.length}</span>
        <ChevronDown size={16} />
      </summary>
      <div className="jp-filters" role="group" aria-label="Lọc hồ sơ liên quan">
        {groups.map((label) => (
          <button
            key={label}
            type="button"
            aria-pressed={label === view}
            onClick={() => pick(label)}
          >
            {label} ·{" "}
            {label === "Tất cả"
              ? entries.length
              : entries.filter((e) => e.kind === label).length}
          </button>
        ))}
      </div>
      {shown.length === 0 && (
        <p>Chưa có {view.toLowerCase()} trong tiến trình này.</p>
      )}
      <div className="jp-log">
        {shown.map(({ row, date, kind }) => (
          <a
            key={row.id}
            href={m.href(
              slugOf(row),
              row.kind === "lead"
                ? { view: row.id, tab: "Tiềm năng", full: "1" }
                : { view: row.id },
            )}
          >
            <time dateTime={date}>{vi(date)}</time>
            <div>
              <strong>
                {row.id} · {row.kind === "activity" ? row.name : kind}
              </strong>
              <span>
                {row.status} · {row.rep || "Chưa giao"}
                {(row.kind === "quote" || row.kind === "order") &&
                  " · " + cash(total(row))}
              </span>
            </div>
            <ArrowUpRight size={15} />
          </a>
        ))}
      </div>
    </details>
  );
}
