import { themeBoot } from "../components/crm/theme";
import "./style.css";
import "./group.css";
import "./sales.css";
import "./workspace.css";
import "./quick-bar.css";
import "./light.css";
import "./phone.css";
import "./relations.css";
import "./visits.css";
import "./tracking.css";
import "./today.css";
import "./excel.css";
import "./mascot.css";
import "./suite-guides.css";
import "./calm.css";
import "./hub.css";
import "../assets/crm/journey.css";
import "./crm-focus.css";
import "./device.css";
import "../shared/ui/phone-nav.css";
import "./atelier.css";
import "../shared/ui/local-tools.css";
import { Keyboard } from "../shared/ui/Keyboard";
export const viewport = {interactiveWidget: "resizes-content"} as const;
export const metadata = {
  title: "VinaKIN · CRM Kinh doanh",
  icons: { icon: "/assets/logo/vinakin-logo.svg" },
};
export default function Layout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="vi" suppressHydrationWarning>
      <head><script dangerouslySetInnerHTML={{ __html: themeBoot }} /></head>
      <body><Keyboard files={process.env.CRM_GROUP_MODE !== "authenticated"} />{children}</body>
    </html>
  );
}
