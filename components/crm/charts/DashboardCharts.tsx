import { useState } from "react";
import { useSales } from "../useSales";
import { ChartCard, Columns, Lines, Bars, noData, Shares } from "./Charts";
import { sliceValue, statusRows } from "../../../lib/crm/dashboard";
import type { Figures } from "../../../lib/crm/workspace";
import type { Blocks } from "../workspace/Boards";
import {
  cash,
  datedGoal,
  goalsFor,
  monthlyStats,
  pipeline,
  ratio,
  short,
  sum,
  total,
  vi,
} from "../../../lib/crm/sales-calc";
import { reps } from "../../../lib/crm/presentation";

export function useBusinessBlocks(
  f: Figures,
  open: (panel: string, key?: string, row?: string) => void,
): Blocks {
  const m = useSales(),
    { panels, orders, config, mine, brand, from, to, goal } = f,
    placedCount = f.data.count;
  const [tenSteps, spread] = useState(false),
    [byCode, code] = useState(false);
  // Every figure below is the total of the entries its popup lists.
  const items = (id: string) =>
    panels[id].slices.map((s) => ({
      key: s.key,
      label: s.label,
      value: sliceValue(panels[id], s),
      prior: s.prior ?? null,
      entries: s.entries,
    }));

  const goals = monthlyStats(
    orders,
    goalsFor(config, mine ? reps[0] : undefined),
    m.today,
  );
  const monthly = items("thang").map((x, i) => ({
    ...x,
    now: goals[i].month === m.today.slice(0, 7),
    missing: goals[i].month > m.today.slice(0, 7),
    // Targets are set for the company and staff, not for each brand.
    target: brand ? undefined : goals[i].goal,
    note:
      !brand && goals[i].goal && goals[i].month <= m.today.slice(0, 7)
        ? ratio(x.value, goals[i].goal) + " mục tiêu"
        : "",
  }));
  const trend = items("luy-ke").map((t) => ({ ...t, label: vi(t.key) }));
  const aging = items("tuoi-no").map((x, i) => ({
    ...x,
    tone: i ? ("late" as const) : undefined,
  }));
  const owed = sum(aging, (x) => x.value);

  // With a brand picked, a deal forecasts only that brand's part of it.
  const forecast = (entries: { id: string; amount: number }[]) =>
    sum(entries, (e) => {
      const deal = m.db[e.id];
      return (
        (pipeline([deal], config).forecast * e.amount) / (total(deal) || 1)
      );
    });
  const funnel = items(tenSteps ? "buoc" : "co-hoi").map((x) => ({
    ...x,
    note: x.entries.length + " cơ hội",
    forecast: Math.round(forecast(x.entries)),
  }));
  const allForecast = sum(funnel, (f) => f.forecast);

  const staff = items("nhan-vien")
    .filter((x) => !mine || x.key === reps[0])
    .map((x) => {
      const target = datedGoal(goalsFor(config, x.key), from, to);
      return {
        ...x,
        target: brand ? undefined : target,
        note: brand
          ? ""
          : target
            ? ratio(x.value, target) + " mục tiêu"
            : "Chưa đặt mục tiêu",
      };
    });
  const categories = items(byCode ? "ma" : "loai").map((x) => ({
    ...x,
    note: byCode ? m.db[x.key]?.name : undefined,
  }));
  const brandSales = items("hang");
  const coming = items("du-kien-thu").map((c, i) => ({
    ...c,
    tone: i ? undefined : ("late" as const),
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
    .filter((r) => r.nature === "Hàng hóa" && (!brand || r.brand === brand))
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
    }));

  const money = (items: { label: string; value: number }[]) =>
    items.map((x) => [x.label, cash(x.value)]);
  return {
    thang: (
      <ChartCard
        title="Tiến độ chỉ tiêu 12 tháng"
        unit="Gồm VAT"
        table={{
          head: ["Tháng", "Thực tế", "Mục tiêu"],
          rows: monthly.map((x) => [
            x.label,
            x.missing ? noData : cash(x.value),
            x.target === undefined ? "—" : cash(x.target),
          ]),
        }}
      >
        <Columns
          items={monthly}
          format={short}
          full={cash}
          onPick={(key) => open("thang", key)}
        />
      </ChartCard>
    ),
    "nhan-vien": (
      <ChartCard
        title="Xếp hạng nhân viên kinh doanh"
        unit={brand ? "Doanh số " + brand : "Vạch đứng là mục tiêu"}
        table={{
          head: ["Nhân viên", "Doanh số", "Mục tiêu"],
          rows: staff.map((s) => [
            s.label,
            cash(s.value),
            s.target === undefined ? "—" : cash(s.target),
          ]),
        }}
      >
        <Bars
          items={staff}
          format={short}
          onPick={(key) => open("nhan-vien", key)}
        />
      </ChartCard>
    ),
    "luy-ke": (
      <ChartCard
        title="So doanh số với kỳ trước"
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
          goal={brand ? undefined : goal}
          onPick={(key) => open("luy-ke", key)}
        />
      </ChartCard>
    ),
    loai: (
      <ChartCard
        title={byCode ? "Mã bán chạy" : "Doanh số theo dòng sản phẩm"}
        unit="Gồm VAT"
        tools={
          <>
            <button
              type="button"
              aria-pressed={!byCode}
              onClick={() => code(false)}
            >
              Dòng sản phẩm
            </button>
            <button
              type="button"
              aria-pressed={byCode}
              onClick={() => code(true)}
            >
              Mã bán chạy
            </button>
          </>
        }
        table={{
          head: [byCode ? "Mã hàng" : "Dòng sản phẩm", "Doanh số"],
          rows: money(categories),
        }}
      >
        <Bars
          items={categories}
          format={short}
          onPick={(key) => open(byCode ? "ma" : "loai", key)}
        />
      </ChartCard>
    ),
    hang: (
      <ChartCard
        title="Doanh số theo thương hiệu"
        unit="Gồm VAT"
        table={{
          head: ["Thương hiệu", "Doanh số"],
          rows: money(brandSales),
        }}
      >
        <Bars
          items={brandSales}
          format={short}
          onPick={(key) => open("hang", key)}
        />
      </ChartCard>
    ),
    "tuoi-no": (
      <ChartCard
        title="Công nợ theo số ngày quá hạn"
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
    ),
    "du-kien-thu": (
      <ChartCard
        title="Kế hoạch thu tiền 4 tuần"
        unit="Toàn bộ nợ · cột sọc là nợ đã quá hạn"
        table={{ head: ["Khoảng", "Số tiền"], rows: money(coming) }}
      >
        <Columns
          labelled
          format={short}
          full={cash}
          items={coming}
          onPick={(key) => open("du-kien-thu", key)}
        />
      </ChartCard>
    ),
    "co-hoi": (
      <ChartCard
        title="Cơ hội đang theo đuổi"
        unit={"Dự báo " + cash(allForecast)}
        tools={
          <>
            <button
              type="button"
              aria-pressed={!tenSteps}
              onClick={() => spread(false)}
            >
              4 nhóm
            </button>
            <button
              type="button"
              aria-pressed={tenSteps}
              onClick={() => spread(true)}
            >
              10 bước
            </button>
          </>
        }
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
          onPick={(key) => open(tenSteps ? "buoc" : "co-hoi", key)}
        />
      </ChartCard>
    ),
    "trang-thai": (
      <ChartCard
        title="Tiến độ đơn hàng"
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
    ),
    "sap-het": (
      <ChartCard
        title={"Hàng sắp hết · " + stock.length}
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
          onPick={(key) => open("sap-het", "all", key)}
        />
      </ChartCard>
    ),
  };
}
