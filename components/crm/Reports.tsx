import { outcomes } from "../../lib/crm/marketing-outcomes";
import { useState } from "react";
import { useSales } from "./useSales";
import { boardOf } from "../../lib/crm/workspace";
import { type Row, type Kind, steps } from "../../lib/crm/sales-model";
import {
  ages,
  goalsFor,
  quantity,
  days,
  sum,
  signals,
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
} from "../../lib/crm/sales-calc";
import { reps } from "../../lib/crm/presentation";
import { menu, type ModuleSlug } from "../../config/business-menu.config";
import { Grid, Dialog, Fold, Metrics, type Column, type KPI } from "./SalesUI";
import { Progress } from "./SalesDemo";
import { Goals } from "./reports/Goals";
import { ReportLibrary, qualityTab, reportNames } from "./reports/Library";
import { MissingData } from "./DataGaps";
import { hotLeads } from "../../modules/settings/logic/watch";
import { ImportRuns, QualityList } from "../../modules/settings/pages/Data";
import { returnReport, serviceReport } from "../../lib/crm/after-report";
import { leadReport, leadReportBy } from "../../lib/crm/lead-report";
import { ArrowUpRight, ChevronRight } from "lucide-react";

const route: Partial<Record<Kind, ModuleSlug>> = {
  customer: "crm-customers",
  product: "crm-products",
  contact: "crm-contacts",
  deal: "crm-deals",
  quote: "crm-quotes",
  order: "crm-orders",
  activity: "crm-activities",
  return: "crm-orders",
  warranty: "crm-orders",
  care: "crm-orders",
  lead: "crm-customers",
};
function useBoard() {
  const m = useSales();
  return boardOf(m.db, m.role, m.today, m.params);
}
export function Header() {
  const m = useSales(),
    slug = m.slug,
    { data, f } = useBoard();
  if (slug === "crm-workspace") return null;
  if (
    m.params.full &&
    m.params.view &&
    ["customer", "deal"].includes(m.db[m.params.view]?.kind)
  )
    return null;
  const page = menu.find((x) => x.slug === slug)!;
  const kind = Object.entries(route).find(([, value]) => value === slug)?.[0];
  const count = Object.values(m.db).filter((x) => x.kind === kind).length;
  const messages: Record<Exclude<ModuleSlug, "crm-workspace">, string> = {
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
    "crm-reports":
      reportNames.length +
      " báo cáo theo thư mục · Chọn chỉ số để xem giao dịch chi tiết.",
    "crm-ai-center": "Gợi ý theo quy tắc, không gọi AI",
    "crm-all": "34 thẻ · 13 phân hệ, 9 thao tác và 12 chức năng chi tiết.",
  };
  const title =
    slug === "crm-products"
      ? "Hàng hóa và tồn kho"
      : slug === "crm-all"
        ? "Danh mục chức năng"
        : page.label;
  const actions: Partial<Record<ModuleSlug, string>> = {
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
      {actions[slug] && !(m.role === "director" && ["crm-orders", "crm-quotes"].includes(slug)) &&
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
export function Filters({
  brands,
  folded = false,
}: {
  brands?: string[];
  // The page already keeps these fields behind its own button on a phone.
  folded?: boolean;
}) {
  const m = useSales(),
    { from, to, key, scope } = useBoard();
  const range = vi(from) + " – " + vi(to);
  const fields = (
    <>
      <b>
        {scope} · {range}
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
    </>
  );
  return (
    <div className="sx sx-line sx-filters">
      {folded ? (
        fields
      ) : (
        <Fold label={scope} note={range}>
          {fields}
        </Fold>
      )}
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
export function Links({
  rows,
  pick,
}: {
  rows: Row[];
  // Shows the record in place; without it, the record's own page opens.
  pick?: (r: Row) => void;
}) {
  const m = useSales();
  const body = (r: Row) => (
    <>
      <span>
        {r.id} · {r.name}
        <small>{[r.status, r.rep].filter(Boolean).join(" · ")}</small>
      </span>
      {pick ? <ChevronRight size={16} /> : <ArrowUpRight size={16} />}
    </>
  );
  return (
    <div className="sx-stack">
      {rows.map((r) =>
        pick ? (
          <button
            type="button"
            className="sx-jump"
            key={r.id}
            onClick={() => pick(r)}
          >
            {body(r)}
          </button>
        ) : (
          <a
            className="sx-jump"
            key={r.id}
            href={m.href(route[r.kind] ?? "crm-all", { view: r.id })}
          >
            {body(r)}
          </a>
        ),
      )}
      {!rows.length && <small>Không có hồ sơ phù hợp.</small>}
    </div>
  );
}
// What a report can be grouped by; the first one is the usual way.
const groupings: Record<string, string[]> = {
  "Doanh số": [
    "Thời gian",
    "Nhân viên",
    "Khách hàng",
    "Tỉnh",
    "Loại",
    "Mã hàng",
  ],
  "Trả hàng": ["Lý do", "Nhân viên", "Khách hàng", "Mã hàng"],
  "Bảo hành & chăm sóc": ["Loại phiếu", "Nhân viên", "Khách hàng"],
  "Nguồn khách": leadReportBy,
};
export function Reports() {
  const m = useSales(),
    p = m.params,
    tab = reportNames.includes(p.tab) ? p.tab : reportNames[0],
    { from, to, orders, data, config, own, mine, deals } = useBoard(),
    { items, metric } = useIndicators();
  const [detail, choose] = useState<string>();
  const within = (r: Row) => r.date >= from && r.date <= to;
  const dimensions = groupings[tab] ?? [""],
    by = dimensions.includes(p.by) ? p.by : dimensions[0],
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
        goal = datedGoal(goalsFor(config, k), from, to);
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
  } else if (tab === "Trả hàng") {
    const report = returnReport(m.db, orders, from, to, by);
    headers = [by, ...report.head];
    for (const x of report.rows) {
      buckets.set(x.key, x.docs);
      cells.set(x.key, x.cells);
    }
  } else if (tab === "Nguồn khách") {
    const report = leadReport(m.db, own, from, to, by);
    headers = [by, ...report.head];
    for (const x of report.rows) {
      buckets.set(x.key, x.docs);
      cells.set(x.key, x.cells);
    }
  } else if (tab === "Bảo hành & chăm sóc") {
    const report = serviceReport(m.db, own, from, to, m.today, by);
    headers = [by, ...report.head];
    for (const x of report.rows) {
      buckets.set(x.key, x.docs);
      cells.set(x.key, x.cells);
    }
  }
  const rows = Array.from(cells.keys()).map((k) => ({
    ...config,
    id: k,
    name: k,
  }));
  if (tab === "Mục tiêu" && !metric)
    return (
      <>
        <Filters />
        <Metrics items={items} />
        <ReportLibrary tab={tab} />
        <Goals orders={orders} names={mine ? [reps[0]] : reps} />
      </>
    );
  if (tab === qualityTab && !metric)
    return (
      <>
        <ReportLibrary tab={tab} />
        <section className="panel sx sx-stack">
          <h2>{qualityTab}</h2>
          <QualityList />
          <h3>Các lần nhập tệp</h3>
          <ImportRuns />
        </section>
      </>
    );
  const cols: Column[] = headers.map((label, i) => [
    label,
    (r) => (i ? (cells.get(r.id)?.[i - 1] ?? "") : r.name),
  ]);
  return (
    <>
      <Filters />
      <Metrics items={items} />
      <ReportLibrary tab={tab} />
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
            {!metric && dimensions.length > 1 && (
              <select
                aria-label="Nhóm theo"
                value={by}
                onChange={(e) => m.set({ by: e.target.value, page: "" })}
              >
                {dimensions.map((x) => (
                  <option key={x}>{x}</option>
                ))}
              </select>
            )}
            {tab === "Nguồn khách" && !metric && m.role === "director" && (
              <button
                onClick={() => {
                  const file = outcomes(
                    m.db,
                    m.role,
                    own,
                    from,
                    to,
                    Date.now(),
                  );
                  if (!file.rows.length) {
                    window.alert(
                      "Không có đơn đã ghi hoặc đã hủy truy được về Lead trong kỳ này.",
                    );
                    return;
                  }
                  const a = document.createElement("a");
                  a.href = URL.createObjectURL(
                    new Blob([JSON.stringify(file)], {
                      type: "application/json",
                    }),
                  );
                  a.download =
                    "Doi-soat-Marketing-" + from + "-" + to + ".json";
                  a.click();
                  setTimeout(() => URL.revokeObjectURL(a.href), 1000);
                }}
              >
                Xuất đối soát Marketing
              </button>
            )}
            {tab === "Nhân viên" && (
              <button
                onClick={() => m.set({ tab: "Mục tiêu", page: "", saved: "" })}
              >
                Xem mục tiêu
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
    </>
  );
}
export function Advisor() {
  const m = useSales(),
    advice = [
      ...hotLeads(m.db).map(({ lead, score }) => ({
        id: lead.id + "-hot",
        record: lead,
        title: "Tiềm năng nóng chưa liên hệ",
        info: score.points + " điểm",
        priority: "Cao",
      })),
      ...signals(m.db, m.today, m.stock),
    ],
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
          <>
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
            <MissingData />
          </>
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
