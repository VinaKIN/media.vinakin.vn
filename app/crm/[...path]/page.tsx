import { extensions } from "../../../config/group.config";
import { menu } from "../../../config/business-menu.config";
import { notFound } from "next/navigation";
import Catalog from "../../../components/crm/Catalog";
export default async function Page({
  params,
  searchParams,
}: {
  params: Promise<{ path: string[] }>;
  searchParams: Promise<Record<string,string>>;
}) {
  const { path } = await params;
  const item = [...menu, ...extensions].find(
    (m) => m.route === "/crm/" + path[0],
  );
  if (!item) notFound();
  return (
    <Catalog
      live={
        process.env.CRM_GROUP_MODE === "authenticated" &&
        (["crm-workspace", "crm-orders", "crm-quotes"].includes(item.slug) ||
          extensions.some((e) => e.slug === item.slug))
      }
      slug={item.slug}
      path={"/crm/" + path.join("/")}
      query={await searchParams}
      selected={(await searchParams).tag}
      view={(await searchParams).view}
    />
  );
}
