import { Products, Rules } from "./Products";
import { People } from "./People";
import { Quotes } from "./Quotes";
import { Orders } from "./Orders";
import { useSales } from "./useSales";
import { Summary } from "./SalesDemo";
export function SalesPage() {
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
  return <Summary slug={m.slug} href={m.href} view={m.params.view} />;
}
