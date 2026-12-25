import Link from "next/link";
import { notFound } from "next/navigation";
import { AccountBar } from "../../../modules/identity/AccountBar";
import { Approvals } from "../../../modules/identity/Approvals";
import { visitor } from "../../../modules/identity/server/page";
import "../../identity.css";

// Công tắc đọc lúc chạy: để tĩnh thì trang đóng cứng theo lúc build.
export const dynamic = "force-dynamic";
export const metadata = { title: "VinaKIN · Việc chờ duyệt", robots: { index: false, follow: false } };

export default async function ApprovalsPage() {
  const user = await visitor("/tai-khoan/duyet");
  if (!user) notFound();
  return (
    <div className="id-page">
      <AccountBar {...user} />
      <main className="id-main">
        <nav aria-label="Chuyển trang">
          {user.role === "admin" ? <Link href="/tai-khoan/nguoi-dung" prefetch={false}>Người dùng</Link> : <Link href="/crm/workspace" prefetch={false}>Về CRM</Link>}
        </nav>
        <h1>Việc chờ duyệt</h1>
        <Approvals />
      </main>
    </div>
  );
}
