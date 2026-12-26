import { createRoot } from "react-dom/client";
import { Teamspace } from "../modules/teamspace/public";

const file = location.pathname.split("/").pop();
const app =
  file === "payroll.html"
    ? "payroll"
    : file === "workflow.html"
      ? "workflow"
      : "people";
createRoot(document.getElementById("root")!).render(
  <Teamspace app={app} portable />,
);
