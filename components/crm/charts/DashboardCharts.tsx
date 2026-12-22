import { useSales } from "../useSales";
import { ChartCard, Columns, Lines, Bars, Shares } from "./Charts";
import { reps } from "../../../lib/crm/presentation";
import type { Row } from "../../../lib/crm/sales-model";
import {
  ages,
  cash,
  confirmed,
  cumulative,
  datedGoal,
  debt,
  dealLane,
  dues,
  employeeShare,
  monthKey,
  monthlyStats,
  paid,
  pipeline,
  plus,
  ratio,
  saleLines,
  saleValue,
  short,
  sum,
  total,
  vi,
} from "../../../lib/crm/sales-calc";

const ageNames = ["Chưa đến hạn", "1–30", "31–60", "61–90", "Trên 90"];
const lanes = ["Khảo sát", "Tư vấn", "Báo giá", "Chốt & triển khai"];

export function DashboardCharts({
  orders,
  booked,
  placed,
  deals,
  config,
  weight,
  from,
  to,
  period,
}: {
  orders: Row[];
  booked: Row[];
  placed: Row[];
  deals: Row[];
  config: Row;
  weight: number;
  from: string;
  to: string;
  period: string;
}) {
  const m = useSales();
  const span = vi(from) + " – " + vi(to);

  const monthly = monthlyStats(orders, config, m.today, weight).map((x, i) => ({
    key: String(i + 1),
    label: "Tháng " + (i + 1),
    value: x.sales,
    target: x.goal,
    note: x.goal ? ratio(x.sales, x.goal) + " mục tiêu" : "",
    month: x.month,
  }));
  const pickMonth = (key: string) => {
    const i = Number(key) - 1;
    m.set({
      period: "Tùy chọn",
      start: monthly[i].month + "-01",
      end: i === 11 ? m.today : plus(monthKey(i + 1) + "-01", -1),
    });
  };

  const trend = cumulative(orders, from, to, period).map((t) => ({
    key: t.end,
    label: vi(t.end),
    value: t.sales,
    prior: t.previous,
  }));

  // Debt is read from every order in scope, whatever period is selected.
  const sold = orders.filter(confirmed);
  const aging = ages(sold, m.today);
  const owed = sum(sold, debt);

  const open = deals.filter((r) => r.status === "Đang mở");
  const funnel = lanes.map((label, i) => {
    const arr = open.filter((d) => dealLane(d.step!) === i);
    return {
      key: label,
      label,
      value: sum(arr, total),
      note: arr.length + " cơ hội",
      count: arr.length,
      forecast: pipeline(arr, config).forecast,
      href: m.href("crm-deals", { metric: "0" }),
    };
  });

  const staff = reps
    .filter((x) => weight === 1 || x === reps[0])
    .map((name) => {
      const value = sum(
          booked.filter((r) => r.rep === name),
          (r) => saleValue(r, from, to),
        ),
        target = datedGoal(
          config,
          from,
          to,
          employeeShare(reps.indexOf(name)),
        );
      return {
        key: name,
        label: name,
        value,
        target,
        note: target ? ratio(value, target) + " mục tiêu" : "Chưa đặt mục tiêu",
        href: m.href("crm-reports", { tab: "Nhân viên" }),
      };
    });

  const byCategory = new Map<string, number>();
  for (const o of booked)
    for (const e of saleLines(o, from, to)) {
      const item = m.db[o.lines![e.index].sku];
      const name = m.db[item?.parent ?? ""]?.name || "Khác";
      byCategory.set(name, (byCategory.get(name) ?? 0) + e.amount);
    }
  const ranked = [...byCategory].sort((a, b) => b[1] - a[1]);
  const categories = [
    ...ranked.slice(0, 5),
    ...(ranked.length > 5
      ? [["Còn lại", sum(ranked.slice(5), (x) => x[1])] as [string, number]]
      : []),
  ].map(([label, value]) => ({ key: label, label, value }));

  // Four weeks from this Monday; anything already due is kept apart.
  const monday = plus(m.today, -((new Date(m.today).getUTCDay() + 6) % 7));
  const due = sold.flatMap(dues);
  const coming = [
    {
      key: "Quá hạn",
      label: "Quá hạn",
      value: sum(
        due.filter((d) => d.date < m.today),
        (d) => d.amount,
      ),
    },
    ...[0, 1, 2, 3].map((i) => {
      const start = plus(monday, 7 * i),
        end = plus(start, 6);
      const label = vi(start).slice(0, 5) + "–" + vi(end).slice(0, 5);
      return {
        key: label,
        label,
        value: sum(
          due.filter(
            (d) => d.date >= m.today && d.date >= start && d.date <= end,
          ),
          (d) => d.amount,
        ),
      };
    }),
  ];

  const share = (test: (o: Row) => number): [string, number][] =>
    ["Đủ", "Một phần", "Chưa"].map((name, i) => [
      name,
      placed.filter((o) => test(o) === i).length,
    ]);
  const statuses = [
    {
      label: "Giao hàng",
      parts: share((o) => {
        const lines = o.lines ?? [];
        return lines.every((l) => (l.delivered ?? 0) >= l.qty)
          ? 0
          : lines.some((l) => (l.delivered ?? 0) > 0)
            ? 1
            : 2;
      }),
    },
    {
      label: "Thu tiền",
      parts: share((o) => (!debt(o) ? 0 : paid(o) ? 1 : 2)),
    },
    {
      label: "Ghi doanh số",
      parts: [
        ["Đã ghi", placed.filter((o) => o.recognition === "Đã ghi").length],
        ["Chưa ghi", placed.filter((o) => o.recognition !== "Đã ghi").length],
      ] as [string, number][],
    },
  ];

  const stock = m
    .rows("product")
    .filter((r) => r.nature === "Hàng hóa")
    .map((r) => ({
      row: r,
      available: m.stock(r.id).available,
      min: r.minStock ?? 0,
    }))
    .filter((x) => x.available < x.min)
    .map((x) => ({
      key: x.row.id,
      label: x.row.id,
      note: x.row.name,
      value: Math.max(0, x.available),
      target: x.min,
      display: x.available + " / " + x.min,
      tone: "warn" as const,
      href: m.href("crm-products", { view: x.row.id }),
    }));

  const money = (items: { label: string; value: number }[]) =>
    items.map((x) => [x.label, cash(x.value)]);
  return (
    <div className="vz-grid sx">
      <ChartCard
        wide
        title="Doanh số và mục tiêu 12 tháng"
        unit="Gồm VAT · đồng · bấm một tháng để lọc"
        table={{
          head: ["Tháng", "Thực tế", "Mục tiêu"],
          rows: monthly.map((x) => [x.label, cash(x.value), cash(x.target)]),
        }}
      >
        <Columns
          items={monthly}
          format={short}
          full={cash}
          onPick={pickMonth}
        />
      </ChartCard>
      <ChartCard
        title="Tuổi nợ"
        unit={"Toàn bộ nợ trong phạm vi · " + short(owed)}
        table={{
          head: ["Nhóm tuổi (ngày)", "Còn phải thu"],
          rows: ageNames.map((n, i) => [n, cash(aging[i])]),
        }}
      >
        <Bars
          format={short}
          items={ageNames.map((label, i) => ({
            key: label,
            label,
            value: aging[i],
            tone: i ? "warn" : undefined,
            href: m.href("crm-reports", { tab: "Công nợ", period: "Năm" }),
          }))}
        />
      </ChartCard>
      <ChartCard
        wide
        title="Doanh số lũy kế so kỳ trước"
        unit={"Gồm VAT · " + span}
        table={{
          head: ["Đến ngày", "Kỳ này", "Kỳ trước"],
          rows: trend.map((t) => [
            t.label,
            cash(t.value),
            t.prior === null ? "Chưa có kỳ so sánh" : cash(t.prior),
          ]),
        }}
      >
        <Lines items={trend} format={short} full={cash} />
      </ChartCard>
      <ChartCard
        title="Cơ hội đang mở"
        unit={"Dự báo " + cash(pipeline(open, config).forecast)}
        table={{
          head: ["Giai đoạn", "Số cơ hội", "Giá trị", "Dự báo"],
          rows: funnel.map((f) => [
            f.label,
            String(f.count),
            cash(f.value),
            cash(f.forecast),
          ]),
        }}
      >
        <Bars items={funnel} format={short} />
      </ChartCard>
      <ChartCard
        title="Nhân viên so mục tiêu"
        unit={"Gồm VAT · " + span + " · vạch là mục tiêu"}
        table={{
          head: ["Nhân viên", "Doanh số", "Mục tiêu"],
          rows: staff.map((s) => [s.label, cash(s.value), cash(s.target)]),
        }}
      >
        <Bars items={staff} format={short} />
      </ChartCard>
      <ChartCard
        title="Doanh số theo loại hàng"
        unit={"Gồm VAT · " + span}
        table={{ head: ["Loại hàng", "Doanh số"], rows: money(categories) }}
      >
        <Bars items={categories} format={short} />
      </ChartCard>
      <ChartCard
        title="Dự kiến thu 4 tuần"
        unit="Toàn bộ nợ trong phạm vi · tuần thứ Hai – Chủ nhật"
        table={{ head: ["Khoảng", "Số tiền"], rows: money(coming) }}
      >
        <Bars
          format={short}
          items={coming.map((c, i) => ({
            ...c,
            tone: i ? undefined : "warn",
          }))}
        />
      </ChartCard>
      <ChartCard
        title="Tình trạng đơn hàng"
        unit={placed.length + " đơn đặt · " + span}
        table={{
          head: ["Việc", "Kết quả"],
          rows: statuses.map((s) => [
            s.label,
            s.parts.map((p) => p.join(" ")).join(" · "),
          ]),
        }}
      >
        <Shares rows={statuses} />
      </ChartCard>
      <ChartCard
        title={"Cảnh báo tồn kho · " + stock.length}
        unit="Khả dụng / tối thiểu · vạch là mức tối thiểu"
        table={{
          head: ["Mã", "Khả dụng / tối thiểu"],
          rows: stock.map((s) => [s.label, s.display]),
        }}
      >
        <Bars
          items={stock}
          format={String}
          empty="Không có mã dưới mức tối thiểu."
        />
      </ChartCard>
    </div>
  );
}
