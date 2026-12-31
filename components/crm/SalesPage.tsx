import { SheetDrop } from "../../shared/ui/SheetDrop";
import { importKinds, leaderOnly, type ImportKind } from "../../shared/data/logic/import-plan";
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
import { DealForm } from "./relations/NewDeal";
import { Header, Reports, Advisor, ResetSales } from "./Reports";
import { Dashboard } from "./workspace/Dashboard";
import { SalesChooser } from "./SalesChooser";
import { Settings, settingsTab } from "../../modules/settings/Settings";
import { ImportWizard, importKind } from "../../shared/record/ImportWizard";
import { Desk } from "./studio/Desk";
const subscribeHydration = () => () => {};
export function SalesPage() {
  // Recreate form defaults once after SSR, when the saved browser state is available.
  const hydrated = useSyncExternalStore(
    subscribeHydration,
    () => true,
    () => false,
  );
  const m = useSales(),
    desk = m.params.desk && !m.params.view && !m.params.op && !m.params.tab && !m.invalid,
    settings = m.slug === "crm-all" && m.params.tab === settingsTab;
  const rows: Partial<Record<string, [ImportKind, number]>> = {
    "crm-customers": [m.params.tab === leadTab ? "lead" : "customer", 0],
    "crm-contacts": ["contact", 0], "crm-deals": ["deal", 1],
    "crm-quotes": ["quote", 1], "crm-orders": ["order", 2], "crm-products": ["product", 4],
  };
  const target = rows[m.slug];
  const ready = target && !desk && !m.invalid && !m.params.view && !m.params.op
    && (!m.params.tab || m.params.tab === leadTab)
    && (m.leader || (m.role === "sale" && !leaderOnly.includes(target[0])));
  return (
    <SheetDrop feature={target?.[1] ?? 0} target=".sheet" label={target ? importKinds[target[0]] : "dữ liệu"}
      open={ready && target ? () => m.set({ op: "import", what: target[0] }) : undefined}>
      <SalesNotices />
      {!settings && <Desk key={String(hydrated)} />}
      {settings ? <Settings /> : !desk && <Header />}
      {!settings && !desk && <Body key={String(hydrated)} />}
      {m.params.op === "import" && (
        <ImportWizard key={m.params.what} kind={importKind(m.params.what)} />
      )}
    </SheetDrop>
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
        <DealForm />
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
