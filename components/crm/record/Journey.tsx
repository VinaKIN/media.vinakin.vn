import {groupStage,phases} from "../../../lib/crm/atelier";
import { useState } from "react";
import {
  AlertCircle,
  Check,
  Clock3,
  CalendarDays,
  ChevronDown,
  UserRound,
  X,
  CheckCircle2,
  ChevronRight,
  ClipboardCheck,
  Route,
} from "lucide-react";
import type { Row } from "../../../lib/crm/sales-model";
import {
  debt,
  plus,
  short,
  vi,
  resolveCustomer,
} from "../../../lib/crm/sales-calc";
import {
  attention,
  customerDeals,
  focusOf,
  dealLabels,
  profile,
} from "../../../lib/crm/journey";
import { dealFigures } from "../../../lib/crm/record-figures";
import { figuresOf, recordsOf } from "../../../lib/crm/customer-360";

import { useSales } from "../useSales";
import { slugOf } from "../RecordLink";
import { Bars } from "../charts/Charts";
import { dealTabs, useMissing } from "./DealTabs";
import { DealerCheck, HomeownerCheck, JourneyTrail } from "./JourneyTrail";
import { noContact } from "../../../lib/crm/web-view";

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
  const track: Track =
    tracks.find(([key]) => key === m.params.journeyTrack)?.[0] ?? "sale";
  const missing = useMissing(d ?? row);
  if (!c || c.kind !== "customer" || m.invalid) return null;
  const path = profile(m.db, c, d);
  const bar = path[track],
    full = track === "sale" && bar.labels === dealLabels;
  const open = d?.status === "Đang mở",
    f = d && dealFigures(m.db, d, m.today);
  const settled =
    track === "sale" &&
    bar.labels[5] === "Thu tiền" &&
    bar.at === 5 &&
    path.orders.every((o) => debt(o) === 0);
  const outcome =
    d?.status === "Thua"
      ? "Thất bại"
      : settled
        ? "Đã thu đủ"
        : d?.status === "Thắng" && full
          ? "Thành công"
          : "";
  const result = track === "sale" && !!outcome;
  const stopped = noContact(c) || !!(path.link && noContact(path.link));
  const late = full && f?.slow;
  const due = full && f?.open && !!f.limit && f.limit === f.waited;
  const journeyName = full
    ? "Công trình"
    : track !== "sale"
      ? ""
      : bar.labels[3] === "Chuyển đại lý"
        ? "Chủ nhà"
        : "Đại lý";
  return (
    <section className="vj vj-profile" aria-label="Tiến trình hồ sơ">
      <div className="vj-head jp-heading">
        <h3>
          <Route size={19} />
          Tiến trình {isCustomer ? "khách hàng" : "cơ hội"}
        </h3>
        {journeyName && <span className="jp-path">{journeyName}</span>}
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
        {d && isCustomer && (
          <a
            href={m.href("crm-deals", {
              view: d.id,
              full: "1",
              journeyTrack: track === "sale" ? "" : track,
            })}
          >
            Mở {d.id} <ChevronRight size={15} />
          </a>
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
              onClick={() =>
                m.set({ journeyTrack: key === "sale" ? "" : key }, true)
              }
            >
              {label}
            </button>
          ))}
        </div>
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
          overview={
            track === "sale" ? (
              <>
                {d && (
                  <NextWork
                    customer={c}
                    deal={d}
                    full={full}
                    missing={missing}
                    canSchedule={!stopped && journeyName !== "Chủ nhà"}
                  />
                )}
                {journeyName === "Chủ nhà" && (!d || open) && (
                  <HomeownerCheck customer={c} deal={d} path={path} />
                )}
                {journeyName === "Đại lý" && <DealerCheck path={path} />}
              </>
            ) : track === "buyer" ? (
              <div className="jp-facts">
                <span>{path.sent.length} báo giá đã gửi</span>
                <span>{path.orders.length} đơn đã xác nhận</span>
              </div>
            ) : track === "marketing" && path.link ? (
              <div className="jp-facts">
                <span>{path.link.source || "Chưa rõ nguồn"}</span>
                <span>{vi(path.link.date)}</span>
                <span>{path.link.rep || "Chưa giao"}</span>
              </div>
            ) : null
          }
          state={
            result
              ? settled || d?.status === "Thắng"
                ? "won"
                : "lost"
              : late
                ? "late"
                : due
                  ? "due"
                  : full && missing
                    ? "wait"
                    : "active"
          }
          summary={
            result
              ? outcome
              : late && f?.limit
                ? "Quá hạn " + (f.waited - f.limit) + " ngày"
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
      <JourneyTrail key={d?.id ?? c.id} path={path} deal={d} />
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
  overview,
}: {
  current: number;
  labels: string[];
  state: string;
  summary?: string;
  detail: (i: number) => React.ReactNode;
  overview: React.ReactNode;
}) {
  const [selected, pick] = useState(-1);
  const [expanded, expand] = useState(false);
  const note =
    summary ||
    (state === "late"
      ? "Quá hạn"
      : state === "wait"
        ? "Cần bổ sung"
        : state === "due"
          ? "Đến hạn hôm nay"
          : "Đang xử lý");
  const start = Math.max(0, Math.min(labels.length - 3, current - 1));
  return (
    <>
      <div className="jp-title" aria-live="polite">
        <strong>
          Bước {current + 1}/{labels.length} · {labels[current]}
        </strong>
        <span data-tone={state}>{note}</span>
      </div>
      {labels.length===10 && <div className="at-phases">{phases.map((label,i)=><button type="button" key={label} aria-pressed={groupStage(current+1)===i} onClick={()=>pick(groupStage(current+1)===i?current:i*3)}><small>{i===3?"10":(i*3+1)+"–"+(i*3+3)}</small>{label}</button>)}</div>}
      <div
        className="jp-track"
        role="group"
        aria-label="Các bước bán hàng"
        data-all={expanded}
      >
        {labels.map((label, i) => (
          <button
            key={label}
            type="button"
            className="jp-point"
            aria-current={i === current ? "step" : undefined}
            aria-expanded={i === selected}
            aria-label={`Bước ${i + 1}. ${label} · ${i === current ? note : i < current ? "Đã qua" : "Chưa tới"}`}
            data-near={i >= start && i < start + 3}
            data-tone={i < current ? "done" : i === current ? state : "future"}
            onClick={() => pick(i === selected ? -1 : i)}
          >
            <span>
              {i < current ? <Check size={15} strokeWidth={3} /> : i + 1}
            </span>
            <b>{label}</b>
          </button>
        ))}
      </div>
      <div className="jp-controls">
        <button
          type="button"
          aria-expanded={expanded}
          onClick={() => {
            expand(!expanded);
            pick(-1);
          }}
        >
          {expanded ? "Thu gọn" : "Xem cả " + labels.length + " bước"}{" "}
          <ChevronDown size={14} />
        </button>
      </div>
      {overview}
      {selected !== -1 && (
        <div className="vj-details" aria-live="polite">
          <div className="vj-head">
            <strong>
              {selected + 1}. {labels[selected]} ·{" "}
              {selected === current
                ? note
                : selected < current
                  ? "Đã qua"
                  : "Chưa tới"}
            </strong>
            <button
              type="button"
              aria-label="Đóng thông tin bước"
              onClick={() => pick(-1)}
            >
              <X size={16} />
            </button>
          </div>
          {selected !== current && (
            <p>
              Đang xem bước {selected + 1}. Hồ sơ vẫn ở bước {current + 1}.
            </p>
          )}
          <div className="vj-facts">{detail(selected)}</div>
        </div>
      )}
    </>
  );
}

function NextWork({
  customer,
  deal,
  full,
  missing,
  canSchedule,
}: {
  canSchedule: boolean;
  customer: Row;
  deal: Row;
  full: boolean;
  missing: string;
}) {
  const m = useSales(),
    focus = focusOf(m.db, customer, deal, m.today);
  if (!focus) return null;
  const f = dealFigures(m.db, deal, m.today);
  const task = (a: Row, late: boolean) => (
    <a
      className="jp-item"
      data-late={late}
      href={m.href("crm-activities", { view: a.id })}
    >
      <span>
        {late ? <AlertCircle size={15} /> : <ClipboardCheck size={15} />}
        {late ? "Việc quá hạn" : "Việc sắp tới"} · {vi(a.date)}
        {late && focus.late.length > 1 ? " · +" + (focus.late.length - 1) : ""}
      </span>
      <b>
        {a.name} <ChevronRight size={14} />
      </b>
    </a>
  );
  return (
    <>
      <div className="jp-facts">
        <span>
          <UserRound size={15} /> {deal.rep || "Chưa giao"}
        </span>
        {f.open && full && (
          <span>
            <Clock3 size={15} /> {f.waited} ngày ở bước này
          </span>
        )}
        {f.open && full && (
          <span className={f.slow ? "vj-hot" : ""}>
            {focus.deadline
              ? "Hạn bước " + vi(focus.deadline)
              : "Hạn bước chưa cấu hình"}
          </span>
        )}
        {focus.meeting && (
          <span className={f.late ? "vj-hot" : ""}>
            <CalendarDays size={15} />
            {f.late ? "Quá hẹn" : "Hẹn khách"} {vi(focus.meeting)}
          </span>
        )}
        {!f.open && <span>{deal.reason || deal.status}</span>}
      </div>
      {f.open && (
        <div className="jp-work">
          {focus.late.length > 0 && task(focus.late[0], true)}
          {focus.next
            ? task(focus.next, false)
            : canSchedule && (
                <a
                  className="jp-item"
                  href={m.href("crm-activities", {
                    view: "new",
                    from: deal.id,
                  })}
                >
                  <span>
                    <CalendarDays size={15} /> Chưa có việc sắp tới
                  </span>
                  <b>
                    Lên lịch chăm sóc <ChevronRight size={14} />
                  </b>
                </a>
              )}
          {full && (
            <a
              className="jp-item"
              href={m.href("crm-deals", {
                view: deal.id,
                full: "1",
                ...(deal.rep && f.step < 9
                  ? { op: "move", step: String(f.step + 1) }
                  : { section: dealTabs.papers }),
              })}
            >
              <span>
                <Route size={15} />
                {!deal.rep
                  ? "Cơ hội chưa giao"
                  : f.step >= 9
                    ? "Xác nhận đơn"
                    : "Bước kế · " + dealLabels[f.step]}
              </span>
              <b>
                {!deal.rep || f.step >= 9
                  ? "Xem báo giá và đơn"
                  : missing
                    ? "Cần " + missing
                    : "Xem điều kiện chuyển bước"}{" "}
                <ChevronRight size={14} />
              </b>
            </a>
          )}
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
