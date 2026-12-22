import { Products, Rules } from "./Products";
import { People } from "./People";
import { Quotes } from "./Quotes";
import { Orders } from "./Orders";
import { useSales } from "./useSales";
import { Header, Reports, Dashboard, Advisor, ResetSales } from "./Reports";
export function SalesPage() {
  return (
    <>
      <Header />
      <Body />
    </>
  );
}
function Body() {
  const m = useSales();
  if (m.slug === "crm-orders") return <Orders />;
  if (m.slug === "crm-quotes") return <Quotes />;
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
