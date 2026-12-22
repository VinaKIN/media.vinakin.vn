import type { ReactNode } from "react";
import { useSales } from "../useSales";
import { ChartCard, Columns, Lines, Bars, Shares } from "./Charts";
import {
  sliceValue,
  statusRows,
  type Panel,
} from "../../../lib/crm/dashboard";
import type { Row } from "../../../lib/crm/sales-model";
import {
  cash,
  datedGoal,
  employeeShare,
  monthlyStats,
  pipeline,
  ratio,
  short,
  sum,
  vi,
} from "../../../lib/crm/sales-calc";
import { reps } from "../../../lib/crm/presentation";

export function DashboardCharts({
  panels,
  orders,
  config,
  weight,
  from,
  to,
  placedCount,
  open,
  children,
}: {
  panels: Record<string, Panel>;
  orders: Row[];
  config: Row;
  weight: number;
  from: string;
  to: string;
  placedCount: number;
  open: (panel: string, key?: string) => void;
  children: ReactNode;
}) {
  const m = useSales();
  // Every figure below is the total of the entries its popup lists.
  const items = (id: string) =>
    panels[id].slices.map((s) => ({
      key: s.key,
      label: s.label,
      value: sliceValue(panels[id], s),
      prior: s.prior ?? null,
      entries: s.entries,
    }));

  const goals = monthlyStats(orders, config, m.today, weight);
  const monthly = items("thang").map((x, i) => ({
    ...x,
    target: goals[i].goal,
    note: goals[i].goal ? ratio(x.value, goals[i].goal) + " mục tiêu" : "",
  }));
  const trend = items("luy-ke").map((t) => ({ ...t, label: vi(t.key) }));
  const aging = items("tuoi-no").map((x, i) => ({
    ...x,
    tone: i ? ("warn" as const) : undefined,
  }));
  const owed = sum(aging, (x) => x.value);

  const forecast = (ids: string[]) =>
    pipeline(
      ids.map((id) => m.db[id]),
      config,
    ).forecast;
  const funnel = items("co-hoi").map((x) => ({
    ...x,
    note: x.entries.length + " cơ hội",
    forecast: forecast(x.entries.map((e) => e.id)),
  }));
  const allForecast = sum(funnel, (f) => f.forecast);

  const staff = items("nhan-vien")
    .filter((x) => weight === 1 || x.key === reps[0])
    .map((x) => {
      const target = datedGoal(
        config,
        from,
        to,
        employeeShare(reps.indexOf(x.key)),
      );
      return {
        ...x,
        target,
        note: target
          ? ratio(x.value, target) + " mục tiêu"
          : "Chưa đặt mục tiêu",
      };
    });
  const categories = items("loai");
  const coming = items("du-kien-thu").map((c, i) => ({
    ...c,
    tone: i ? undefined : ("warn" as const),
  }));
  const parts = items("trang-thai");
  const statuses = statusRows.map(([id, label, names]) => ({
    label,
    parts: names.map(
      (name, i) =>
        [name, parts.find((x) => x.key === id + "-" + i)!.value] as [
          string,
          number,
        ],
    ),
  }));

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
    <div className="vz-board sx">
      <section className="vz-section" aria-label="Doanh số">
        <h2>Doanh số</h2>
        <div className="vz-grid vz-pair">
          <ChartCard
            wide
            title="Doanh số và mục tiêu 12 tháng"
            unit="Gồm VAT"
            table={{
              head: ["Tháng", "Thực tế", "Mục tiêu"],
              rows: monthly.map((x) => [x.label, cash(x.value), cash(x.target)]),
            }}
          >
            <Columns
              items={monthly}
              format={short}
              full={cash}
              onPick={(key) => open("thang", key)}
            />
          </ChartCard>
          <ChartCard
            title="Nhân viên so mục tiêu"
            unit="Vạch trắng là mục tiêu"
            table={{
              head: ["Nhân viên", "Doanh số", "Mục tiêu"],
              rows: staff.map((s) => [s.label, cash(s.value), cash(s.target)]),
            }}
          >
            <Bars
              items={staff}
              format={short}
              onPick={(key) => open("nhan-vien", key)}
            />
          </ChartCard>
          <ChartCard
            wide
            title="Doanh số lũy kế so kỳ trước"
            unit="Gồm VAT"
            table={{
              head: ["Đến ngày", "Kỳ này", "Kỳ trước"],
              rows: trend.map((t) => [
                t.label,
                cash(t.value),
                t.prior === null ? "Chưa có kỳ so sánh" : cash(t.prior),
              ]),
            }}
          >
            <Lines
              items={trend}
              format={short}
              full={cash}
              onPick={(key) => open("luy-ke", key)}
            />
          </ChartCard>
          <ChartCard
            title="Doanh số theo loại hàng"
            unit="Gồm VAT"
            table={{ head: ["Loại hàng", "Doanh số"], rows: money(categories) }}
          >
            <Bars
              items={categories}
              format={short}
              onPick={(key) => open("loai", key)}
            />
          </ChartCard>
        </div>
      </section>
      <section className="vz-section" aria-label="Công nợ và cơ hội">
        <h2>Công nợ và cơ hội</h2>
        <div className="vz-grid">
          <ChartCard
            title="Tuổi nợ"
            unit={"Toàn bộ nợ · " + short(owed)}
            table={{
              head: ["Nhóm tuổi (ngày)", "Còn phải thu"],
              rows: money(aging),
            }}
          >
            <Bars
              format={short}
              items={aging}
              onPick={(key) => open("tuoi-no", key)}
            />
          </ChartCard>
          <ChartCard
            title="Dự kiến thu 4 tuần"
            unit="Toàn bộ nợ · theo tuần"
            table={{ head: ["Khoảng", "Số tiền"], rows: money(coming) }}
          >
            <Bars
              format={short}
              items={coming}
              onPick={(key) => open("du-kien-thu", key)}
            />
          </ChartCard>
          <ChartCard
            title="Cơ hội đang mở"
            unit={"Dự báo " + cash(allForecast)}
            table={{
              head: ["Giai đoạn", "Số cơ hội", "Giá trị", "Dự báo"],
              rows: funnel.map((f) => [
                f.label,
                String(f.entries.length),
                cash(f.value),
                cash(f.forecast),
              ]),
            }}
          >
            <Bars
              items={funnel}
              format={short}
              onPick={(key) => open("co-hoi", key)}
            />
          </ChartCard>
        </div>
      </section>
      <section className="vz-section" aria-label="Đơn hàng, kho và việc cần xử lý">
        <h2>Đơn hàng, kho và việc cần xử lý</h2>
        <div className="vz-grid">
          <ChartCard
            title="Tình trạng đơn hàng"
            unit={placedCount + " đơn đặt trong kỳ"}
            table={{
              head: ["Việc", "Kết quả"],
              rows: statuses.map((s) => [
                s.label,
                s.parts.map((p) => p.join(" ")).join(" · "),
              ]),
            }}
          >
            <Shares
              rows={statuses}
              onPick={(row, part) =>
                open("trang-thai", statusRows[row][0] + "-" + part)
              }
            />
          </ChartCard>
          <ChartCard
            title={"Cảnh báo tồn kho · " + stock.length}
            unit="Khả dụng / mức tối thiểu"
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
          {children}
        </div>
      </section>
    </div>
  );
}
