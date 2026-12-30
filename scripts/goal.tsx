import { createRoot } from "react-dom/client";
import { Review } from "../modules/coordination/Review";
createRoot(document.getElementById("root")!).render(
  <Review portable app="goal" />,
);
