import ChatApp from "../../../components/chat/ChatApp";
import "../../chat.css";
import "../../chat-workspace.css";
import "../../chat-hub.css";
import "../../chat-rooms.css";

export const metadata = { title: "VINAKIN CHAT" };

export default async function ChatPage({
  searchParams,
}: {
  searchParams: Promise<{ view?: string; panel?: string }>;
}) {
  const { view, panel } = await searchParams;
  return (
    <ChatApp
      live={process.env.CRM_GROUP_MODE === "authenticated"}
      selected={view}
      showDetails={panel === "details"}
    />
  );
}
