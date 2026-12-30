import { createRoot } from "react-dom/client";
import { WorkflowPreview } from "../modules/teamspace/automation/WorkflowPreview";
import { Review } from "../modules/coordination/Review";
createRoot(document.getElementById("root")!).render(
  <Review portable app="workflow" legacy={<WorkflowPreview portable />} />,
);
