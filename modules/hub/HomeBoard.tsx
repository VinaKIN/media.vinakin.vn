import {
  ArrowUpRight,
  BadgeDollarSign,
  ChartNoAxesCombined,
  Wallet,
  CircleAlert,
  ChevronRight,
  Sparkles,
  ClipboardCheck,
  MessageCircle,
  ArrowRight,
  Search,
} from "lucide-react";
import type { Hub } from "./state";
import type { useHomeBoard } from "./useHomeBoard";
import {
  compact,
  day,
  href,
  link,
  money,
  related,
  searchRows,
} from "./logic/overview";
import { debt, saleValue, sum } from "../../lib/crm/sales-calc";
import type { Row } from "../../lib/crm/sales-model";
import { norm } from "../../lib/crm/relations";

function open(tab: string) {
  window.dispatchEvent(new CustomEvent("vh-open", { detail: { tab } }));
}
export function Rows({ h, rows }: { h: Hub; rows: Row[] }) {
  return (
    <>
      {rows.map((r) => (
        <a className="vh-line" key={r.id} href={link(r, h.portable)}>
          <span>
            <b>
              {r.id} · {r.name}
            </b>
            <small>
              {[
                r.status,
                r.rep,
                r.source,
                r.date?.split("-").reverse().join("/"),
              ]
                .filter(Boolean)
                .join(" · ")}
            </small>
          </span>
          <ChevronRight />
        </a>
      ))}
      {!rows.length && <p className="vh-empty">Không có hồ sơ phù hợp.</p>}
    </>
  );
}
type Props = {
  h: Hub;
  board: ReturnType<typeof useHomeBoard>;
};
export function HomeBoard({ h, board }: Props) {
  const { view, filter, q, selected, change, update } = board;
  const set = (filter: string) => update({ filter });
  const { x, portable, db } = h;
  const customers = view === "Khách hàng"
    ? searchRows(db, q).filter(r => r.kind === "customer")
    : [];
  const client = customers.find(r => r.id === selected);
  const relatedRows = client ? related(db, client) : [];
  const buckets = Array.from({ length: 6 }, (_, i) => {
    const key =
      day.slice(0, 5) +
      String(Number(day.slice(5, 7)) - 5 + i).padStart(2, "0");
    return {
      key,
      value: sum(x.orders, (r) => saleValue(r, key + "-01", key + "-31")),
    };
  });
  const peak = Math.max(...buckets.map((b) => b.value), 1);
  const entries = view !== "Cảnh báo" ? x.alerts : x.alerts.filter(
    (a) =>
      (!filter || a.kind === filter) &&
      norm(
        a.row.id + " " + a.row.name + " " + a.row.rep + " " + a.row.source,
      ).includes(norm(q)),
  );
  const cards = [
    {
      label: "Doanh số tháng",
      value: x.sales,
      Icon: ChartNoAxesCombined,
      hint: x.month.length + " đơn ghi doanh số",
      tone: "blue",
    },
    {
      label: "Đã thu",
      value: x.collected,
      Icon: Wallet,
      hint:
        (x.sales ? Math.round((x.collected / x.sales) * 100) : 0) +
        "% doanh số",
      tone: "green",
    },
    {
      label: "Còn phải thu",
      value: x.balance,
      Icon: BadgeDollarSign,
      hint: "Theo đơn tháng 12",
      tone: "gold",
    },
    {
      label: "Nợ quá hạn",
      value: x.overdue,
      Icon: CircleAlert,
      hint: x.late.length + " đơn tháng 12 · Xem mọi kỳ",
      tone: "red",
    },
  ];
  function alerts(limit?: number) {
    return (
      <>
        {entries.slice(0, limit).map(({ row, title, urgent }) => (
          <a className="vh-line" href={link(row, portable)} key={row.id}>
            <i className={urgent ? "vh-red" : "vh-gold"}>
              <CircleAlert />
            </i>
            <span>
              <b>{row.name || row.id}</b>
              <small>
                {title} · {row.source || row.rep || row.id}
              </small>
            </span>
            <ChevronRight />
          </a>
        ))}
        {!entries.length && (
          <p className="vh-empty">Không còn cảnh báo trong bộ lọc này.</p>
        )}
      </>
    );
  }
  if (view === "Cảnh báo")
    return (
      <section className="vh-card">
        <h2>Trung tâm cảnh báo · {entries.length}</h2>
        {filter === "Công nợ" && (
          <p>Quá hạn mọi kỳ · {x.lateAll.length} đơn · {money(x.overdueAll)}.
            {" "}Riêng đơn tháng 12 · {money(x.overdue)}.</p>
        )}
        <div className="vh-row vh-wrap">
          {["", "Tiếp nhận", "Công nợ", "Cơ hội", "Báo giá", "Chăm sóc"].map(
            (tag) => (
              <button
                aria-pressed={filter === tag}
                key={tag}
                onClick={() => set(tag)}
              >
                {tag || "Tất cả"}
              </button>
            ),
          )}
          <input
            type="search"
            placeholder="Tên, mã, nguồn hoặc phụ trách"
            aria-label="Lọc cảnh báo"
            value={q}
            onChange={(e) => update({ q: e.target.value })}
          />
        </div>
        {alerts()}
      </section>
    );
  if (view === "Khách hàng")
    return (
      <div className="vh-columns">
        <section className="vh-card">
          <h2>Khách hàng 360°</h2>
          <div className="vh-row">
            <Search />
            <input
              aria-label="Tìm khách hàng"
              type="search"
              value={q}
              onChange={(e) => update({ q: e.target.value, selected: "" })}
              placeholder="Tìm mã, tên, người phụ trách"
            />
          </div>
          <div className="vh-scroll">
            {!customers.length && <p role="status" className="vh-empty">Không tìm thấy khách hàng phù hợp.</p>}
            {customers.map((r) => (
                <button
                  className="vh-line"
                  aria-pressed={selected === r.id}
                  key={r.id}
                  onClick={() => update({ selected: r.id })}
                >
                  <span>
                    {r.name}
                    <small>
                      {r.id} · {r.rep}
                    </small>
                  </span>
                  <ChevronRight />
                </button>
              ))}
          </div>
        </section>
        <section className="vh-card">
          {client ? (
            <>
              <h2>{client.name}</h2>
              <p>
                {client.source || client.group} · {client.rep}
              </p>
              <div className="vh-row">
                <a className="vh-primary" href={link(client, portable)}>
                  Mở hồ sơ <ArrowUpRight />
                </a>
                <span>Công nợ {compact(sum(relatedRows, debt))}</span>
              </div>
              <h3>Lịch sử liên quan</h3>
              <div className="vh-scroll">
                <Rows
                  h={h}
                  rows={relatedRows.sort((a, b) =>
                    b.date.localeCompare(a.date),
                  )}
                />
              </div>
            </>
          ) : (
            <p>{customers.length ? "Chọn khách hàng để xem lịch sử, hoạt động và công nợ." : "Thử tìm theo tên hoặc mã khác."}</p>
          )}
        </section>
      </div>
    );
  if (view === "Vận hành")
    return (
      <section className="vh-card">
        <h2>Từ nguồn khách đến thu tiền</h2>
        <p>
          Quy mô từng nhóm hồ sơ trong phạm vi của bạn. Chọn một bước để xem
          danh sách. Dự báo từ {x.deals.length} cơ hội mở ·{" "}
          <b>{money(x.forecast)}</b>
        </p>
        <div className="vh-process">
          {[
            {
              title: "Marketing",
              rows: x.leads,
              info: "Tiếp nhận · Lọc trùng",
            },
            {
              title: "Khách hàng",
              rows: x.customers,
              info: "Bàn giao · Chăm sóc",
            },
            { title: "Cơ hội", rows: x.deals, info: "Đang mở · Tư vấn" },
            { title: "Báo giá", rows: x.quotes, info: "Lập · Theo dõi" },
            { title: "Đơn hàng", rows: x.orders, info: "Đã xác nhận · Giao" },
            {
              title: "Thu tiền",
              rows: x.orders.filter((r) => debt(r) > 0),
              info: "Đơn còn phải thu",
            },
          ].map((step) => (
            <button
              key={step.title}
              aria-pressed={filter === step.title}
              onClick={() => set(filter === step.title ? "" : step.title)}
            >
              <ArrowRight />
              {step.title}
              <strong>{step.rows.length}</strong>
              <small>{step.info}</small>
            </button>
          ))}
        </div>
        {filter ? (
          <div className="vh-scroll">
            <Rows
              h={h}
              rows={
                filter === "Marketing"
                  ? x.leads
                  : filter === "Khách hàng"
                    ? x.customers
                    : filter === "Cơ hội"
                      ? x.deals
                      : filter === "Báo giá"
                        ? x.quotes
                        : filter === "Đơn hàng"
                          ? x.orders
                          : x.orders.filter((r) => debt(r) > 0)
              }
            />
          </div>
        ) : (
          <>
            <h3>Nguồn tiếp nhận</h3>
            {x.channels.map((c) => (
              <div className="vh-line" key={c}>
                {c}
                <b>
                  {x.leads.filter((l) => (l.source || "Khác") === c).length}{" "}
                  khách tiềm năng
                </b>
              </div>
            ))}
            <button onClick={() => change("Cảnh báo", "Tiếp nhận")}>
              Kiểm tra khách chờ xử lý <ChevronRight />
            </button>
          </>
        )}
      </section>
    );
  return (
    <>
      <section className="vh-metrics">
        {cards.map(({ label, value, Icon, hint, tone }, i) => (
          <button
            className={"vh-card vh-stat vh-" + tone}
            key={label}
            title={money(value)}
            onClick={() =>
              i === 3
                ? change("Cảnh báo", "Công nợ")
                : set(filter === label ? "" : label)
            }
            aria-expanded={i === 3 ? undefined : filter === label}
          >
            <span>
              <i>
                <Icon />
              </i>
              {label}
              <ArrowUpRight />
            </span>
            <strong>{compact(value)}</strong>
            <small>{hint}</small>
          </button>
        ))}
      </section>
      {filter && (
        <section className="vh-card">
          <h2>{filter} · Tháng 12</h2>
          <Rows
            h={h}
            rows={
              filter === "Còn phải thu"
                ? x.placed.filter((r) => debt(r) > 0)
                : filter === "Đã thu"
                  ? x.payments
                  : x.month
            }
          />
        </section>
      )}
      <div className="vh-columns">
        <section className="vh-card">
          <div className="vh-row">
            <h2>Doanh số 6 tháng</h2>
            <a href={href(portable, "reports")}>
              Báo cáo <ArrowUpRight />
            </a>
          </div>
          <div className="vh-chart">
            {buckets.map((b) => (
              <div key={b.key} title={money(b.value)}>
                <small>{compact(b.value)}</small>
                <i style={{ height: Math.max(1, (b.value / peak) * 132) }} />
                <span>T{Number(b.key.slice(5))}</span>
              </div>
            ))}
          </div>
        </section>
        <section className="vh-card">
          <div className="vh-row">
            <h2>Cần xử lý</h2>
            <button onClick={() => change("Cảnh báo")}>
              Xem tất cả <ArrowRight />
            </button>
          </div>
          {h.totalPending > 0 && (
            <button className="vh-line" onClick={() => open("Duyệt")}>
              <ClipboardCheck />
              <span>
                <b>{h.totalPending} yêu cầu chờ duyệt</b>
                <small>
                  {h.pending[0]?.project.name ??
                    h.docs[0]?.name ??
                    h.asks[0]?.room.name}
                </small>
              </span>
              <ChevronRight />
            </button>
          )}
          {alerts(3)}
        </section>
      </div>
      <div className="vh-columns">
        <section className="vh-card">
          <h2>Việc sắp tới</h2>
          <Rows
            h={h}
            rows={x.tasks
              .filter((r) => r.date >= day)
              .sort((a, b) => a.date.localeCompare(b.date))
              .slice(0, 3)}
          />
        </section>
        <section className="vh-card">
          <h2>
            <Sparkles /> Trợ lý điều hành
          </h2>
          {[
            "Việc ưu tiên của ngày chốt",
            "Cơ hội nào thiếu lịch chăm sóc?",
            "Lead Gertio nào chưa phản hồi?",
          ].map((text) => (
            <button
              key={text}
              className="vh-line"
              onClick={() =>
                window.dispatchEvent(
                  new CustomEvent("vh-open", { detail: { tab: "AI", text } }),
                )
              }
            >
              {text}
              <ArrowRight />
            </button>
          ))}
          <button onClick={() => open("Chat")}>
            <MessageCircle /> Mở hộp thư
          </button>
        </section>
      </div>
    </>
  );
}
