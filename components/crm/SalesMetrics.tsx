import { ArrowUpRight, ChevronRight, type LucideIcon } from "lucide-react";
import { toneOf } from "@/lib/crm/tone";
import { Ribbon } from "./relations/RelationUI";

type Metric = {
  title: string;
  icon: LucideIcon;
  value: number | string;
  info?: string;
  // The first and last card are green and red on the sales figures only.
  plain?: boolean;
  change?: string;
  trend?: number[];
  overview?: { progress?: number };
};
type SalesCard =
  | Metric
  | (Metric & { link: string })
  | (Metric & { pressed?: boolean; select: () => void });

// Six months as a thin line; the exact figures are in the popup.
function Spark({ values }: { values: number[] }) {
  const low = Math.min(0, ...values),
    span = Math.max(1, ...values) - low;
  return (
    <svg
      className="metric-spark"
      viewBox="0 0 100 24"
      preserveAspectRatio="none"
      aria-hidden="true"
    >
      <polyline
        points={values
          .map(
            (v, i) =>
              (100 * i) / (values.length - 1) +
              "," +
              (22 - (20 * (v - low)) / span),
          )
          .join(" ")}
      />
    </svg>
  );
}

export function SalesMetrics({
  label,
  items,
  ribbon = true,
}: {
  ribbon?: boolean;
  label: string;
  items: SalesCard[];
}) {
  return (
    <>
      <section className="metrics" aria-label={label}>
        {items.map((item) => {
          const { title, value, icon: Icon, info, plain, change, trend } = item;
          const tone = toneOf(title, value);
          const content = (
            <>
              <span className="metric-label">
                <i aria-hidden="true">
                  <Icon size={17} />
                </i>
                {title}
                {item.overview && <ArrowUpRight size={16} aria-hidden />}
                {"link" in item && <ChevronRight size={15} aria-hidden />}
              </span>
              <strong>{value}</strong>
              {info && (
                <small className={plain ? "metric-change" : undefined}>
                  {info}
                </small>
              )}
              {change && <small className="metric-change">{change}</small>}
              {trend && trend.length > 1 && <Spark values={trend} />}
              {item.overview && (
                <span className="ws-track" aria-hidden="true">
                  {item.overview.progress !== undefined && (
                    <span
                      style={{
                        width:
                          Math.max(
                            0,
                            Math.min(100, item.overview.progress * 100),
                          ) + "%",
                      }}
                    />
                  )}
                </span>
              )}
            </>
          );
          if ("select" in item)
            return (
              <button
                type="button"
                className="panel metric"
                data-tone={tone}
                data-overview={item.overview ? true : undefined}
                key={title}
                aria-pressed={item.pressed}
                onClick={item.select}
              >
                {content}
              </button>
            );
          if ("link" in item)
            return (
              <a
                key={title}
                className="panel metric"
                data-tone={tone}
                href={item.link}
              >
                {content}
              </a>
            );
          return (
            <div key={title} className="panel metric" data-tone={tone}>
              {content}
            </div>
          );
        })}
      </section>
      {ribbon && label === "Lọc theo chỉ số" && <Ribbon />}
    </>
  );
}
