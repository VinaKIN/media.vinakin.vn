import { useId, type ReactNode } from "react";
import { DataTable } from "./DataTable";
import { SalesMetrics } from "./SalesMetrics";
import { CustomerDirectory } from "./CustomerDirectory";
import {
  ArrowUpRight,
  ChevronRight,
  CircleDollarSign,
  ChartNoAxesCombined,
  Wallet,
  Target,
  Landmark,
  ArrowRight,
  CalendarDays,
  Building2,
  CalendarCheck,
  CalendarClock,
  Clock3,
  FileClock,
  FileText,
  Folders,
  Package,
  PackageCheck,
  Percent,
  ShoppingCart,
  Sparkles,
  Tags,
  Users,
} from "lucide-react";
import {
  customers,
  agenda,
  asOf,
  balance,
  closing,
  day,
  deals,
  gap,
  growth,
  late,
  money,
  orders,
  pct,
  potential,
  products,
  quotes,
  receivables,
  received,
  sales,
  stages,
  tables,
  target,
  team,
  total,
  trend,
} from "../../lib/crm/presentation";
import type { ModuleSlug } from "../../config/business-menu.config";

type Route = (slug: ModuleSlug) => string;
function SalesTrend() {
  const id = useId();
  const values = [{ date: 0, amount: 0, prior: 0 }, ...trend];
  const x = (i: number) => 38 + i * 65;
  const y = (n: number) => 164 - n * 0.028;
  const points = (k: "amount" | "prior") =>
    values.map((p, i) => x(i) + "," + y(p[k])).join(" ");
  return (
    <section className="panel plot">
      <div className="section-title">
        <h2>Doanh số lũy kế</h2>
        <span className="green status">+{growth} cùng kỳ</span>
      </div>
      <div className="legend">
        <span>Tháng 12</span>
        <span>Tháng 11</span>
        <small>Tỷ đồng</small>
      </div>
      <svg
        role="img"
        aria-label={
          "Doanh số 18 ngày đầu tháng 12 đạt " +
          money(sales) +
          ", tăng " +
          growth +
          " so với tháng 11"
        }
        viewBox="0 0 470 195"
      >
        <defs>
          <linearGradient id={id} x1="0" y1="0" x2="0" y2="1">
            <stop stopColor="var(--aqua)" stopOpacity=".32" />
            <stop offset="1" stopColor="var(--aqua)" stopOpacity=".01" />
          </linearGradient>
        </defs>
        {[0, 1, 2, 3, 4, 5].map((n) => (
          <g key={n}>
            <text x="17" y={y(n * 1000) + 4} textAnchor="end">
              {n}
            </text>
            <path
              d={"M32 " + y(n * 1000) + "H446"}
              stroke="var(--line)"
              strokeDasharray={n ? "3 5" : "none"}
            />
          </g>
        ))}
        <polygon
          points={points("amount") + " 428,164"}
          fill={"url(#" + id + ")"}
        />
        <polyline
          fill="none"
          points={points("prior")}
          stroke="var(--muted)"
          strokeWidth="2"
          strokeDasharray="6 5"
        />
        <polyline
          fill="none"
          points={points("amount")}
          stroke="var(--aqua)"
          strokeWidth="3.2"
          strokeLinejoin="round"
        />
        {values.map((p, i) => (
          <g key={i}>
            <circle
              cx={x(i)}
              cy={y(p.amount)}
              r={i === 6 ? 5 : 3}
              stroke="var(--aqua)"
              strokeWidth={2}
              fill="var(--ink)"
            >
              <title>{day(p.date || 1) + " · " + money(p.amount)}</title>
            </circle>
            <text x={x(i)} y="187" textAnchor="middle">
              {day(p.date || 1)}
            </text>
          </g>
        ))}
        <text
          x="428"
          y={y(sales) - 12}
          textAnchor="middle"
          className="plot-label"
        >
          {(sales / 1000).toLocaleString("vi-VN")}
        </text>
      </svg>
    </section>
  );
}
function Funnel({ href }: { href: Route }) {
  return (
    <section className="panel funnel">
      <div className="section-title">
        <h2>Cơ hội theo giai đoạn</h2>
        <a
          className="text-link"
          href={href("crm-deals")}
          aria-label="Xem cơ hội bán hàng"
        >
          <ArrowUpRight size={18} />
        </a>
      </div>
      <p>
        <strong>{money(potential)}</strong>{" "}
        <span> · {deals.length} cơ hội đang mở</span>
      </p>
      <div className="pipeline">
        {stages.map((stage, i) => {
          const group = deals.filter((d) => d.stage === i);
          return (
            <div key={stage}>
              <div>
                <span>
                  {stage} <small>({group.length})</small>
                </span>
                <b>{money(total(group))}</b>
              </div>
              <div className="track">
                <div style={{ width: pct(group.length, 4) }} />
              </div>
            </div>
          );
        })}
      </div>
    </section>
  );
}
function Metrics({ href }: { href: Route }) {
  const items = [
    {
      title: "Doanh số",
      value: money(sales),
      info: pct(sales, target) + " chỉ tiêu " + money(target),
      icon: CircleDollarSign,
      link: href("crm-reports"),
    },
    {
      title: "Đơn hàng",
      value: String(orders.length).padStart(2, "0"),
      info:
        orders.filter((o) => o.delivery === "Đã giao").length + " đơn đã giao",
      icon: Landmark,
      link: href("crm-orders"),
    },
    {
      title: "Đã thu",
      value: money(received),
      info: pct(received, sales) + " doanh số",
      icon: Wallet,
      link: href("crm-orders"),
    },
    {
      title: "Còn phải thu",
      value: money(balance),
      info: money(late) + " quá hạn",
      icon: CalendarDays,
      link: href("crm-reports") + "?view=debt",
    },
  ];
  return <SalesMetrics label="Kết quả kinh doanh" items={items} />;
}
export const presentationSteps: ModuleSlug[] = [
  "crm-workspace",
  "crm-deals",
  "crm-orders",
  "crm-reports",
  "crm-ai-center",
];

function ModuleMetrics({ slug }: { slug: ModuleSlug }) {
  const rows = tables[slug]?.rows ?? [];
  switch (slug) {
    case "crm-deals":
    case "crm-quotes": {
      const opportunities = slug === "crm-deals";
      const records = opportunities ? deals : quotes;
      return (
        <SalesMetrics
          label={opportunities ? "Tiến độ cơ hội" : "Theo dõi báo giá"}
          items={[
            opportunities
              ? {
                  title: "Chưa báo giá",
                  value: deals.length - quotes.length,
                  icon: FileClock,
                }
              : {
                  title: "Chờ phản hồi",
                  value: quotes.length - closing.length,
                  icon: FileClock,
                },
            opportunities
              ? { title: "Đã báo giá", value: quotes.length, icon: FileText }
              : { title: "Đang đàm phán", value: closing.length, icon: Target },
            {
              title: "Hẹn hôm nay",
              value: records.filter((d) => d.next === asOf).length,
              icon: CalendarCheck,
            },
            {
              title: "Hẹn ngày mai",
              value: records.filter((d) => d.next === asOf + 1).length,
              icon: CalendarClock,
            },
          ]}
        />
      );
    }
    case "crm-activities":
      return (
        <SalesMetrics
          label="Tổng quan lịch làm việc"
          items={[
            { title: "Hoạt động", value: agenda.length, icon: CalendarCheck },
            {
              title: "Buổi sáng",
              value: agenda.filter(([time]) => time < "12:00").length,
              icon: Clock3,
            },
            {
              title: "Buổi chiều",
              value: agenda.filter(([time]) => time >= "12:00").length,
              icon: Clock3,
            },
            {
              title: "Khách hàng",
              value: new Set(agenda.map(([, , , id]) => id)).size,
              icon: Building2,
            },
          ]}
        />
      );
    case "crm-products":
    case "crm-product-categories":
      return (
        <SalesMetrics
          label="Tổng quan hàng hóa"
          items={[
            { title: "Mã hàng", value: products.length, icon: Package },
            {
              title: "Nhóm hàng",
              value: new Set(products.map((p) => p.category)).size,
              icon: Folders,
            },
            {
              title: "Mã còn hàng",
              value: products.filter((p) => Number(p.stock) > 0).length,
              icon: PackageCheck,
            },
            { title: "Đơn hàng", value: orders.length, icon: ShoppingCart },
          ]}
        />
      );
    case "crm-pricing-policy":
      return (
        <SalesMetrics
          label="Ưu đãi theo nhóm khách hàng"
          items={[
            { title: "Chính sách", value: rows.length, icon: Tags },
            ...rows.map(({ cells: [, group, , discount] }) => ({
              title: group,
              value: discount,
              icon: Percent,
            })),
          ]}
        />
      );
    case "crm-ai-center":
      return (
        <SalesMetrics
          label="Tổng quan việc ưu tiên"
          items={[
            { title: "Đề xuất", value: rows.length, icon: Sparkles },
            {
              title: "Phụ trách",
              value: new Set(rows.map(({ cells }) => cells[3])).size,
              icon: Users,
            },
            { title: "Cần thu gấp", value: money(late), icon: Wallet },
            {
              title: "Đang đàm phán",
              value: money(total(closing)),
              icon: Target,
            },
          ]}
        />
      );
    default:
      return null;
  }
}
export function Summary({
  slug,
  href,
  view,
}: {
  slug: ModuleSlug;
  href: Route;
  view?: string;
}) {
  const table = tables[slug];
  if (slug === "crm-workspace")
    return (
      <>
        <Metrics href={href} />
        <div className="two-col">
          <SalesTrend />
          <Funnel href={href} />
        </div>
        <div className="two-col lower">
          <section className="panel">
            <div className="section-title">
              <h2>Ưu tiên hôm nay</h2>
              <a className="text-link" href={href("crm-activities")}>
                Lịch làm việc <ArrowRight size={14} />
              </a>
            </div>
            {agenda.slice(0, 3).map(([time, , action, i]) => (
              <a key={time} href={href("crm-activities")} className="todo">
                <time>{time}</time>
                <span>
                  <b>{action}</b>
                  <small>
                    {customers[i].name} · {customers[i].rep}
                  </small>
                </span>
                <ChevronRight size={15} />
              </a>
            ))}
          </section>
          <section className="panel">
            <div className="section-title">
              <h2>Tiến độ đội ngũ</h2>
              <a className="text-link" href={href("crm-reports")}>
                Báo cáo <ArrowRight size={14} />
              </a>
            </div>
            {team.map((r) => (
              <div key={r.name} className="team">
                <span>{r.name}</span>
                <div className="track">
                  <div style={{ width: pct(r.amount, r.goal) }} />
                </div>
                <b>{pct(r.amount, r.goal)}</b>
              </div>
            ))}
          </section>
        </div>
      </>
    );
  if (slug === "crm-reports")
    return (
      <>
        <Metrics href={href} />
        {view !== "debt" && table && <DataTable data={table} />}
        <DataTable data={receivables} />
        {view === "debt" && table && <DataTable data={table} />}
      </>
    );
  if (!table) return null;
  if (slug === "crm-customers" || slug === "crm-contacts")
    return (
      <CustomerDirectory
        table={table}
        contacts={slug === "crm-contacts"}
        create={view === "new"}
      />
    );
  return (
    <>
      <ModuleMetrics slug={slug} />
      {slug === "crm-deals" && (
        <div className="two-col">
          <Funnel href={href} />
          <ClosingNote />
        </div>
      )}
      {slug === "crm-orders" && <Metrics href={href} />}
      {slug === "crm-ai-center" && <ClosingNote />}
      <DataTable data={table} />
    </>
  );
}
function ClosingNote() {
  return (
    <section className="panel decision">
      <Target size={24} />
      <h2>Còn {money(gap)} để đạt chỉ tiêu</h2>
      <p>
        Hai cơ hội đang đàm phán có tổng giá trị {money(total(closing))}. Nếu
        chốt cả hai trong tháng 12, doanh số sẽ đạt{" "}
        <b>{money(sales + total(closing))}</b>, tương đương{" "}
        {pct(sales + total(closing), target)} mục tiêu.
      </p>
      <p>
        Ưu tiên {closing.map((d) => d.name).join(" và ")}. Đây là kịch bản dự
        kiến, chưa tính vào doanh số.
      </p>
    </section>
  );
}
export function intro(slug: ModuleSlug): {
  title: string;
  subtitle: ReactNode;
} {
  switch (slug) {
    case "crm-workspace":
      return {
        title: "Kinh doanh tháng 12",
        subtitle: (
          <>
            Đạt <b>{pct(sales, target)}</b> chỉ tiêu tháng. Còn{" "}
            <b>{money(gap)}</b> để chạm mốc {money(target)}.
          </>
        ),
      };
    case "crm-customers":
      return {
        title: "Hồ sơ khách hàng",
        subtitle:
          "Thêm khách hàng, dán danh sách từ Excel hoặc chọn hồ sơ đã nhập để sửa.",
      };
    case "crm-contacts":
      return {
        title: "Danh bạ liên hệ",
        subtitle: "Thông tin liên hệ được cập nhật từ hồ sơ khách hàng.",
      };
    case "crm-activities":
      return {
        title: "Lịch chăm sóc khách hàng",
        subtitle:
          "Theo dõi cuộc gọi, lịch hẹn và công việc trong ngày của đội kinh doanh.",
      };
    case "crm-products":
      return {
        title: "Hàng hóa và tồn kho",
        subtitle:
          "Tra cứu giá bán, đơn vị tính và số lượng còn lại của từng sản phẩm.",
      };
    case "crm-product-categories":
      return {
        title: "Hiệu quả theo nhóm hàng",
        subtitle:
          "So sánh số mã hàng, đơn hàng và doanh số của từng nhóm sản phẩm.",
      };
    case "crm-pricing-policy":
      return {
        title: "Ưu đãi tháng 12",
        subtitle:
          "Xem điều kiện áp dụng và thời hạn ưu đãi theo nhóm khách hàng.",
      };
    case "crm-deals":
      return {
        title: deals.length + " cơ hội · " + money(potential),
        subtitle:
          "Có " +
          closing.length +
          " cơ hội đang đàm phán, tổng giá trị " +
          money(total(closing)) +
          ".",
      };
    case "crm-orders":
      return {
        title: orders.length + " đơn · " + money(sales),
        subtitle:
          "Cần thu thêm " +
          money(balance) +
          ", trong đó " +
          money(late) +
          " đã quá hạn.",
      };
    case "crm-quotes":
      return {
        title: quotes.length + " báo giá · " + money(total(quotes)),
        subtitle: "Theo dõi phản hồi và các cuộc hẹn chốt giá.",
      };
    case "crm-reports":
      return {
        title: "Hiệu quả kinh doanh",
        subtitle: "Doanh số tăng " + growth + " so với cùng kỳ tháng 11.",
      };
    case "crm-ai-center":
      return {
        title: "Đề xuất cho tuần 51",
        subtitle: "Kịch bản soạn sẵn cho buổi trình bày, không gọi dịch vụ AI.",
      };
    case "crm-all":
      return {
        title: "Danh mục chức năng",
        subtitle: "Chọn nhóm thẻ hoặc tìm theo tên và mã chức năng.",
      };
  }
}
export function Progress() {
  return (
    <div className="progress-note">
      <ChartNoAxesCombined size={16} /> Đến {day(asOf)}/2026
    </div>
  );
}
