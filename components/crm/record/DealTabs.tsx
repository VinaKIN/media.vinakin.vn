import { useState, type ReactNode } from "react";
import { useSales } from "../useSales";
import { RecordLink } from "../RecordLink";
import { Dialog, Facts } from "../SalesUI";
import { Listing } from "./Listing";
import { activitiesOf } from "./RecordTabs";
import { isOpenTask, steps, type Row } from "../../../lib/crm/sales-model";
import {
  cash,
  days,
  num,
  period,
  quantity,
  ratio,
  resolveCustomer,
  sum,
  total,
  totals,
  vi,
} from "../../../lib/crm/sales-calc";
import { latest } from "../../../lib/crm/sales-store";
import { supplyText } from "../../../lib/crm/lots";
import { siteTab } from "../../../lib/crm/web-view";
import { dealStats, missingToMove } from "../../../lib/crm/deal";
import { reps } from "../../../lib/crm/presentation";

export const dealTabs = {
  goods: "Hàng hóa",
  papers: "Báo giá & đơn",
  people: "Liên hệ & đối thủ",
};

export function useMissing(r: Row) {
  const m = useSales();
  if (r.status !== "Đang mở") return "";
  if (r.step === 8)
    return m.rows("order").some((o) => o.deal === r.id && o.status !== "Đã hủy")
      ? ""
      : "đơn hàng liên kết";
  if (r.step === 9) return "xác nhận đơn để ghi thắng";
  return missingToMove(m.db, r, (q) => latest(m.db, q)).join(", ");
}

// Ten steps in a row. A step opens the move dialog and never moves by itself.
export function StepBar({ row: r }: { row: Row }) {
  const m = useSales(),
    missing = useMissing(r),
    now = r.step ?? 1,
    limit = m.db.settings.deadlines?.[now - 1] ?? 0,
    here = days(r.entered ?? r.date, m.today),
    movable = r.status === "Đang mở" && !!r.rep;
  return (
    <section aria-label="Các bước bán hàng">
      <ol className="sx-steps">
        {steps.map((name, i) => (
          <li key={name} data-done={i + 1 < now || undefined}>
            <button
              type="button"
              aria-current={i + 1 === now ? "step" : undefined}
              // The tenth step is reached by confirming the order.
              disabled={!movable || i + 1 === now || i === 9}
              onClick={() => m.set({ op: "move", step: String(i + 1) })}
            >
              <b>{i + 1}</b>
              {name}
            </button>
          </li>
        ))}
      </ol>
      <p>
        {r.status} · Vào bước {now} ngày {vi(r.entered ?? r.date)}
        {r.status === "Đang mở" && (
          <>
            {" "}
            · {here} ngày, hạn {limit} ngày
            {here > limit && <b className="red"> · Quá hạn</b>}
          </>
        )}
      </p>
      {r.status === "Đang mở" && (
        <p>
          {missing
            ? "Để sang bước kế còn thiếu: " + missing + "."
            : "Đủ điều kiện sang bước kế."}
        </p>
      )}
    </section>
  );
}

// What the figures at the top of the page do not show.
export function DealFacts({ row: r }: { row: Row }) {
  const m = useSales(),
    next = activitiesOf(m, r).filter(isOpenTask).at(-1);
  return (
    <Facts
      items={[
        ["Khách hàng", <RecordLink key="c" id={r.customer} />],
        ["Ngày dự kiến chốt", r.due ? vi(r.due) : "Chưa nhập"],
        [
          "Việc tiếp theo",
          next
            ? next.name + " · " + vi(next.date)
            : r.next
              ? "Hẹn " + vi(r.next)
              : "Chưa có",
        ],
        ["Tuổi cơ hội", days(r.date, m.today) + " ngày"],
        ...(m.db[r.site ?? ""]
          ? ([
              [
                siteTab,
                <a
                  key="s"
                  href={m.href("crm-deals", { tab: siteTab, view: r.site! })}
                >
                  {m.db[r.site!].name}
                </a>,
              ],
            ] as [string, ReactNode][])
          : []),
      ]}
    />
  );
}

export function DealGoods({ row: r }: { row: Row }) {
  const m = useSales(),
    { breakdown } = totals(r.lines ?? [], r.discount);
  return (
    <>
      <Listing
        empty={
          "Chưa có dòng hàng" +
          (r.amount ? "; đang dùng giá trị ước tính " + cash(r.amount) : "") +
          ". Bấm Sửa để thêm."
        }
        head={["Mã", "Hàng hóa", "Số lượng", "Khả dụng", "Đơn giá", "Gồm VAT"]}
        rows={(r.lines ?? []).map((l, i) => {
          const left = m.stock(l.sku).available;
          return {
            key: l.sku + i,
            cells: [
              <a key="a" href={m.href("crm-products", { view: l.sku })}>
                {l.sku}
              </a>,
              m.db[l.sku]?.name,
              num(quantity(l)) + " " + (m.db[l.sku]?.unit ?? ""),
              (m.db[l.sku]?.nature === "Hàng hóa"
                ? supplyText(m.stock, m.way, l.sku, "", m.today)
                : num(left)) + (left < quantity(l) ? " · Thiếu" : ""),
              cash(l.price),
              cash(breakdown[i].amount),
            ],
          };
        })}
      />
      {!!r.lines?.length && (
        <p>
          <b>Tổng gồm VAT: {cash(total(r))}</b>
        </p>
      )}
    </>
  );
}

export function DealPapers({ row: r }: { row: Row }) {
  const m = useSales();
  const orders = m.relations.get(r.id)?.linked_order_ids ?? [];
  const buying = m.params.part === "Mua hàng";
  const papers = [
    ...(buying ? [] : m.rows("quote").filter((x) => x.deal === r.id)),
    ...orders.map((id) => m.db[id]),
  ].sort((a, b) => b.date.localeCompare(a.date));
  return (
    <>
      <div className="rel-chips">
        {["Bán hàng", "Mua hàng"].map((tab) => (
          <button
            type="button"
            key={tab}
            aria-pressed={buying === (tab === "Mua hàng")}
            onClick={() => m.set({ part: tab })}
          >
            {tab} · {orders.length} đơn
          </button>
        ))}
      </div>
      {m.role !== "director" && r.rep && r.status === "Đang mở" && !buying && (
        <a
          className="sx-link"
          href={m.href("crm-quotes", { view: "new", from: r.id })}
        >
          Lập báo giá
        </a>
      )}
      <Listing
        empty="Chưa có báo giá hay đơn hàng cho cơ hội này."
        head={["Mã", "Loại", "Ngày", "Trạng thái", "Giá trị gồm VAT"]}
        rows={papers.map((x) => ({
          key: x.id,
          cells: [
            <a
              key="a"
              href={m.href(x.kind === "quote" ? "crm-quotes" : "crm-orders", {
                view: x.id,
              })}
            >
              {x.id}
            </a>,
            x.kind === "quote" ? "Báo giá" : "Đơn hàng",
            vi(x.date),
            x.status,
            cash(total(x)),
          ],
        }))}
      />
    </>
  );
}

export function DealPeople({ row: r }: { row: Row }) {
  const m = useSales(),
    id = resolveCustomer(m.db, r.customer ?? "");
  return (
    <>
      <h3>Liên hệ</h3>
      <Listing
        empty="Khách hàng này chưa có người liên hệ."
        head={["Tên", "Vai trò", "Điện thoại", "Người chính"]}
        rows={m
          .rows("contact")
          .filter((x) => resolveCustomer(m.db, x.customer ?? "") === id)
          .map((x) => ({
            key: x.id,
            cells: [
              <a key="a" href={m.href("crm-contacts", { view: x.id })}>
                {x.name}
              </a>,
              x.job || "—",
              x.phone ? (
                <a key="t" href={"tel:" + x.phone}>
                  {x.phone}
                </a>
              ) : (
                "—"
              ),
              x.main ? "Chính" : "Khác",
            ],
          }))}
      />
      <h3>Đối thủ</h3>
      <p>
        {r.rival || "Chưa ghi đối thủ. Bấm Sửa để nhập tên và điểm khác biệt."}
      </p>
    </>
  );
}

export function DealStats({ close }: { close: () => void }) {
  const m = useSales(),
    [span, choose] = useState("Tháng");
  const { from, to } = period(m.today, { period: span }),
    rows = dealStats(
      m.db,
      m.rows("deal"),
      m.leader ? [...reps] : [reps[0]],
      from,
      to,
    );
  const cells = (x: Omit<(typeof rows)[number], "rep">, name: string) => [
    name,
    cash(x.goal),
    cash(x.won) + " · " + x.wins + " cơ hội",
    cash(x.open) + " · " + x.count + " cơ hội",
    cash(x.forecast),
    x.goal ? ratio(x.won, x.goal) : "Chưa có mục tiêu",
  ];
  const all = (k: "goal" | "won" | "wins" | "open" | "count" | "forecast") =>
    sum(rows, (x) => x[k]);
  return (
    <Dialog wide title="Thống kê nhanh cơ hội" onClose={close}>
      <div className="sx-tabs" role="group" aria-label="Kỳ thống kê">
        {["Tháng", "Quý", "Năm"].map((x) => (
          <button
            key={x}
            type="button"
            aria-pressed={x === span}
            onClick={() => choose(x)}
          >
            {x}
          </button>
        ))}
      </div>
      <Listing
        empty=""
        head={[
          "Nhân viên",
          "Mục tiêu",
          "Đã thắng",
          "Đang mở",
          "Dự báo",
          "% đạt",
        ]}
        rows={[
          ...rows.map((x) => ({ key: x.rep, cells: cells(x, x.rep) })),
          ...(m.leader
            ? [
                {
                  key: "all",
                  cells: cells(
                    {
                      goal: all("goal"),
                      won: all("won"),
                      wins: all("wins"),
                      open: all("open"),
                      count: all("count"),
                      forecast: all("forecast"),
                    },
                    "Tổng",
                  ).map((c) => <b key={c}>{c}</b>),
                },
              ]
            : []),
        ]}
      />
      <p>
        {vi(from)} – {vi(to)}. % đạt = giá trị cơ hội thắng trong kỳ / mục tiêu
        doanh số cùng kỳ. Doanh số đã ghi xem ở Báo cáo, tab Mục tiêu.
      </p>
    </Dialog>
  );
}
