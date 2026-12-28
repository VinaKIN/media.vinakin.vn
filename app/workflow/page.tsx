import { Teamspace } from "@/modules/teamspace/public";
import "../teamspace.css";
import "./flow.css";
import "./desk.css";
import "./kanban.css";

export const metadata = { title: "Workflow · VinaKIN" };
export const dynamic = "force-dynamic";
export default function Page() {
  if (process.env.CRM_GROUP_MODE === "authenticated") {
    return (
      <p role="alert" className="ts-blocked">
        Bản thử chưa mở cho phiên nội bộ.
      </p>
    );
  }
  return <Teamspace app="workflow" />;
}
