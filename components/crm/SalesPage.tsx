import { useSyncExternalStore } from "react";
import { Products, Rules } from "./Products";
import { People } from "./People";
import { Leads } from "./after/Leads";
import { Dealers } from "./web/Dealers";
import { Connect } from "./web/Connect";
import { Sites } from "./web/Sites";
import { connectTab } from "./web/names";
import { leadTab } from "../../lib/crm/after-view";
import { dealerTab } from "../../lib/crm/dealers";
import { siteTab } from "../../lib/crm/web-view";
import { Quotes } from "./Quotes";
import { Orders } from "./Orders";
import { SalesNotices, useSales, ListBehind } from "./useSales";
import { NewDeal } from "./relations/NewDeal";
import { Header, Reports, Advisor, ResetSales } from "./Reports";
import { Dashboard } from "./workspace/Dashboard";
import { SalesChooser } from "./SalesChooser";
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
      <SalesNotices />
      <Header />
      <Body key={String(hydrated)} />
    </>
  );
}
function Body() {
  const m = useSales();
  if (m.slug === "crm-orders") return <Orders />;
  if (
    m.slug === "crm-deals" &&
    m.params.view === "new" &&
    m.params.tab !== siteTab
  )
    return (
      <>
        <ListBehind>
          <People />
        </ListBehind>
        <NewDeal />
      </>
    );
  if (m.slug === "crm-quotes") return <Quotes />;
  if (
    m.slug === "crm-customers" &&
    (m.params.tab === leadTab || m.db[m.params.view]?.kind === "lead")
  )
    return <Leads />;
  if (m.slug === "crm-customers") {
    const kind = m.db[m.params.view]?.kind;
    if (m.leader && (m.params.tab === connectTab || kind === "event"))
      return <Connect />;
    if (
      m.params.tab === dealerTab ||
      ["dossier", "request", "notice"].includes(kind)
    )
      return <Dealers />;
  }
  if (
    m.slug === "crm-deals" &&
    (m.params.tab === siteTab || m.db[m.params.view]?.kind === "site")
  )
    return <Sites />;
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
  return (
    <>
      <SalesChooser />
      <ResetSales />
    </>
  );
}
