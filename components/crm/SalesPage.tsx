import { useSales } from "./useSales";
import { Summary } from "./SalesDemo";
export function SalesPage() {
  const m = useSales();
  return <Summary slug={m.slug} href={m.href} view={m.params.view} />;
}
