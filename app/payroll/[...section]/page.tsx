import { notFound, redirect } from "next/navigation";
import { destinations, sectionLink } from "@/modules/payroll/logic/navigation";
export default async function Page({
  params,
}: {
  params: Promise<{ section: string[] }>;
}) {
  const id = (await params).section.join("/");
  if (!destinations.some(([, path]) => id === path)) notFound();
  redirect(sectionLink(id, false, "finance"));
}
