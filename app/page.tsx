import { redirect } from "next/navigation";
import { headers } from "next/headers";
export default async function Home() {
  const host = (await headers()).get("host")?.split(":")[0].toLowerCase();
  if (host === "gertio.com") redirect("/crm/dealer");
  if (host === "media.vinakin.vn" && process.env.CRM_MEDIA_ENTRY === "library")
    redirect("/crm/media");
  redirect("/index.html");
}
