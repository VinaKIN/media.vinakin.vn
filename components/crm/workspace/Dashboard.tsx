import { useMemo, useState } from "react";
import {
  ChartColumn,
  CheckCircle2,
  CircleDollarSign,
  Clock3,
  Settings2,
} from "lucide-react";
import { useSales } from "../useSales";
import { useLayout } from "../useLayout";
import { Grid, type Column } from "../SalesUI";
import { SalesMetrics } from "../SalesMetrics";
import { Mark } from "../Mark";
import { Filters, Links } from "../Reports";
import { useBusinessBlocks } from "../charts/DashboardCharts";
import { Popup, useOpenPanel } from "../charts/Popup";
import {
  BoardGrid,
  customerBlocks,
  customerCards,
  useWorkBlocks,
  workCards,
  type Blocks,
  type Open,
} from "./Boards";
import { Customize } from "./Customize";
import { Watching } from "./Watching";
import { linkTo } from "../../../lib/crm/quick-find";
import { salesBrands } from "../../../lib/crm/sales-model";
import { boardIds, boards, type BoardId } from "../../../lib/crm/layout";
import { sliceValue } from "../../../lib/crm/dashboard";
import {
  figures,
  readPin,
  type Conditions,
  type Figures,
  type Watched,
} from "../../../lib/crm/workspace";
import {
  cash,
  confirmed,
  goalsFor,
  monthKey,
  monthlyStats,
  num,
  plus,
  ratio,
  short,
  vi,
} from "../../../lib/crm/sales-calc";
import { reps } from "../../../lib/crm/presentation";

const icons = [ChartColumn, Clock3, CheckCircle2, CircleDollarSign];
const salesCards = ["doanh-so", "don-hang", "da-thu", "con-phai-thu"];

function useFigures(p: Conditions) {
  const { db, role, today, stock } = useSales(),
    { period = "", start = "", end = "", scope = "", brand = "" } = p;
  return useMemo(
    () => figures(db, role, today, { period, start, end, scope, brand }, stock),
    [db, role, today, period, start, end, scope, brand, stock],
  );
}

export function Dashboard() {
  const m = useSales(),
    p = m.params,
    { layout, change } = useLayout(),
    openPanel = useOpenPanel(),
    f = useFigures(p),
    [custom, customize] = useState(false);
  // A watched figure opens with its own conditions; the board behind stays.
  const popup = useFigures(
    p.with ? Object.fromEntries(new URLSearchParams(p.with)) : p,
  );
  const board: BoardId = boardIds.includes(p.board as BoardId)
    ? (p.board as BoardId)
    : layout.board;
  const { brand, from, to, orders, data } = f;
  const [picked] = (p.pick ?? "").split("~"),
    source = Object.hasOwn(f.panels, picked) ? f.panels[picked] : undefined,
    slice = source?.slices.find(
      (s) => s.key === (p.pick ?? "").slice(picked.length + 1),
    );
  const listed = new Map(slice?.entries.map((e) => [e.id, e.amount]));
  const filter = (panel: string, sliceKey: string) => {
    const done = {
      panel: "",
      key: "",
      pt: "",
      row: "",
      page: "",
      with: "",
      ...(p.with ? Object.fromEntries(new URLSearchParams(p.with)) : {}),
    };
    if (panel === "hang") m.set({ ...done, pick: "", brand: sliceKey }, true);
    else if (panel === "thang" || panel === "luy-ke") {
      const month = monthKey(Number(sliceKey) - 1);
      m.set(
        {
          ...done,
          pick: "",
          period: "Tùy chọn",
          start: panel === "thang" ? month + "-01" : popup.from,
          end:
            panel === "luy-ke"
              ? sliceKey
              : month === m.today.slice(0, 7)
                ? m.today
                : plus(monthKey(Number(sliceKey)) + "-01", -1),
        },
        true,
      );
    } else m.set({ ...done, pick: panel + "~" + sliceKey }, true);
  };
  const open: Open = (panel, key, row) => openPanel(panel, key, "", row);
  const openWatched = (x: Watched) => {
    if (x.pin.type === "record") {
      location.assign(m.href(...linkTo(m.db[x.pin.id])));
      return;
    }
    const pin = readPin(x.pin.id);
    openPanel(pin.panel, pin.key, pin.search || "period=");
  };
  const watching = { "theo-doi": <Watching open={openWatched} /> };
  const elsewhere = orders.filter(confirmed).length - data.count;
  return (
    <>
      <div className="sx sx-line">
        <label className="sx-board-pick">
          Bảng
          <select
            value={board}
            onChange={(e) => {
              const next = e.target.value as BoardId;
              change(() => ({ board: next }));
              m.set({ board: next, pick: "", page: "", f0: "", q: "" });
            }}
          >
            {boardIds.map((id) => (
              <option key={id} value={id}>
                {boards[id].name}
              </option>
            ))}
          </select>
        </label>
        <button type="button" onClick={() => customize(true)}>
          <Settings2 size={16} />
          Tùy chỉnh
        </button>
      </div>
      <Filters brands={board === "kinh-doanh" ? salesBrands : undefined} />
      <Cards board={board} f={f} open={open} />
      {(brand || slice || p.period === "Tùy chọn") && (
        <div className="panel sx sx-line">
          <b>
            Đang lọc:{" "}
            {[
              brand && "Thương hiệu " + brand,
              slice
                ? source!.name + " · " + slice.label
                : p.period === "Tùy chọn" && vi(from) + " – " + vi(to),
            ]
              .filter(Boolean)
              .join(" · ")}
          </b>
          <button
            type="button"
            onClick={() =>
              m.set({
                pick: "",
                brand: "",
                period: "",
                start: "",
                end: "",
                page: "",
              })
            }
          >
            Bỏ lọc
          </button>
        </div>
      )}
      {slice && (
        <Grid
          rows={Object.values(m.db).filter((r) => listed.has(r.id))}
          title={source!.name + " · " + slice.label}
          hideMetrics
          cols={[
            ["Mã", (r) => r.id],
            ["Tên", (r) => r.name],
            ["Phụ trách", (r) => r.rep],
            ...(source!.unit === "money"
              ? [
                  [
                    "Phần tính vào",
                    (r) => listed.get(r.id) ?? 0,
                    (r) => cash(listed.get(r.id) ?? 0),
                  ] as Column,
                ]
              : []),
          ]}
          open={(r) => location.assign(m.href(...linkTo(r)))}
        />
      )}
      {board === "kinh-doanh" && !data.count && (
        <div className="panel sx sx-line">
          Không có đơn trong kỳ này. Có {elsewhere} đơn ở kỳ khác.
          <button type="button" onClick={() => m.set({ period: "Năm" })}>
            Mở rộng cả năm
          </button>
        </div>
      )}
      {board === "kinh-doanh" ? (
        <BusinessBoard f={f} open={open} extra={watching} />
      ) : board === "viec-can-lam" ? (
        <WorkBoard f={f} open={open} extra={watching} />
      ) : (
        <BoardGrid
          board={board}
          blocks={{ ...customerBlocks(f, open), ...watching }}
        />
      )}
      {custom && (
        <Customize key={board} board={board} close={() => customize(false)} />
      )}
      {p.panel && (
        <Popup
          panels={popup.panels}
          conditions={{
            period: popup.key,
            start: popup.key === "Tùy chọn" ? popup.from : "",
            end: popup.key === "Tùy chọn" ? popup.to : "",
            scope: m.leader ? popup.scope : "",
            brand: popup.brand,
          }}
          period={vi(popup.from) + " – " + vi(popup.to)}
          scope={popup.scope + (popup.brand ? " · " + popup.brand : "")}
          brand={popup.brand}
          onFilter={filter}
        />
      )}
    </>
  );
}

type BoardProps = {
  f: Figures;
  open: Open;
  extra: Blocks;
};
function BusinessBoard({ f, open, extra }: BoardProps) {
  const blocks = useBusinessBlocks(f, open);
  return (
    <BoardGrid
      board="kinh-doanh"
      blocks={{
        ...blocks,
        "xu-ly": (
          <section className="panel vz-card" aria-label="Cần xử lý">
            <h3>
              <Mark of="Chờ duyệt" />
              Đề nghị chờ duyệt · {f.approvals.length}
            </h3>
            <Links
              rows={f.approvals.slice(0, 3)}
              pick={(r) => open("cho-duyet", "all", r.id)}
            />
            {f.approvals.length > 0 && (
              <button type="button" onClick={() => open("cho-duyet")}>
                Duyệt trong popup
              </button>
            )}
            <h3>
              <Mark of="Việc cần xử lý" />
              Công việc cần xử lý · {f.tasks.length}
            </h3>
            <Links
              rows={f.tasks.slice(0, 3)}
              pick={(r) => open("viec-xu-ly", "all", r.id)}
            />
            {f.tasks.length > 3 && (
              <button type="button" onClick={() => open("viec-xu-ly")}>
                Xem {f.tasks.length} việc trong popup
              </button>
            )}
          </section>
        ),
        ...extra,
      }}
    />
  );
}
function WorkBoard({ f, open, extra }: BoardProps) {
  const blocks = useWorkBlocks(f, open);
  return <BoardGrid board="viec-can-lam" blocks={{ ...blocks, ...extra }} />;
}

// The four fixed cards of each board.
function Cards({
  board,
  f,
  open,
}: {
  board: BoardId;
  f: Figures;
  open: (panel: string) => void;
}) {
  const m = useSales(),
    { data, brand, goal } = f;
  const ids =
    board === "kinh-doanh"
      ? salesCards
      : board === "viec-can-lam"
        ? workCards
        : customerCards;
  // The last six months of each sales card, this month included.
  const months = useMemo(
    () =>
      board === "kinh-doanh" && !brand
        ? monthlyStats(
            f.orders,
            goalsFor(f.config, f.mine ? reps[0] : undefined),
            m.today,
          ).slice(
            Math.max(0, Number(m.today.slice(5, 7)) - 6),
            Number(m.today.slice(5, 7)),
          )
        : [],
    [board, brand, f, m.today],
  );
  const info: Record<string, string> = {
    "doanh-so": ratio(data.sales, goal) + " mục tiêu " + short(goal),
    "don-hang": short(data.ordered) + " gồm VAT",
    "da-thu": ratio(data.paid, data.sales) + " doanh số trong kỳ",
    "con-phai-thu": short(data.late) + " quá hạn",
    "don-thu": "Quá hạn hoặc trong 7 ngày tới",
    "khach-cua": "Đang theo dõi",
    "khach-gd": "Có đơn đến cuối kỳ",
    "khach-moi": "Thêm trong kỳ",
    "khach-mua":
      short(
        f.panels["khach-mua"].slices[0].entries.reduce(
          (n, e) => n + e.amount,
          0,
        ),
      ) + " đơn gồm VAT",
  };
  return (
    <SalesMetrics
      label="Xem chi tiết chỉ số"
      items={ids.map((id, i) => {
        const panel = f.panels[id],
          first = panel.slices[0],
          value = sliceValue(panel, first),
          money = panel.unit === "money",
          show = money ? short : num;
        const diff =
          first.prior === null || first.prior === undefined
            ? null
            : value - first.prior;
        const field = (["sales", "count", "paid", "debt"] as const)[i];
        return {
          title: panel.name,
          value: show(value),
          info:
            // One brand has no target of its own, so the card shows its part.
            brand && board === "kinh-doanh"
              ? "Phần của " + brand
              : (info[id] ?? "Đến hôm nay, gồm quá hạn"),
          change: panel.everything
            ? undefined
            : diff === null
              ? "Chưa có kỳ so sánh"
              : diff
                ? (diff > 0 ? "Tăng +" : "Giảm −") +
                  show(Math.abs(diff)) +
                  " so kỳ trước"
                : "Bằng kỳ trước",
          plain: board !== "kinh-doanh",
          trend: months.map((x) => x[field]),
          icon: icons[i],
          select: () => open(id),
        };
      })}
    />
  );
}
