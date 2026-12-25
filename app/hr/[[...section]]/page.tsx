import { notFound } from "next/navigation";
import HrShell from "@/modules/hr/HrShell";
import type { Page } from "@/modules/hr/ui";
import "../hr.css";
export const metadata = { title: "Nhân sự · VinaKIN" };
export const dynamic = "force-dynamic";
const sections: Record<string, Page> = {
  employees: "people",
  shifts: "shifts",
  attendance: "logs",
  requests: "requests",
  reports: "reports",
  settings: "settings",
  mobile: "punch",
  overview: "home",
};
export default async function HrPage({ params }: { params: Promise<{ section?: string[] }> }) {
  if (process.env.CRM_GROUP_MODE === "authenticated")
    return (
      <div role="alert" className="h-loading">
        Nhân sự chưa được mở cho phiên nội bộ.
      </div>
    );
  const { section } = await params;
  if (section && (section.length !== 1 || !Object.hasOwn(sections, section[0]))) notFound();
  return <HrShell start={section ? sections[section[0]] : undefined} />;
}
