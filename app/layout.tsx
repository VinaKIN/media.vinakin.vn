import "./style.css";
import "./group.css";
export const metadata = { title: "VinaKIN · CRM Kinh doanh" };
export default function Layout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="vi">
      <body>{children}</body>
    </html>
  );
}
