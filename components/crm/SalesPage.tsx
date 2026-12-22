import { Products, Rules } from "./Products";
import { useSales } from "./useSales";
import { Summary } from "./SalesDemo";
export function SalesPage() {
  const m = useSales();
  if (m.slug === "crm-products") return <Products />;
  if (m.slug === "crm-product-categories" || m.slug === "crm-pricing-policy")
    return <Rules />;
  return <Summary slug={m.slug} href={m.href} view={m.params.view} />;
}
