import { useState } from "react";
import { useSales } from "../useSales";
import { ChartCard, Columns, Lines, Bars, Shares } from "./Charts";
import { sliceValue, statusRows } from "../../../lib/crm/dashboard";
import type { Figures } from "../../../lib/crm/workspace";
import type { Blocks } from "../workspace/Boards";
import {
  cash,
  datedGoal,
  goalsFor,
  pipeline,
  short,
  sum,
  total,
  vi,
} from "../../../lib/crm/sales-calc";
import { Aging, Revenue, Switch } from "./Overview";
import { percent } from "../../../lib/crm/workspace-overview";
import { reps } from "../../../lib/crm/presentation";

export function useBusinessBlocks(
  f: Figures,
  open: (panel: string, key?: string, row?: string) => void,
): Blocks {
  const m = useSales(),
    { panels, config, mine, brand, from, to, goal } = f,
    placedCount = panels["don-hang"].slices[0].entries.length;
  const [tenSteps, spread] = useState(false),
    [byCount, count] = useState(false),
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

  const trend = items("luy-ke").map((t) => ({ ...t, label: vi(t.key) }));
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
  const potential = sum(funnel, (d) => d.value);
  const predicted =
    Math.abs(allForecast) >= 1e9
      ? (allForecast / 1e9).toLocaleString("vi-VN", {
          maximumFractionDigits: 3,
        }) + " tỷ"
      : short(allForecast);

  const staff = items("nhan-vien")
    .filter((x) => !mine || x.key === reps[0])
    .map((x) => {
      const target = datedGoal(goalsFor(config, x.key), from, to);
      return {
        ...x,
        target: brand || !target ? undefined : target,
        display:
          !brand && target
            ? short(x.value) + " · " + percent(x.value, target)
            : short(x.value),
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
    thang: <Revenue f={f} open={open} />,
    "nhan-vien": (
      <ChartCard
        featured="ws-staff"
        title="Doanh số nhân viên"
        tools={
          <small>
            {vi(from).slice(0, 5)} – {vi(to).slice(0, 5)}
          </small>
        }
        unit={
          brand
            ? "Doanh số " + brand
            : staff.some((s) => s.target)
              ? "Vạch đứng thể hiện mục tiêu từng người"
              : "Chưa đặt mục tiêu"
        }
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
    "tuoi-no": <Aging f={f} items={items("tuoi-no")} open={open} />,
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
        featured="ws-pipeline"
        title="Cơ hội đang mở"
        unit={
          <>
            <span>
              {sum(funnel, (d) => d.entries.length)} cơ hội · {short(potential)}{" "}
              · Dự báo {predicted}
            </span>
            <select
              aria-label="Chi tiết giai đoạn"
              value={tenSteps ? "10" : "4"}
              onChange={(e) => spread(e.target.value === "10")}
            >
              <option value="4">4 nhóm</option>
              <option value="10">10 bước</option>
            </select>
          </>
        }
        tools={
          <Switch
            label="Chỉ số cơ hội"
            choices={["Giá trị", "Số lượng"]}
            second={byCount}
            choose={count}
          />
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
          items={
            byCount
              ? funnel.map((d) => ({
                  ...d,
                  value: d.entries.length,
                  note: short(d.value),
                }))
              : funnel
          }
          format={byCount ? (v) => v + " cơ hội" : short}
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
