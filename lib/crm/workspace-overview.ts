import { sliceValue } from "./dashboard";
import { datedGoal, goalsFor, num, short, sum } from "./sales-calc";
import { reps } from "./presentation";
import type { Figures } from "./workspace";

export const percent = (n: number, base: number) =>
  base > 0 ? num(Math.round((1000 * n) / base) / 10) + "%" : "—";

export const salesCards = [
  "doanh-so",
  "don-hang",
  "da-thu",
  "con-phai-thu",
] as const;

type Overview = {
  title: string;
  info: string;
  progress?: number;
  rows: [string, number][];
};

// Use the same scoped entries as the detail lists. Receipts are dated by payment,
// while the outstanding balance belongs to orders placed in the selected period.
export function cardOverview(
  f: Figures,
): Record<(typeof salesCards)[number], Overview> {
  const { panels, input, brand, goal } = f;
  const [sales, count, paid, debt] = salesCards.map((id) =>
    sliceValue(panels[id], panels[id].slices[0]),
  );
  const orders = panels["don-hang"].slices[0].entries;
  const delivered = orders.filter(
    (e) => input.db[e.id].status === "Đã giao",
  ).length;
  const delivering = orders.filter((e) =>
    ["Đang giao", "Giao một phần"].includes(input.db[e.id].status),
  ).length;
  const late = sum(panels["con-phai-thu"].slices[0].entries, (e) =>
    sum(e.points, ([date, amount]) => (date < input.today ? amount : 0)),
  );
  const hasTarget = !brand && goal > 0;
  return {
    "doanh-so": {
      title: "Doanh số",
      info: brand
        ? "Thương hiệu " + brand
        : hasTarget
          ? percent(sales, goal) + " mục tiêu " + short(goal)
          : "Chưa đặt mục tiêu",
      progress: hasTarget ? sales / goal : undefined,
      rows: hasTarget
        ? [
            ["Doanh số", sales],
            ["Mục tiêu", goal],
            [
              sales > goal ? "Vượt mục tiêu" : "Còn thiếu",
              Math.abs(goal - sales),
            ],
          ]
        : [["Doanh số", sales]],
    },
    "don-hang": {
      title: "Đơn hàng",
      info: delivered + " đã giao · " + (count - delivered) + " còn lại",
      progress: count ? delivered / count : undefined,
      rows: [
        ["Đã giao", delivered],
        ["Đang giao", delivering],
        ["Chưa giao", count - delivered - delivering],
      ],
    },
    "da-thu": {
      title: "Đã thu",
      info:
        sales > 0 ? percent(paid, sales) + " doanh số" : "Theo ngày thu tiền",
      progress: sales > 0 ? paid / sales : undefined,
      rows: [
        ["Đã thu trong kỳ", paid],
        ["Doanh số trong kỳ", sales],
      ],
    },
    "con-phai-thu": {
      title: "Còn phải thu",
      info: short(late) + " quá hạn",
      progress: debt ? late / debt : undefined,
      rows: [
        ["Quá hạn", late],
        ["Chưa đến hạn", debt - late],
      ],
    },
  };
}

export function calendarSeries(f: Figures, quarterly: boolean) {
  const panel = f.panels[quarterly ? "quy" : "thang"];
  const targets = goalsFor(f.config, f.mine ? reps[0] : undefined);
  return panel.slices.map((s) => {
    const { start, end } = s.range!;
    return {
      key: s.key,
      label: s.label,
      value: sliceValue(panel, s),
      count: s.entries.length,
      target: f.brand ? undefined : datedGoal(targets, start, end),
      missing: start > f.input.today,
      selected: f.to >= start && f.to <= end,
    };
  });
}
