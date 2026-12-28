import { createRoot } from "react-dom/client";
import { PayrollPreview } from "../modules/payroll/preview/PayrollPreview";

createRoot(document.getElementById("root")!).render(
  <PayrollPreview portable />,
);
