import { useSyncExternalStore } from "react";
import { Products, Rules } from "./Products";
import { People } from "./People";
import { Leads } from "./after/Leads";
import { leadTab } from "../../lib/crm/after-view";
import { Quotes } from "./Quotes";
import { Orders } from "./Orders";
import { useSales } from "./useSales";
import { Header, Reports, Advisor, ResetSales } from "./Reports";
import { Dashboard } from "./workspace/Dashboard";
import { usePinAlerts } from "./workspace/usePins";
import { shown } from "./workspace/Watching";
import { signals, vi } from "../../lib/crm/sales-calc";
const subscribeHydration = () => () => {};
export function SalesPage() {
  // Recreate form defaults once after SSR, when the saved browser state is available.
  const hydrated = useSyncExternalStore(
    subscribeHydration,
    () => true,
    () => false,
  );
  const m = useSales();
  const tasks = signals(m.db, m.today, m.stock),
    { alerts, seen } = usePinAlerts();
  return (
    <>
      <div popover="auto" id="vk-notifications" className="panel">
        {alerts.length > 0 && <h2>Nhắc nhở · {alerts.length}</h2>}
        {alerts.map((x) => (
          <div key={x.pin.id} className="sx">
            <b>{x.label}</b>
            <small>
              {x.pin.alert === "above" ? "Cao hơn" : "Thấp hơn"} mức{" "}
              {shown(x, x.pin.level ?? 0)} · lúc báo{" "}
              {shown(x, x.pin.told!.value)} · {vi(x.pin.told!.at)}
            </small>
            <button type="button" onClick={() => seen(x.pin.id)}>
              Đã xem
            </button>
          </div>
        ))}
        <h2>Việc ưu tiên · {tasks.length}</h2>
        {tasks.slice(0, 4).map((t) => (
          <a key={t.id} href={m.href("crm-ai-center", { q: t.record.id })}>
            {t.title} · {t.record.id}
            <small>{t.info}</small>
          </a>
        ))}
        <a href={m.href("crm-ai-center")}>Xem tất cả gợi ý</a>
      </div>
      <Header />
      <Body key={String(hydrated)} />
    </>
  );
}
function Body() {
  const m = useSales();
  if (m.slug === "crm-orders") return <Orders />;
  if (m.slug === "crm-quotes") return <Quotes />;
  if (
    m.slug === "crm-customers" &&
    (m.params.tab === leadTab || m.db[m.params.view]?.kind === "lead")
  )
    return <Leads />;
  if (
    ["crm-customers", "crm-contacts", "crm-deals", "crm-activities"].includes(
      m.slug,
    )
  )
    return <People />;
  if (m.slug === "crm-products") return <Products />;
  if (m.slug === "crm-product-categories" || m.slug === "crm-pricing-policy")
    return <Rules />;
  if (m.slug === "crm-workspace") return <Dashboard />;
  if (m.slug === "crm-reports") return <Reports />;
  if (m.slug === "crm-ai-center") return <Advisor />;
  return <ResetSales />;
}
