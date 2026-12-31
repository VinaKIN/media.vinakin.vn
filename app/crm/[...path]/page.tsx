import { extensions } from "../../../config/group.config";
import { menu } from "../../../config/business-menu.config";
import { notFound } from "next/navigation";
import Catalog from "../../../components/crm/Catalog";
import { LiveCustomers } from "../../../modules/customers/LiveCustomers";
import { LiveWeb } from "../../../components/crm/web/Live";
import {LiveVisits} from "../../../modules/visits/LiveVisits";
import { AccountBar } from "../../../modules/identity/AccountBar";
import { visitor } from "../../../modules/identity/server/page";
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
  const user = await visitor("/crm/" + path.join("/"), await searchParams);
  const page = (
    <Catalog
      live={live}
      visits={live && process.env.CRM_VISITS_ENABLED==="enabled" && <LiveVisits/>}
      customers={live && <><LiveCustomers openImport={(await searchParams).view === "import"} /><LiveWeb quiet /></>}
      slug={item.slug}
      path={"/crm/" + path.join("/")}
      query={await searchParams}
      selected={(await searchParams).tag}
      view={(await searchParams).view}
    />
  );
  return user ? <><AccountBar {...user} />{page}</> : page;
}
