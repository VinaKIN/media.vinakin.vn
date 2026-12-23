import { ChevronRight, type LucideIcon } from "lucide-react";
import { toneOf } from "@/lib/crm/tone";

export type Trend = {
  /** Số theo từng tháng, vẽ thành đường mờ cuối thẻ. */
  spark?: number[];
  /** Phần trăm tăng giảm so với kỳ trước. */
  change?: number;
};
type Metric = Trend & {
  title: string;
  icon: LucideIcon;
  value: number | string;
  info?: string;
};
type SalesCard =
  | Metric
  | (Metric & { link: string })
  | (Metric & { pressed: boolean; select: () => void });

function Spark({ values }: { values: number[] }) {
  const top = Math.max(...values),
    low = Math.min(...values) * 0.8;
  if (values.length < 3 || top <= low) return null;
  const line = values
    .map((v, i) => {
      const x = (300 * i) / (values.length - 1),
        y = 70 - (58 * (v - low)) / (top - low);
      return x.toFixed(1) + " " + y.toFixed(1);
    })
    .join("L");
  return (
    <svg
      className="metric-spark"
      viewBox="0 0 300 80"
      preserveAspectRatio="none"
      aria-hidden="true"
    >
      <path d={"M" + line + "L300 80L0 80Z"} />
      <path d={"M" + line} />
    </svg>
  );
}

export function SalesMetrics({
  label,
  items,
}: {
  label: string;
  items: SalesCard[];
}) {
  return (
    <section className="metrics" aria-label={label}>
      {items.map((item) => {
        const { title, value, icon: Icon, info, spark, change } = item;
        const tone = toneOf(title, value);
        const content = (
          <>
            <span className="metric-label">
              <i aria-hidden="true">
                <Icon size={17} />
              </i>
              {title}
              {"link" in item && <ChevronRight size={15} aria-hidden />}
            </span>
            <strong>{value}</strong>
            {info && <small>{info}</small>}
            {change !== undefined && (
              <em className="metric-change">
                {(change < 0 ? "▼ " : "▲ ") + Math.abs(change)}% so kỳ trước
              </em>
            )}
            {spark && <Spark values={spark} />}
          </>
        );
        if ("pressed" in item)
          return (
            <button
              type="button"
              className="panel metric"
              data-tone={tone}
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
  );
}
