import { useMemo } from "react";
import { useSales } from "../useSales";
import { Bars } from "../charts/Charts";
import { clock } from "./LeadWeb";
import { cash, num, sum } from "../../../lib/crm/sales-calc";
import { leadTab } from "../../../lib/crm/after-view";
import { dealerTab } from "../../../lib/crm/dealers";
import { sourceNames } from "../../../lib/crm/web-view";
import { webBoard } from "../../../lib/crm/web-board";

export function WebBlock() {
  const m = useSales(),
    { db, today, now, ledger } = m;
  const x = useMemo(
    () => webBoard(db, today, now, ledger),
    [db, today, now, ledger],
  );
  const customers = (q: Record<string, string>) => m.href("crm-customers", q);
  const items: [string, string, string][] = [
    [
      "Khách mới hôm nay",
      num(x.fresh),
      customers({ tab: leadTab, f4: "Từ web" }),
    ],
    [
      "Quá hạn phản hồi",
      num(x.late),
      customers({ tab: leadTab, f7: "Quá hạn phản hồi" }),
    ],
    [
      "Phiếu chờ đại lý phản hồi",
      num(x.pending),
      customers({ tab: dealerTab, mode: "Hồ sơ web", metric: "2" }),
    ],
    [
      "Giá trị hồ sơ dự kiến",
      cash(x.value),
      customers({ tab: dealerTab, mode: "Hồ sơ web", metric: "0" }),
    ],
    [
      "Đại lý sắp xuống hạng",
      num(x.losing),
      customers({ tab: dealerTab, metric: "2" }),
    ],
  ];
  const [first] = x.bySource;
  return (
    <section className="panel vz-card" aria-label="Web & Đại lý">
      <div>
        <h3>Web &amp; Đại lý</h3>
        <small>
          Nhận gần nhất {x.last ? clock(x.last) : "chưa có"}. Giá trị hồ sơ là
          dự kiến, không cộng vào doanh số hay dự báo.
        </small>
      </div>
      <div className="sx-web-counts">
        {items.map(([label, value, href]) => (
          <a key={label} href={href}>
            <b>{value}</b>
            <small>{label}</small>
          </a>
        ))}
      </div>
      <h3>Hồ sơ đại lý theo giai đoạn</h3>
      <Bars
        items={first.stages
          .map((s, i) => {
            const counts = x.bySource.map((b) => b.stages[i].count);
            return {
              key: s.id || "?",
              label: s.label,
              value: sum(counts, (n) => n),
              note: x.bySource
                .map((b, n) => sourceNames[b.source] + " " + counts[n])
                .join(", "),
              href: customers({
                tab: dealerTab,
                mode: "Hồ sơ web",
                f1: s.label,
              }),
            };
          })
          .filter((s) => s.value)}
        format={num}
        empty="Chưa có hồ sơ web."
      />
    </section>
  );
}
