import type { ReactNode } from "react";
import { mailTitle } from "@/modules/mail/public";
import "./mail.css";

export const dynamic = "force-dynamic";
export const metadata = {
  title: mailTitle,
  robots: { index: false, follow: false },
};
export default function MailLayout({ children }: { children: ReactNode }) {
  if (process.env.CRM_GROUP_MODE === "authenticated")
    return <p role="alert">Bản thử chưa mở cho phiên nội bộ.</p>;
  return children;
}
