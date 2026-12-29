import { PayrollPreview } from "@/modules/payroll/preview/PayrollPreview";
import "../teamspace.css";
import "./components.css";
import "./run.css";
import "./shell.css";
import "./studio.css";

export const metadata = { title: "Bảng lương · VinaKIN" };
export const dynamic = "force-dynamic";
export default function Page() {
  if (process.env.CRM_GROUP_MODE === "authenticated") {
    return (
      <p role="alert" className="ts-blocked">
        Bản thử chưa mở cho phiên nội bộ.
      </p>
    );
  }
  return <PayrollPreview />;
}
