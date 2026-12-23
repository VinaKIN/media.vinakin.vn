import { extensions } from "../../../config/group.config";
import { menu } from "../../../config/business-menu.config";
import { notFound } from "next/navigation";
import Catalog from "../../../components/crm/Catalog";
import { LiveWeb } from "../../../components/crm/web/Live";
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
  const live = process.env.CRM_GROUP_MODE === "authenticated";
  return (
    <Catalog
      live={live}
      customers={live && <LiveWeb />}
      slug={item.slug}
      path={"/crm/" + path.join("/")}
      query={await searchParams}
      selected={(await searchParams).tag}
      view={(await searchParams).view}
    />
  );
}
