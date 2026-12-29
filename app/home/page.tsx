import { Home } from "@/modules/hub/Home";
import { notFound } from "next/navigation";
export const dynamic = "force-dynamic";
export const metadata = { title: "Bàn Làm Việc · VinaKIN" };
export default function Page() {
  if (process.env.CRM_GROUP_MODE === "authenticated") notFound();
  return <Home portable={false} />;
}
