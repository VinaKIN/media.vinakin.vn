import { createRoot } from "react-dom/client";
import { WorkflowPreview } from "../modules/teamspace/automation/WorkflowPreview";
createRoot(document.getElementById("root")!).render(
  <WorkflowPreview portable />,
);
