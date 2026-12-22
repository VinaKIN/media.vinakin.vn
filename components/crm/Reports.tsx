import { salesBrands } from "../../lib/crm/sales-model";
import { sliceValue } from "../../lib/crm/dashboard";
import { useState } from "react";
import { useSales } from "./useSales";
import { DashboardCharts } from "./charts/DashboardCharts";
import { Popup, useOpenPanel } from "./charts/Popup";
import { panels } from "../../lib/crm/dashboard";
import { SalesMetrics } from "./SalesMetrics";
import {
  ChartColumn,
  Clock3,
  CheckCircle2,
  CircleDollarSign,
} from "lucide-react";
import { type Row, type Kind, steps } from "../../lib/crm/sales-model";
import {
  ages,
  employeeShare,
  quantity,
  days,
  sum,
  stats,
  signals,
  period,
  ratio,
  datedGoal,
  paid,
  debt,
  short,
  cash,
  vi,
  num,
  total,
  confirmed,
  totals,
  pipeline,
  saleValue,
  saleLines,
  monthKey,
  plus,
} from "../../lib/crm/sales-calc";
import { reps } from "../../lib/crm/presentation";
import { menu, type ModuleSlug } from "../../config/business-menu.config";
import {
  Grid,
  Dialog,
  Field,
  read,
  Tabs,
  Metrics,
  type Column,
  type KPI,
} from "./SalesUI";
import { Progress } from "./SalesDemo";
import { UserRoundPlus, ArrowUpRight } from "lucide-react";

const route: Partial<Record<Kind, ModuleSlug>> = {
  customer: "crm-customers",
  product: "crm-products",
  contact: "crm-contacts",
  deal: "crm-deals",
  quote: "crm-quotes",
  order: "crm-orders",
  activity: "crm-activities",
};
function useBoard() {
  const m = useSales(),
    p = m.params,
    { key, from, to } = period(m.today, p),
    mine = m.role === "sale" || p.scope === "Của tôi",
    own = (r: Row) => !mine || r.rep === reps[0],
    weight = mine ? employeeShare(0) : 1;
  const orders = m.rows("order").filter(own),
    data = stats(orders, from, to, m.today),
    config = m.db.settings;
  const deals = m.rows("deal").filter(own),
    f = pipeline(deals, config),
    goal = datedGoal(config, from, to, weight);
  return {
    key,
    from,
    to,
    own,
    weight,
    orders,
    data,
    config,
    deals,
    f,
    goal,
    scope: mine
      ? "Của tôi"
      : m.role === "manager"
        ? "Cả nhóm"
        : p.scope || "Toàn công ty",
  };
}
export function Header() {
  const m = useSales(),
    slug = m.slug,
    { data, f, goal } = useBoard();
  const page = menu.find((x) => x.slug === slug)!;
  const kind = Object.entries(route).find(([, value]) => value === slug)?.[0];
  const count = Object.values(m.db).filter((x) => x.kind === kind).length;
  const messages: Record<ModuleSlug, string> = {
    "crm-workspace":
      short(data.sales) +
      " doanh số gồm VAT · Đạt " +
      ratio(data.sales, goal) +
      " mục tiêu · " +
      short(data.late) +
      " quá hạn.",
    "crm-deals":
      f.active.length +
      " cơ hội mở · Giá trị " +
      short(f.potential) +
      " · Dự báo " +
      cash(f.forecast) +
      ".",
    "crm-customers":
      count + " hồ sơ · Theo dõi liên hệ, giao dịch và công nợ của từng khách.",
    "crm-contacts": count + " liên hệ · Tạo cuộc gọi và lịch hẹn từ danh bạ.",
    "crm-activities": count + " hoạt động · Quản lý lịch hẹn và việc cần làm.",
    "crm-products":
      count + " mã hàng · Kiểm tra giá bán và tồn khả dụng tại 3 kho.",
    "crm-product-categories":
      m.rows("category").length +
      " loại hàng · Tổng hợp số lượng và doanh số theo cây.",
    "crm-pricing-policy":
      m.rows("policy").length +
      " chính sách · Thử giá và kiểm tra ngưỡng duyệt trước khi báo giá.",
    "crm-orders":
      data.count +
      " đơn xác nhận trong kỳ · " +
      short(data.ordered) +
      " gồm VAT · Còn thu " +
      short(data.debt) +
      ".",
    "crm-quotes":
      m.rows("quote").filter((q) => q.status === "Chờ duyệt").length +
      " báo giá chờ duyệt · Theo dõi phản hồi theo phiên bản.",
    "crm-reports": "7 nhóm báo cáo · Chọn chỉ số để xem giao dịch chi tiết.",
    "crm-ai-center": "Gợi ý theo quy tắc, không gọi AI",
    "crm-all": "34 thẻ · 13 phân hệ, 9 thao tác và 12 chức năng chi tiết.",
  };
  const title =
    slug === "crm-workspace"
      ? "Điều hành kinh doanh"
      : slug === "crm-products"
        ? "Hàng hóa và tồn kho"
        : slug === "crm-all"
          ? "Danh mục chức năng"
          : page.label;
  const actions: Partial<Record<ModuleSlug, string>> = {
    "crm-customers": "Thêm khách hàng",
    "crm-contacts": "Thêm liên hệ",
    "crm-deals": "Tạo cơ hội",
    "crm-quotes": "Lập báo giá",
    "crm-orders": "Tạo đơn hàng",
    "crm-activities": "Tạo hoạt động",
    "crm-products": "Thêm hàng hóa",
    "crm-pricing-policy": "Thêm chính sách",
    "crm-product-categories": "Thêm loại",
  };
  return (
    <section className="hero">
      <div>
        <Progress />
        <h2>{title}</h2>
        <p>{messages[slug]}</p>
      </div>
      {slug === "crm-workspace" ? (
        <a
          className="customer-button primary"
          href={m.href("crm-customers", { view: "new" })}
        >
          <UserRoundPlus size={16} />
          Thêm khách hàng
        </a>
      ) : actions[slug] &&
        (m.leader ||
          ![
            "crm-products",
            "crm-product-categories",
            "crm-pricing-policy",
          ].includes(slug)) ? (
        <button
          className="customer-button primary"
          onClick={() =>
            m.set({ view: "new", from: "", copy: "", op: "", edit: "" })
          }
        >
          {actions[slug]}
        </button>
      ) : null}
      <div className="mascot" aria-hidden="true" />
    </section>
  );
}
function Filters({ brands }: { brands?: string[] }) {
  const m = useSales(),
    { from, to, key, scope } = useBoard();
  return (
    <div className="sx sx-line sx-filters">
      <b>
        {scope} · {vi(from)} – {vi(to)}
      </b>
      <select
        aria-label="Kỳ xem"
        value={key}
        onChange={(e) =>
          m.set({ period: e.target.value, page: "", metric: "" })
        }
      >
        {["Hôm nay", "Tuần", "Tháng", "Quý", "Năm", "Tùy chọn"].map((k) => (
          <option key={k}>{k}</option>
        ))}
      </select>
      {key === "Tùy chọn" && (
        <>
          <input
            type="date"
            aria-label="Từ ngày"
            value={from}
            onChange={(e) => m.set({ start: e.target.value })}
          />
          <input
            type="date"
            aria-label="Đến ngày"
            value={to}
            onChange={(e) => m.set({ end: e.target.value })}
          />
        </>
      )}
      {m.leader && (
        <select
          value={scope}
          aria-label="Phạm vi"
          onChange={(e) => m.set({ scope: e.target.value, metric: "" })}
        >
          <option>Của tôi</option>
          <option>Cả nhóm</option>
          {m.role === "director" && <option>Toàn công ty</option>}
        </select>
      )}
      {brands && (
        <select
          aria-label="Thương hiệu"
          value={m.params.brand ?? ""}
          onChange={(e) => m.set({ brand: e.target.value, pick: "", page: "" })}
        >
          <option value="">Mọi thương hiệu</option>
          {brands.map((b) => (
            <option key={b}>{b}</option>
          ))}
        </select>
      )}
      {from > to && <p className="red">Ngày kết thúc phải từ ngày bắt đầu.</p>}
    </div>
  );
}
function useIndicators() {
  const m = useSales(),
    { data, from, to, goal } = useBoard();
  const items: KPI[] = [
    [
      "Doanh số",
      short(data.sales),
      (o) => data.booked.includes(o),
      ratio(data.sales, goal) + " mục tiêu " + short(goal),
    ],
    [
      "Đơn hàng",
      data.count,
      (o) => data.placed.includes(o),
      short(data.ordered) + " gồm VAT",
    ],
    ["Đã thu", short(data.paid), (o) => paid(o, from, to) > 0, "Theo ngày thu"],
    [
      "Còn phải thu",
      short(data.debt),
      (o) => data.placed.includes(o) && debt(o) > 0,
      short(data.late) + " quá hạn",
    ],
  ];
  return { items, metric: items[Number(m.params.metric)] };
}
function Links({ rows }: { rows: Row[] }) {
  const m = useSales();
  return (
    <div className="sx-stack">
      {rows.map((r) => (
        <a
          className="sx-jump"
          key={r.id}
          href={m.href(route[r.kind] ?? "crm-all", { view: r.id })}
        >
          <span>
            {r.id} · {r.name}
            <small>
              {r.status} · {r.rep}
            </small>
          </span>
          <ArrowUpRight size={16} />
        </a>
      ))}
      {!rows.length && <small>Không có hồ sơ phù hợp.</small>}
    </div>
  );
}
export function Dashboard() {
  const m = useSales(),
    p = m.params,
    { key, orders, from, to, data, deals, config, weight, own } = useBoard(),
    { items } = useIndicators();
  const brand = salesBrands.includes(p.brand) ? p.brand : "";
  const open = useOpenPanel();
  const tasks = m
    .rows("activity")
    .filter((a) => own(a) && a.status !== "Hoàn thành" && a.date <= m.today)
    .sort((a, b) => a.date.localeCompare(b.date));
  const approvals = [...m.rows("quote"), ...orders].filter(
    (r) =>
      own(r) &&
      r.creator !== m.role &&
      ((r.status === "Chờ duyệt" &&
        r.approval?.[r.approved?.length ?? 0] === m.role) ||
        (r.recognition === "Đề nghị ghi" &&
          m.leader &&
          r.requested !== m.role)),
  );
  const board = panels({
    db: m.db,
    orders,
    deals,
    reps: [...reps],
    approvals,
    tasks,
    from,
    to,
    today: m.today,
    period: key,
    brand,
  });
  const cards = ["doanh-so", "don-hang", "da-thu", "con-phai-thu"];
  const scope = m.leader ? p.scope || "Toàn công ty" : "Của tôi";
  const [picked, pickedKey] = (p.pick ?? "").split("~");
  const slice = board[picked]?.slices.find((s) => s.key === pickedKey);
  const listed = new Set(slice?.entries.map((e) => e.id));
  const filter = (panel: string, sliceKey: string) => {
    const done = { panel: "", key: "", pt: "", row: "", page: "" };
    if (panel === "hang") m.set({ ...done, pick: "", brand: sliceKey }, true);
    else if (panel === "thang" || panel === "luy-ke") {
      const month = monthKey(Number(sliceKey) - 1);
      m.set(
        {
          ...done,
          pick: "",
          period: "Tùy chọn",
          start: panel === "thang" ? month + "-01" : from,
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
  const count = orders.filter(confirmed).length - data.count;
  return (
    <>
      <Filters brands={salesBrands} />
      <SalesMetrics
        label="Xem chi tiết chỉ số"
        items={items.map(([, value, , info], i) => ({
          title: board[cards[i]].name,
          // One brand has no target of its own, so the card shows its figure only.
          ...(brand
            ? {
                value:
                  i === 1
                    ? board[cards[i]].slices[0].entries.length
                    : short(
                        sliceValue(board[cards[i]], board[cards[i]].slices[0]),
                      ),
                info: "Phần của " + brand,
              }
            : { value, info }),
          icon: [ChartColumn, Clock3, CheckCircle2, CircleDollarSign][i],
          select: () => open(cards[i]),
        }))}
      />
      {(brand || slice || p.period === "Tùy chọn") && (
        <div className="panel sx sx-line">
          <b>
            Đang lọc:{" "}
            {[
              brand && "Thương hiệu " + brand,
              slice
                ? board[picked].name + " · " + slice.label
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
          rows={orders
            .concat(deals, m.rows("quote"))
            .filter((r) => listed.has(r.id))}
          title={board[picked].name + " · " + slice.label}
          hideMetrics
          cols={[
            ["Mã", (r) => r.id],
            ["Khách hàng", (r) => r.name],
            ["Phụ trách", (r) => r.rep],
            [
              "Phần tính vào",
              (r) => slice.entries.find((e) => e.id === r.id)?.amount ?? 0,
              (r) =>
                cash(slice.entries.find((e) => e.id === r.id)?.amount ?? 0),
            ],
          ]}
          open={(r) =>
            location.assign(m.href(route[r.kind] ?? "crm-all", { view: r.id }))
          }
        />
      )}
      {!data.count && (
        <div className="panel sx sx-line">
          Không có đơn trong kỳ này. Có {count} đơn ở kỳ khác.
          <button onClick={() => m.set({ period: "Năm" })}>
            Mở rộng cả năm
          </button>
        </div>
      )}
      <DashboardCharts
        panels={board}
        orders={orders}
        config={config}
        weight={weight}
        from={from}
        to={to}
        placedCount={data.count}
        open={open}
        brand={brand}
      >
        <section className="panel vz-card" aria-label="Cần xử lý">
          <h3>Đề nghị chờ duyệt · {approvals.length}</h3>
          <Links rows={approvals.slice(0, 3)} />
          {approvals.length > 0 && (
            <button type="button" onClick={() => open("cho-duyet")}>
              Duyệt trong popup
            </button>
          )}
          <h3>Công việc cần xử lý · {tasks.length}</h3>
          <Links rows={tasks.slice(0, 3)} />
        </section>
      </DashboardCharts>
      {p.panel && (
        <Popup
          panels={board}
          period={vi(from) + " – " + vi(to)}
          scope={brand ? scope + " · " + brand : scope}
          brand={brand}
          onFilter={filter}
        />
      )}
    </>
  );
}
const groups = [
  "Doanh số",
  "Cơ hội",
  "Báo giá",
  "Công nợ",
  "Hàng hóa",
  "Khách hàng",
  "Nhân viên",
];
export function Reports() {
  const m = useSales(),
    p = m.params,
    tab = p.tab || groups[0],
    { from, to, orders, data, config, own, deals } = useBoard(),
    { items, metric } = useIndicators();
  const [detail, choose] = useState<string>();
  const within = (r: Row) => r.date >= from && r.date <= to;
  const by = p.by || "Thời gian",
    debtByRep = p.debtBy === "rep";
  const buckets = new Map<string, Row[]>(),
    cells = new Map<string, string[]>();
  let headers: string[] = [];
  function add(key: string, r: Row) {
    buckets.set(key, [...(buckets.get(key) ?? []), r]);
  }
  const drill = metric ? orders.filter(metric[2]) : [];
  if (metric) {
    headers = ["Mã đơn", "Khách hàng", "Giá trị gồm VAT"];
    for (const o of drill) {
      add(o.id, o);
      cells.set(o.id, [
        o.name,
        cash(
          metric === items[2]
            ? paid(o, from, to)
            : metric === items[3]
              ? debt(o)
              : metric === items[0]
                ? saleValue(o, from, to)
                : total(o),
        ),
      ]);
    }
  } else if (tab === "Doanh số" || tab === "Nhân viên") {
    const dimension = tab === "Nhân viên" ? "Nhân viên" : by;
    headers = [
      dimension,
      "Số đơn",
      "Doanh số gồm VAT",
      ...(tab === "Nhân viên" ? ["Mục tiêu", "Tỷ lệ"] : []),
    ];
    const amounts = new Map<string, number>();
    for (const o of data.booked) {
      for (const e of saleLines(o, from, to)) {
        const l = o.lines![e.index];
        const product = m.db[l.sku];
        const k =
          dimension === "Thời gian"
            ? e.date.slice(0, 7)
            : dimension === "Nhân viên"
              ? o.rep
              : dimension === "Khách hàng"
                ? o.name
                : dimension === "Tỉnh"
                  ? m.db[o.customer!]?.city || "Chưa rõ"
                  : dimension === "Loại"
                    ? m.db[product.parent ?? ""]?.name || "Khác"
                    : l.sku;
        if (!buckets.get(k)?.includes(o)) add(k, o);
        amounts.set(k, (amounts.get(k) || 0) + e.amount);
      }
    }
    if (tab === "Nhân viên")
      for (const name of reps)
        if (
          ((m.leader && p.scope !== "Của tôi") || name === reps[0]) &&
          !buckets.has(name)
        )
          buckets.set(name, []);
    for (const [k, rows] of buckets) {
      const amount = amounts.get(k) ?? 0,
        goal = datedGoal(config, from, to, employeeShare(reps.indexOf(k)));
      cells.set(k, [
        String(rows.length),
        cash(amount),
        ...(tab === "Nhân viên" ? [cash(goal), ratio(amount, goal)] : []),
      ]);
    }
  } else if (tab === "Công nợ") {
    headers = [
      debtByRep ? "Nhân viên" : "Khách hàng",
      "Còn phải thu",
      "Chưa đến hạn",
      "1–30",
      "31–60",
      "61–90",
      "Trên 90",
    ];
    for (const o of data.placed.filter((o) => debt(o)))
      add(
        debtByRep
          ? o.rep
          : (m.db[o.customer!]?.name ?? o.name) + " · " + o.customer,
        o,
      );
    for (const [k, rows] of buckets)
      cells.set(k, [cash(sum(rows, debt)), ...ages(rows, m.today).map(cash)]);
  } else if (tab === "Cơ hội") {
    headers = [
      "Giai đoạn / lý do",
      "Số lượng",
      "Giá trị",
      "Dự báo",
      "Số ngày ở bước hiện tại",
      "Tỷ lệ thắng",
    ];
    const pool = deals.filter(within);
    for (const d of pool)
      add(
        d.status === "Thua"
          ? "Thua · " + d.reason
          : d.status === "Thắng"
            ? "Thắng"
            : steps[(d.step ?? 1) - 1],
        d,
      );
    for (const [k, rows] of buckets)
      cells.set(k, [
        String(rows.length),
        cash(sum(rows, total)),
        cash(pipeline(rows, config).forecast),
        rows[0].status === "Đang mở"
          ? num(
              sum(rows, (r) => days(r.entered || r.date, m.today)) /
                rows.length,
            )
          : "Đã đóng",
        pipeline(pool, config).win,
      ]);
  } else if (tab === "Báo giá") {
    headers = [
      "Phụ trách",
      "Báo giá",
      "Thành đơn",
      "Phản hồi TB (ngày)",
      "Giảm thêm bình quân",
    ];
    for (const q of m.rows("quote").filter((q) => own(q) && within(q)))
      add(q.rep, q);
    for (const [k, rows] of buckets) {
      const responded = rows.filter((q) => q.response && q.sent);
      cells.set(k, [
        String(rows.length),
        ratio(
          rows.filter((q) =>
            orders.some((o) => o.quote === q.id && confirmed(o)),
          ).length,
          rows.length,
        ),
        responded.length
          ? num(
              sum(responded, (q) => days(q.sent!, q.response!)) /
                responded.length,
            )
          : "Chưa có",
        ratio(
          sum(rows, (q) => totals(q.lines ?? [], q.discount).extra),
          sum(rows, (q) => totals(q.lines ?? [], q.discount).standard),
        ),
      ]);
    }
  } else if (tab === "Hàng hóa") {
    headers = [
      "Mã hàng",
      "Tên",
      "Đã bán",
      "Khả dụng",
      "Tình trạng",
      "Tốc độ bán",
    ];
    const quantities = new Map<string, number>();
    for (const order of data.placed)
      for (const line of order.lines ?? [])
        quantities.set(
          line.sku,
          (quantities.get(line.sku) ?? 0) + quantity(line),
        );
    const top = new Set(
      [...quantities]
        .sort((a, b) => b[1] - a[1])
        .slice(0, 5)
        .map(([id]) => id),
    );
    for (const product of m.rows("product")) {
      const arr = data.placed.filter((o) =>
        o.lines?.some((l) => l.sku === product.id),
      );
      const qty = quantities.get(product.id) ?? 0,
        stock = m.stock(product.id);
      buckets.set(product.id, [product, ...arr]);
      cells.set(product.id, [
        product.name,
        num(qty),
        product.nature === "Dịch vụ" ? "—" : num(stock.available),
        product.nature === "Dịch vụ"
          ? "—"
          : stock.available < (product.minStock ?? 0)
            ? "Tồn thấp"
            : "Đủ hàng",
        top.has(product.id) ? "Bán chạy" : qty === 0 ? "Chậm bán" : "Có bán",
      ]);
    }
  } else if (tab === "Khách hàng") {
    headers = ["Khách hàng", "Số đơn", "Lần mua cuối", "Tình trạng"];
    for (const c of m.rows("customer").filter(own)) {
      const arr = orders.filter(
          (o) => confirmed(o) && o.customer === c.id && o.date <= to,
        ),
        last = arr
          .map((o) => o.date)
          .sort()
          .at(-1);
      buckets.set(c.id, [c, ...arr]);
      cells.set(c.id, [
        String(arr.filter(within).length),
        vi(last),
        !last
          ? "Chưa mua"
          : days(last, to) >= 60
            ? "Lâu chưa mua"
            : arr.length > 1
              ? "Mua lại"
              : "Khách mới",
      ]);
    }
  }
  const rows = Array.from(cells.keys()).map((k) => ({
    ...config,
    id: k,
    name: k,
  }));
  const cols: Column[] = headers.map((label, i) => [
    label,
    (r) => (i ? (cells.get(r.id)?.[i - 1] ?? "") : r.name),
  ]);
  return (
    <>
      <Filters />
      <Metrics items={items} />
      <Tabs names={groups} />
      {tab === "Công nợ" && (
        <div className="sx sx-line">
          <b>Công nợ toàn kỳ đã chọn {cash(data.debt)}</b>
          <select
            aria-label="Nhóm công nợ theo"
            value={debtByRep ? "rep" : "customer"}
            onChange={(e) =>
              m.set({ debtBy: e.target.value, page: "", metric: "" })
            }
          >
            <option value="customer">Khách hàng</option>
            <option value="rep">Nhân viên</option>
          </select>
          <button onClick={() => m.set({ period: "Năm" })}>
            Xem tất cả tuổi nợ năm 2026
          </button>
        </div>
      )}
      {p.source === "shop" && <p>Gian hàng TMĐT · Chưa có nguồn dữ liệu</p>}
      {p.source === "promo" && (
        <p>Khuyến mại · Theo dõi giảm giá qua báo giá trong kỳ.</p>
      )}
      <Grid
        title={metric?.[0] ?? tab}
        rows={rows}
        cols={cols}
        tools={
          <>
            {tab === "Doanh số" && (
              <select
                aria-label="Nhóm theo"
                value={by}
                onChange={(e) => m.set({ by: e.target.value, page: "" })}
              >
                {[
                  "Thời gian",
                  "Nhân viên",
                  "Khách hàng",
                  "Tỉnh",
                  "Loại",
                  "Mã hàng",
                ].map((x) => (
                  <option key={x}>{x}</option>
                ))}
              </select>
            )}
            {tab === "Nhân viên" && m.role === "director" && (
              <button onClick={() => m.set({ op: "goals" })}>
                Sửa mục tiêu
              </button>
            )}
          </>
        }
        open={(r) => choose(r.id)}
      />
      {detail && (
        <Dialog side title={detail} onClose={() => choose(undefined)}>
          <Links rows={buckets.get(detail) ?? []} />
        </Dialog>
      )}
      {p.op === "goals" && m.role === "director" && (
        <Dialog
          title="Mục tiêu năm 2026"
          onSave={(f) => {
            if (
              m.run({
                id: "settings",
                action: "save",
                data: {
                  goals: config.goals!.map((_, i) => Number(read(f, "g" + i))),
                },
              })
            )
              m.close();
          }}
        >
          <div className="sx-fields">
            {config.goals?.map((n, i) => (
              <Field
                key={i}
                type="number"
                step={1}
                label={"Tháng " + (i + 1) + " (đ)"}
                value={n}
                name={"g" + i}
                required
              />
            ))}
          </div>
        </Dialog>
      )}
    </>
  );
}
export function Advisor() {
  const m = useSales(),
    advice = signals(m.db, m.today, m.stock),
    [ask, set] = useState(""),
    { data, f } = useBoard();
  const rows = advice.map((x) => ({ ...x.record, id: x.id }));
  const item = (r: Row) => advice.find((x) => x.id === r.id)!;
  const active = advice.find((x) => x.id === m.params.view);
  const questions = [
    ["Doanh số tháng này?", cash(data.sales) + " gồm VAT"],
    ["Công nợ quá hạn trong kỳ?", cash(data.late)],
    ["Dự báo đang mở?", cash(f.forecast)],
  ];
  return (
    <>
      <Grid
        title="Gợi ý theo quy tắc, không gọi AI"
        rows={rows}
        cols={[
          ["Gợi ý", (r) => item(r).title],
          ["Hồ sơ", (r) => r.name],
          ["Căn cứ", (r) => item(r).info],
          ["Ưu tiên", (r) => item(r).priority],
          ["Phụ trách", (r) => r.rep],
        ]}
        filters={[
          ["Ưu tiên", (r) => item(r).priority],
          ["Chủ đề", (r) => item(r).title],
        ]}
        metrics={[
          ["Đề xuất", rows.length, () => true],
          ...["Khẩn", "Cao", "Vừa"].map((s): KPI => [
            s,
            advice.filter((x) => x.priority === s).length,
            (r) => item(r).priority === s,
          ]),
        ]}
        before={
          <div className="sx panel sx-stack">
            <h2>Hỏi nhanh</h2>
            <div className="sx-line">
              {questions.map(([q, answer]) => (
                <button key={q} onClick={() => set(answer)}>
                  {q}
                </button>
              ))}
            </div>
            {ask && <b className="amount">{ask}</b>}
          </div>
        }
      />
      {active && (
        <Dialog side title={active.title}>
          <p>
            {active.info} · {active.record.name}
          </p>
          <Links rows={[active.record]} />
          <a
            className="sx-link"
            href={m.href("crm-activities", {
              view: "new",
              from: active.record.id,
            })}
          >
            Tạo việc
          </a>
          <label>
            Tin nhắn để sao chép
            <textarea
              rows={4}
              readOnly
              value={
                "Xin chào, VinaKIN xin phép trao đổi về " +
                active.record.name +
                " và xác nhận lịch làm việc phù hợp với anh/chị."
              }
              onFocus={(e) => e.currentTarget.select()}
            />
          </label>
        </Dialog>
      )}
    </>
  );
}
export function ResetSales() {
  const m = useSales();
  if (m.role !== "director") return null;
  return (
    <div className="sx">
      <button onClick={() => m.set({ op: "reset" })}>
        Khôi phục dữ liệu mẫu
      </button>
      {m.params.op === "reset" && (
        <Dialog
          title="Khôi phục dữ liệu mẫu"
          save="Đồng ý khôi phục"
          onSave={m.reset}
        >
          <p>
            Xóa các thay đổi bán hàng trên trình duyệt này, kể cả lịch sử và
            thông tin bổ sung. Giữ hồ sơ khách đã nhập, công trình và Chat.
          </p>
        </Dialog>
      )}
    </div>
  );
}
