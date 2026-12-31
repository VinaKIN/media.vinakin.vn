import { BoardLayout } from "../../../shared/ui/BoardLayout";
import type { CSSProperties, ReactNode } from "react";
import { useSales } from "../useSales";
import { isOpenTask } from "../../../lib/crm/sales-model";
import { useLayout } from "../useLayout";
import { Calendar } from "../activities/Calendar";
import { Grid } from "../SalesUI";
import { Mark } from "../Mark";
import { Bars, ChartCard, Columns, Matrix, noData } from "../charts/Charts";
import { arrange, pack, sections, type BoardId } from "../../../lib/crm/layout";
import { dueWork, kindPanels, workKinds } from "../../../lib/crm/board-panels";
import { sliceValue } from "../../../lib/crm/dashboard";
import type { Figures } from "../../../lib/crm/workspace";
import {
  cash,
  monthKey,
  num,
  ratio,
  short,
  vi,
} from "../../../lib/crm/sales-calc";

export type Blocks = Record<string, ReactNode>;
export type Open = (panel: string, key?: string, row?: string) => void;

// The chosen blocks in the saved order, packed so that no row has a hole.
export function BoardGrid({
  board,
  blocks,
}: {
  board: BoardId;
  blocks: Blocks;
}) {
  const {layout}=useLayout(), m=useSales();
  const placed=arrange(board,layout.blocks[board]);
  const groups=sections(placed);
  const original = groups.some(g=>g.blocks.length) ? (
    <div className="vz-board sx">
      {groups.map((g) => {
        const sizes = g.blocks.map((b) => b.size),
          three = pack(sizes, 3),
          two = pack(sizes, 2),
          featured =
            sizes.join() === "2,1" &&
            ["thang,tuoi-no", "co-hoi,nhan-vien"].includes(
              g.blocks.map((b) => b.id).join(),
            );
        return (
          <section
            key={g.title}
            className={featured ? "vz-section ws-pair" : "vz-section"}
            aria-label={g.title || "Các khối"}
          >
            {!featured && g.title && g.title !== "Đang theo dõi" && (
              <h2>{g.title}</h2>
            )}
            <div className="vz-grid">
              {g.blocks.map((b, i) => (
                <div
                  key={b.id}
                  className="vz-block"
                  style={{ "--w3": three[i], "--w2": two[i] } as CSSProperties}
                >
                  {blocks[b.id]}
                </div>
              ))}
            </div>
          </section>
        );
      })}
    </div>
  ) : null;
  return <BoardLayout board={"sales."+board} user={m.role+"."+(m.previewProfile||m.sellerRep||"local")}
    admin={m.role==="director"} title="CRM Kinh doanh" className="vz-board sx" original={original}
    legacy={layout.blocks[board] && placed.map(b=>({id:b.id,width:b.size*2,hidden:b.off}))}
    cards={arrange(board).filter(b=>blocks[b.id]!=null).map(b=>({
      id:b.id,title:b.name,width:b.size*2,content:<div className="vz-block">{blocks[b.id]}</div>
    }))} />;
}

const itemsOf = (f: Figures, id: string) =>
  f.panels[id].slices.map((s) => ({
    key: s.key,
    label: s.label,
    value: sliceValue(f.panels[id], s),
  }));

export function useWorkBlocks(f: Figures, open: Open): Blocks {
  const m = useSales();
  const mine = m.rows("activity").filter(f.own),
    todo = mine
      .filter(isOpenTask)
      .sort((a, b) =>
        (a.date + (a.time ?? "")).localeCompare(b.date + (b.time ?? "")),
      );
  const groups = [
    "di-tuyen",
    "viec-bao-gia",
    "sinh-nhat",
    "chua-cham",
    "co-hoi-mo",
    "cham-soc",
  ].map((id) => ({
    key: id,
    label: f.panels[id].name,
    value: sliceValue(f.panels[id], f.panels[id].slices[0]),
  }));
  const week = f.panels["bay-ngay"].slices.filter((s) => !s.key.includes("~")),
    planned = (key: string) =>
      f.panels["bay-ngay"].slices.find((s) => s.key === key)!.entries.length;
  const onTime = itemsOf(f, "dung-han").map((x) => {
    const due = dueWork(mine, f.input, x.key).length;
    return {
      ...x,
      target: due,
      display: x.value + "/" + due + " · " + ratio(x.value, due),
    };
  });
  return {
    "viec-dem": (
      <ChartCard
        title="Việc theo nhóm"
        unit="Số hồ sơ cần để ý hôm nay"
        table={{
          head: ["Nhóm", "Số lượng"],
          rows: groups.map((g) => [g.label, String(g.value)]),
        }}
      >
        <Bars items={groups} format={num} onPick={(key) => open(key)} />
      </ChartCard>
    ),
    "lich-ngay": (
      <section className="panel vz-card" aria-label="Lịch trong ngày">
        <h3>
          <Mark of="Lịch trong ngày" />
          Lịch trong ngày
        </h3>
        <Calendar
          mode="day"
          rows={mine}
          away
          pick={(id) => open("viec-mo", "all", id)}
        />
      </section>
    ),
    "bay-ngay": (
      <ChartCard
        title="Việc 7 ngày tới"
        unit="Số việc chưa xong theo ngày hẹn"
        table={{
          head: ["Loại việc", ...week.map((d) => d.label)],
          rows: workKinds.map((k) => [
            k,
            ...week.map((d) => String(planned(d.key + "~" + k))),
          ]),
        }}
      >
        <Matrix
          columns={week.map((d) => ({ key: d.key, label: d.label }))}
          rows={workKinds.map((k) => ({
            label: k,
            cells: week.map((d) => ({
              key: d.key + "~" + k,
              value: planned(d.key + "~" + k),
            })),
          }))}
          onPick={(key) => open("bay-ngay", key)}
        />
      </ChartCard>
    ),
    "dung-han": (
      <ChartCard
        title="Tỷ lệ hoàn thành đúng hạn"
        unit="Vạch đứng là số việc có hạn trong kỳ"
        table={{
          head: ["Nhân viên", "Đúng hạn", "Có hạn trong kỳ", "Tỷ lệ"],
          rows: onTime.map((x) => [
            x.label,
            String(x.value),
            String(x.target),
            ratio(x.value, x.target),
          ]),
        }}
      >
        <Bars
          items={onTime}
          format={num}
          onPick={(key) => open("dung-han", key)}
        />
      </ChartCard>
    ),
    "viec-ds": (
      <Grid
        title="Danh sách việc"
        hideMetrics
        rows={todo}
        cols={[
          ["Hạn", (r) => r.date, (r) => vi(r.date)],
          ["Giờ", (r) => (r.allDay ? "Cả ngày" : (r.time ?? ""))],
          ["Việc", (r) => r.name],
          ["Loại", (r) => r.group ?? ""],
          [
            "Khách hàng",
            (r) => m.db[r.customer ?? r.target ?? ""]?.name ?? "—",
          ],
          ["Phụ trách", (r) => r.rep],
          [
            "Tình trạng",
            (r) => (r.date < m.today ? "Quá hạn" : r.status || "Cần làm"),
          ],
        ]}
        filters={[["Loại việc", (r) => r.group ?? ""]]}
        open={(r) => open("viec-mo", "all", r.id)}
      />
    ),
  };
}
export const workCards = [
  kindPanels["Nhiệm vụ"],
  kindPanels["Lịch hẹn"],
  kindPanels["Cuộc gọi"],
  "don-thu",
];
export const customerCards = [
  "khach-cua",
  "khach-gd",
  "khach-moi",
  "khach-mua",
];

export function customerBlocks(f: Figures, open: Open): Blocks {
  const count = (id: string, title: string, unit: string, head: string) => {
    const items = itemsOf(f, id);
    return (
      <ChartCard
        title={title}
        unit={unit}
        table={{
          head: [head, "Số khách"],
          rows: items.map((x) => [x.label, String(x.value)]),
        }}
      >
        <Bars items={items} format={num} onPick={(key) => open(id, key)} />
      </ChartCard>
    );
  };
  const months = itemsOf(f, "khach-thang").map((x, i) => ({
      ...x,
      missing: monthKey(i) > f.input.today.slice(0, 7),
    })),
    top = itemsOf(f, "khach-top");
  return {
    "khach-thang": (
      <ChartCard
        title="Khách mua theo tháng"
        unit="Số khách có đơn đã xác nhận, năm 2026"
        table={{
          head: ["Tháng", "Số khách"],
          rows: months.map((x) => [
            x.label,
            x.missing ? noData : String(x.value),
          ]),
        }}
      >
        <Columns
          items={months}
          format={num}
          full={(n) => num(n) + " khách"}
          onPick={(key) => open("khach-thang", key)}
        />
      </ChartCard>
    ),
    "khach-top": (
      <ChartCard
        title="10 khách mua nhiều nhất"
        unit="Doanh số gồm VAT trong kỳ"
        table={{
          head: ["Khách hàng", "Doanh số"],
          rows: top.map((x) => [x.label, cash(x.value)]),
        }}
      >
        <Bars
          items={top}
          format={short}
          empty="Chưa có khách ghi doanh số trong kỳ này."
          onPick={(key) => open("khach-top", key)}
        />
      </ChartCard>
    ),
    "khach-nhom": count(
      "khach-nhom",
      "Theo nhóm khách",
      "Mọi khách đang theo dõi",
      "Nhóm",
    ),
    "khach-nguon": count(
      "khach-nguon",
      "Theo nguồn khách",
      "Mọi khách đang theo dõi",
      "Nguồn",
    ),
    "khach-tinh": count(
      "khach-tinh",
      "Theo tỉnh, thành",
      "Mọi khách đang theo dõi",
      "Tỉnh, thành",
    ),
    "khach-lau": count(
      "khach-lau",
      "Số ngày từ lần mua cuối",
      "Mọi khách đang theo dõi, tính đến hôm nay",
      "Khoảng",
    ),
  };
}
