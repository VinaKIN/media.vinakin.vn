import { FirstAccess } from "../../modules/identity/FirstAccess";
import { csrf, readCookie } from "../../modules/identity/server/session";
import { headers } from "next/headers";
import { notFound, redirect } from "next/navigation";
import { WorkspaceLogin } from "../../modules/identity/WorkspaceLogin";
import {
  embedded,
  loginErrors,
  returnPath,
} from "../../modules/identity/logic";
import { settings, webLogin } from "../../modules/identity/server/config";
import { currentVisitor } from "../../modules/identity/server/page";
import "../access.css";

// Công tắc đọc lúc chạy: để tĩnh thì trang đóng cứng theo lúc build.
export const dynamic = "force-dynamic";
export const metadata = {
  title: "VinaKIN · Đăng nhập",
  robots: { index: false, follow: false },
};

export default async function LoginPage({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  if (!webLogin()) notFound();
  const { ve, loi, xacnhan } = await searchParams;
  if (typeof xacnhan === "string") {
    const initial = readCookie((await headers()).get("cookie"), "__Host-vk-first");
    if (!initial) redirect("/dang-nhap?loi=het-han");
    return <main><FirstAccess token={csrf(initial)} status={xacnhan} /></main>;
  }
  const back = returnPath(ve);
  const error =
    typeof loi === "string"
      ? Object.hasOwn(loginErrors, loi)
        ? loginErrors[loi]
        : loginErrors.loi
      : "";
  if (!error && typeof (await currentVisitor()) === "object") redirect(back);
  const config = settings();
  const inside = embedded((await headers()).get("user-agent"));
  return (
    <main>
      <WorkspaceLogin
        domain={config?.domain}
        origin={config?.origin}
        inside={inside}
        back={back}
        error={error}
      />
    </main>
  );
}
