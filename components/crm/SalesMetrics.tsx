import { ChevronRight, type LucideIcon } from "lucide-react";
import { toneOf } from "@/lib/crm/tone";

type Metric = {
  title: string;
  icon: LucideIcon;
  value: number | string;
  info?: string;
};
type SalesCard =
  | Metric
  | (Metric & { link: string })
  | (Metric & { pressed: boolean; select: () => void });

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
        const { title, value, icon: Icon, info } = item;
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
