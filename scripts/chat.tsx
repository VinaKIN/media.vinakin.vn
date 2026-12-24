import { createRoot } from "react-dom/client";
import ChatApp from "../components/chat/ChatApp";
import { Guest } from "../components/chat/rooms/Guest";

const node = document.getElementById("root");
if (!node) throw Error("Missing chat root");
const query = new URLSearchParams(location.search);
const selected = query.get("view") ?? undefined,
  invite = query.get("ma");
createRoot(node).render(
  invite !== null ? (
    <Guest token={invite} portable />
  ) : (
    <ChatApp
      portable
      selected={selected}
      showDetails={query.get("panel") === "details"}
    />
  ),
);
