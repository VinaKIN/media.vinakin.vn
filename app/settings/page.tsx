import { SettingsRoot as Center } from "@/modules/operations/Root";
import "./center.css";
import "./overview.css";
import "./operations.css";
export const metadata = { title: "Thiết lập · VinaKIN" };
export const dynamic = "force-dynamic";
export default function Page() {
  if (process.env.CRM_GROUP_MODE === "authenticated")
    return <p role="alert">Bản thử chưa mở cho phiên nội bộ.</p>;
  return <Center />;
}
