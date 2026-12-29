import { redirect } from "next/navigation";
export const dynamic = "force-dynamic";
export default async function Page({
  searchParams,
}: {
  searchParams: Promise<{ year?: string; slip?: string; id?: string }>;
}) {
  if (process.env.CRM_GROUP_MODE === "authenticated")
    return <p role="alert">Bản thử chưa mở cho phiên nội bộ.</p>;
  const { year, id, slip } = await searchParams;
  const query = new URLSearchParams({ tab: "run", as: "employee" });
  if (typeof year === "string" && /^20\d\d$/.test(year))
    query.set("year", year);
  if (slip || id) query.set("slip", String(slip ?? id));
  redirect("/payroll?" + query.toString());
}
