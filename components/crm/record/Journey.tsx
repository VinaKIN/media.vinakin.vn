import { useState } from "react";
import {
  AlertCircle,
  CheckCircle2,
  ChevronRight,
  ClipboardCheck,
  Route,
} from "lucide-react";
import type { Row } from "../../../lib/crm/sales-model";
import {
  cash,
  plus,
  short,
  total,
  vi,
  resolveCustomer,
} from "../../../lib/crm/sales-calc";
import {
  attention,
  customerDeals,
  dealLabels,
  profile,
} from "../../../lib/crm/journey";
import { dealFigures } from "../../../lib/crm/record-figures";
import { figuresOf, recordsOf } from "../../../lib/crm/customer-360";
import { Rail } from "../JourneyBoard";
import { useSales } from "../useSales";
import { slugOf } from "../RecordLink";
import { Bars } from "../charts/Charts";
import { useMissing } from "./DealTabs";

const tracks = [
  ["sale", "Sale"],
  ["buyer", "Khách hàng"],
  ["marketing", "Marketing"],
] as const;
type Track = (typeof tracks)[number][0];

export function Journey({ row }: { row: Row }) {
  const m = useSales(),
    isCustomer = row.kind === "customer";
  const c = isCustomer ? row : m.db[resolveCustomer(m.db, row.customer ?? "")];
  const choices = isCustomer ? customerDeals(m.db, row) : [];
  const d = isCustomer
    ? (choices.find((x) => x.id === m.params.journeyDeal) ?? choices[0])
    : row;
  const [track, select] = useState<Track>("sale");
  const missing = useMissing(d ?? row);
  if (!c || c.kind !== "customer" || m.invalid) return null;
  const path = profile(m.db, c, d);
  const bar = path[track],
    full = track === "sale" && bar.labels === dealLabels;
  const open = d?.status === "Đang mở",
    f = d && dealFigures(m.db, d, m.today);
  const outcome =
    d?.status === "Thua"
      ? "Thất bại"
      : d?.status === "Thắng" && full
        ? "Thành công"
        : "";
  const result = track === "sale" && !!outcome;
  const linked = (x: Row) => x.deal === d?.id;
  const papers = d
    ? [...recordsOf(m.db, c, "quote"), ...recordsOf(m.db, c, "order")].filter(
        linked,
      )
    : [];
  const activities = d ? recordsOf(m.db, c, "activity").filter(linked) : [];
  const late = track === "sale" && f && (f.late || f.slow);
  return (
    <section className="vj vj-profile" aria-label="Tiến trình hồ sơ">
      <div className="vj-head">
        <h3>
          <Route size={19} />
          Tiến trình {isCustomer ? "khách hàng" : "cơ hội"}
        </h3>
        {isCustomer && choices.length > 0 && (
          <select
            aria-label="Chọn cơ hội"
            value={d?.id}
            onChange={(e) => m.set({ journeyDeal: e.target.value })}
          >
            {choices.map((x) => (
              <option key={x.id} value={x.id}>
                {x.id} · {x.name} · {x.status}
              </option>
            ))}
          </select>
        )}
      </div>
      <div className="vj-head">
        <div
          className="vj-tabs"
          role="group"
          aria-label="Theo dõi theo từng vai trò"
        >
          {tracks.map(([key, label]) => (
            <button
              key={key}
              type="button"
              aria-pressed={track === key}
              onClick={() => select(key)}
            >
              {label}
            </button>
          ))}
        </div>
        {d && isCustomer && (
          <a href={m.href("crm-deals", { view: d.id, full: "1" })}>
            Mở {d.id} <ChevronRight size={15} />
          </a>
        )}
        {track === "marketing" && path.link && (
          <a
            href={m.href("crm-customers", {
              view: path.link.id,
              tab: "Tiềm năng",
              full: "1",
            })}
          >
            {path.link.id} · {path.link.status}
          </a>
        )}
      </div>
      {bar.at < 0 ? (
        <p>
          {track === "marketing"
            ? "Chưa có khách tiềm năng liên kết với hồ sơ này."
            : "Chưa có cơ hội. Lịch sử chăm sóc vẫn có trong Hoạt động."}
        </p>
      ) : (
        <StepDetail
          key={[c.id, d?.id, track, bar.at].join(":")}
          current={bar.at}
          labels={bar.labels}
          state={
            result
              ? d?.status === "Thắng"
                ? "won"
                : "lost"
              : late
                ? "late"
                : full && missing
                  ? "wait"
                  : "active"
          }
          summary={
            result
              ? outcome
              : track === "marketing"
                ? path.link?.status
                : undefined
          }
          detail={(i) => (
            <>
              <span>
                {track === "marketing"
                  ? path.link?.rep || "Chưa giao"
                  : d?.rep || c.rep || "Chưa giao"}
              </span>
              {track === "sale" && bar.labels[3] === "Chuyển đại lý" && (
                <p>
                  Chỉ chuyển khi có xác nhận của chủ nhà trên biểu mẫu và trong
                  cuộc gọi. Chưa có dữ liệu xác nhận chuyển đại lý.
                </p>
              )}
              {track === "sale" && d && f && (
                <>
                  <span>
                    {d.id} · {d.status}
                  </span>
                  {full && i === bar.at && (
                    <span>
                      Vào bước {f.step} ngày {vi(d.entered ?? d.date)}
                      {open
                        ? " · " +
                          f.waited +
                          " ngày" +
                          (f.limit
                            ? " · Hạn " + vi(plus(d.entered ?? d.date, f.limit))
                            : "")
                        : ""}
                    </span>
                  )}
                  {d.next && open && <span>Hẹn {vi(d.next)}</span>}
                  {full && open && (
                    <p>
                      {missing
                        ? "Để sang bước kế còn thiếu: " + missing + "."
                        : "Đủ điều kiện sang bước kế."}
                    </p>
                  )}
                  {d.note && <span>{d.note}</span>}
                  {d.proposal && <span>Phương án · {d.proposal}</span>}
                  {d.feedback && <span>Phản hồi · {d.feedback}</span>}
                  {d.reason && <p>{d.reason}</p>}
                  {full && open && d.rep && i !== bar.at && i < 9 && (
                    <button
                      type="button"
                      onClick={() =>
                        isCustomer
                          ? window.location.assign(
                              m.href("crm-deals", {
                                view: d.id,
                                full: "1",
                                op: "move",
                                step: String(i + 1),
                              }),
                            )
                          : m.set({ op: "move", step: String(i + 1) })
                      }
                    >
                      {i < bar.at
                        ? "Xem điều kiện lùi bước"
                        : "Xem điều kiện chuyển bước"}
                    </button>
                  )}
                  {full && i === 9 && open && (
                    <span>Xác nhận đơn để chuyển tới bước này.</span>
                  )}
                </>
              )}
              {track === "buyer" && (
                <p>
                  {path.sent.length} báo giá đã gửi · {path.orders.length} đơn
                  đã xác nhận
                </p>
              )}
              {track === "marketing" && path.link && (
                <p>
                  {path.link.source || "Chưa rõ nguồn"} · {vi(path.link.date)} ·{" "}
                  {path.link.note}
                </p>
              )}
              {d && (
                <>
                  <div className="vj-docs">
                    {activities.map((a) => (
                      <a
                        key={a.id}
                        href={m.href("crm-activities", { view: a.id })}
                      >
                        {a.name} · {a.status} · {vi(a.date)}
                      </a>
                    ))}
                    {papers.map((x) => (
                      <a key={x.id} href={m.href(slugOf(x), { view: x.id })}>
                        {x.id} · {x.status} · {cash(total(x))}
                      </a>
                    ))}
                    <a
                      href={m.href("crm-deals", {
                        view: d.id,
                        full: "1",
                        section: "Ghi chú & tài liệu",
                      })}
                    >
                      Ghi chú và tài liệu
                    </a>
                    <a
                      href={m.href("crm-deals", {
                        view: d.id,
                        full: "1",
                        section: "Lịch sử",
                      })}
                    >
                      Lịch sử cơ hội
                    </a>
                  </div>
                </>
              )}
            </>
          )}
        />
      )}
      {!d && isCustomer && c.active && (
        <a href={m.href("crm-deals", { view: "new", from: c.id })}>
          Tạo cơ hội
        </a>
      )}
    </section>
  );
}
function StepDetail({
  current,
  labels,
  state,
  summary,
  detail,
}: {
  current: number;
  labels: string[];
  state: string;
  summary?: string;
  detail: (i: number) => React.ReactNode;
}) {
  const [selected, pick] = useState(-1);
  const note =
    summary ||
    (state === "late"
      ? "Quá hạn"
      : state === "wait"
        ? "Cần bổ sung"
        : "Đang xử lý");
  return (
    <>
      <Rail label="Các bước bán hàng" focusIndex={current}>
        {labels.map((s, i) => (
          <button
            className="vj-stage"
            type="button"
            key={s}
            aria-current={i === current ? "step" : undefined}
            aria-expanded={i === selected}
            data-state={i < current ? "done" : i === current ? state : "base"}
            onClick={() => pick(i === selected ? -1 : i)}
          >
            <span>
              {i + 1}. {s}
            </span>
            <small>{i < current ? "Đã qua" : i === current ? note : ""}</small>
          </button>
        ))}
      </Rail>
      <div className="vj-caption">
        <b>
          Bước {current + 1}/{labels.length} · {labels[current]}
        </b>
        <span className={state === "late" || state === "lost" ? "vj-hot" : ""}>
          {note}
        </span>
      </div>
      {selected !== -1 && (
        <div className="vj-details">
          <strong>
            {selected + 1}. {labels[selected]} ·{" "}
            {selected === current
              ? note
              : selected < current
                ? "Đã qua"
                : "Chưa tới"}
          </strong>
          <div className="vj-facts">{detail(selected)}</div>
        </div>
      )}
    </>
  );
}

export function Attention({ row }: { row: Row }) {
  const m = useSales(),
    d = row.kind === "deal" ? row : undefined;
  const c = d ? m.db[resolveCustomer(m.db, d.customer ?? "")] : row;
  if (!c || c.kind !== "customer") return null;
  const items = attention(m.db, c, m.today, d);
  return (
    <section className="vj vj-alerts">
      <h3>
        <ClipboardCheck size={19} />
        Việc cần xử lý · {items.length}
      </h3>
      {!items.length && (
        <p>
          <CheckCircle2 size={16} /> Chưa có cảnh báo.
        </p>
      )}
      {items.map(({ row: r, title, late, due, create, label }) => (
        <a
          key={r.id + title}
          href={
            create
              ? m.href("crm-activities", { view: "new", from: r.id })
              : m.href(slugOf(r), {
                  view: r.id,
                  full: "1",
                  ...(r.kind === "customer" ? { edit: "1" } : {}),
                })
          }
        >
          <strong className={late ? "vj-hot" : ""}>
            <AlertCircle size={16} />
            {title}
          </strong>
          <span>
            {r.id} · {r.rep || c.rep || "Chưa giao"}
          </span>
          <span>
            {due ? (late ? "Quá hạn " : "Hạn ") + vi(due) : "Chưa có hạn"}
          </span>
          <b>
            {label} <ChevronRight size={14} />
          </b>
        </a>
      ))}
    </section>
  );
}

export function CustomerVisuals({ customer: c }: { customer: Row }) {
  const m = useSales(),
    f = figuresOf(m.db, c, m.today);
  const paid = Math.max(0, f.ordered - f.debt),
    rate = f.ordered ? Math.round((paid / f.ordered) * 100) : 0;
  const interest = new Map<string, Set<string>>();
  for (const r of recordsOf(m.db, c, "deal")) {
    for (const line of r.lines ?? []) {
      const product = m.db[line.sku];
      if (!product) continue;
      const key = [product.brand, product.name].filter(Boolean).join(" · ");
      const ids = interest.get(key) ?? new Set<string>();
      ids.add(r.id);
      interest.set(key, ids);
    }
  }
  const items = [...interest]
    .sort((a, b) => b[1].size - a[1].size)
    .slice(0, 5)
    .map(([key, ids]) => ({ key, label: key, value: ids.size }));
  return (
    <div className="vj-charts">
      {f.ordered > 0 && (
        <section>
          <h3>Tình hình thanh toán</h3>
          <div className="vj-balance">
            <b
              style={{
                background: "conic-gradient(#0a9984 " + rate + "%, #e9973e 0)",
              }}
            >
              <span>{rate}%</span>
            </b>
            <div>
              <p>Đã thu · {short(paid)}</p>
              <p>Còn nợ · {short(f.debt)}</p>
            </div>
          </div>
        </section>
      )}
      {items.length > 0 && (
        <section>
          <h3>Sản phẩm quan tâm · số cơ hội</h3>
          <Bars items={items} format={(n) => String(n)} />
        </section>
      )}
    </div>
  );
}
