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
import { Reminders } from "./Reminders";
const subscribeHydration = () => () => {};
export function SalesPage() {
  // Recreate form defaults once after SSR, when the saved browser state is available.
  const hydrated = useSyncExternalStore(
    subscribeHydration,
    () => true,
    () => false,
  );
  return (
    <>
      <Reminders />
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
