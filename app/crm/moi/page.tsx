import { Guest } from "../../../components/chat/rooms/Guest";
import "../../chat.css";
import "../../chat-workspace.css";
import "../../chat-hub.css";
import "../../chat-rooms.css";

export const metadata = {
  title: "VINAKIN CHAT · Lời mời",
  referrer: "no-referrer",
  robots: { index: false, follow: false },
};

// Opened by the QR of a group. Signed-in chat has no guests yet.
export default async function InvitePage({
  searchParams,
}: {
  searchParams: Promise<{ ma?: string | string[] }>;
}) {
  const { ma } = await searchParams;
  return (
    <Guest
      token={typeof ma === "string" ? ma : ""}
      closed={process.env.CRM_GROUP_MODE === "authenticated"}
    />
  );
}
