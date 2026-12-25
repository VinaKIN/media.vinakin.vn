import Link from "next/link";
import { notFound } from "next/navigation";
import { AccountBar } from "../../../modules/identity/AccountBar";
import { People } from "../../../modules/identity/People";
import { visitor } from "../../../modules/identity/server/page";
import "../../identity.css";

// Công tắc đọc lúc chạy: để tĩnh thì trang đóng cứng theo lúc build.
export const dynamic = "force-dynamic";
export const metadata = { title: "VinaKIN · Người dùng", robots: { index: false, follow: false } };

export default async function PeoplePage() {
  const user = await visitor("/tai-khoan/nguoi-dung");
  if (!user) notFound();
  return (
    <div className="id-page">
      <AccountBar {...user} />
      <main className="id-main">
        <nav aria-label="Chuyển trang">
          <Link href="/tai-khoan" prefetch={false}>Tài khoản của tôi</Link>
        </nav>
        <h1>Người dùng</h1>
        {user.role === "admin" ? <People /> : <p>Chỉ Quản trị xem được trang này.</p>}
      </main>
    </div>
  );
}
