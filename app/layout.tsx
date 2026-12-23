import "./style.css";
import "./group.css";
import "./sales.css";
import "./workspace.css";
import "./quick-bar.css";
import "./light.css";
import "./phone.css";
export const metadata = { title: "VinaKIN · CRM Kinh doanh" };
export default function Layout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="vi">
      <body>{children}</body>
    </html>
  );
}
