import Link from "next/link";
import { notFound } from "next/navigation";
import { Account } from "../../modules/identity/Account";
import { AccountBar } from "../../modules/identity/AccountBar";
import { visitor } from "../../modules/identity/server/page";
import "../identity.css";

// Công tắc đọc lúc chạy: để tĩnh thì trang đóng cứng theo lúc build.
export const dynamic = "force-dynamic";
export const metadata = { title: "VinaKIN · Tài khoản", robots: { index: false, follow: false } };

export default async function AccountPage() {
  const user = await visitor("/tai-khoan");
  if (!user) notFound();
  return (
    <div className="id-page">
      <AccountBar {...user} />
      <main className="id-main">
        <nav aria-label="Chuyển trang">
          {user.role === "admin" ? <Link href="/tai-khoan/nguoi-dung" prefetch={false}>Người dùng</Link> : <Link href="/crm/workspace" prefetch={false}>Về CRM</Link>}
        </nav>
        <h1>Tài khoản của tôi</h1>
        <Account />
      </main>
    </div>
  );
}
