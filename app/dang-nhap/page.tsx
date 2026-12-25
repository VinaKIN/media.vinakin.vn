import { headers } from "next/headers";
import { notFound, redirect } from "next/navigation";
import { CopyLink } from "../../modules/identity/CopyLink";
import { embedded, loginErrors, returnPath } from "../../modules/identity/logic";
import { settings, webLogin } from "../../modules/identity/server/config";
import { currentVisitor } from "../../modules/identity/server/page";
import "../identity.css";

// Công tắc đọc lúc chạy: để tĩnh thì trang đóng cứng theo lúc build.
export const dynamic = "force-dynamic";
export const metadata = { title: "VinaKIN · Đăng nhập", robots: { index: false, follow: false } };

export default async function LoginPage({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  if (!webLogin()) notFound();
  const { ve, loi } = await searchParams;
  const back = returnPath(ve);
  const error = typeof loi === "string" ? (loginErrors[loi] ?? loginErrors.loi) : "";
  if (!error && typeof (await currentVisitor()) === "object") redirect(back);
  const domain = settings()?.domain;
  const inside = embedded((await headers()).get("user-agent"));
  return (
    <main className="id-page id-login">
      <div className="id-card">
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img src="/assets/logo/vinakin-logo.svg" alt="VinaKIN" />
        <h1>Đăng nhập CRM</h1>
        {error && (
          <p role="alert" className="id-error">
            {error}
          </p>
        )}
        {inside ? (
          <>
            <p>
              Google không cho đăng nhập trong ứng dụng này. <b>Hãy mở bằng Chrome hoặc Safari.</b>
            </p>
            <CopyLink />
          </>
        ) : (
          <>
            <p>Dùng email công ty{domain && " @" + domain}. Quản trị phải tạo tài khoản cho bạn trước.</p>
            <form method="post" action="/api/auth/start">
              <input type="hidden" name="ve" value={back} />
              <button>Đăng nhập bằng Google</button>
            </form>
          </>
        )}
      </div>
    </main>
  );
}
