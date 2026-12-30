import { createRoot } from "react-dom/client";
import { GoalEntry } from "../modules/coordination/GoalEntry";
createRoot(document.getElementById("root")!).render(
  <GoalEntry portable />,
);
