import { createRoot } from "react-dom/client";
import ChatApp from "../components/chat/ChatApp";

const node = document.getElementById("root");
if (!node) throw Error("Missing chat root");
const selected = new URLSearchParams(location.search).get("view") ?? undefined;
createRoot(node).render(
  <ChatApp
    portable
    selected={selected}
    showDetails={
      new URLSearchParams(location.search).get("panel") === "details"
    }
  />,
);
