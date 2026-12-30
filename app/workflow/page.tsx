import { WorkflowPreview } from "@/modules/teamspace/automation/WorkflowPreview";
import { Review } from "@/modules/coordination/Review";
import "../goal/review.css";
import "../teamspace.css";
import "./flow.css";
import "./desk.css";
import "./kanban.css";
import "./automation.css";
import "../goals/goals.css";
import "../goals/forms.css";
import "../goals/workspace.css";
import "../goals/diagram.css";
import "../goals/map.css";
import "../goals/studio.css";
import "./process.css";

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
  return <Review app="workflow" legacy={<WorkflowPreview />} />;
}
