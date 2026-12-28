import { systemRoute } from "../../../modules/settings/logic/system-preview";

export const dynamic = "force-dynamic";
export async function GET(_request: Request, { params }: { params: Promise<{ path?: string[] }> }) {
  const { path = [] } = await params;
  const section = path.length ? systemRoute("/system/" + path.join("/")) : "3.10";
  const live = process.env.CRM_GROUP_MODE === "authenticated";
  if (!section || (live && section !== "3.10")) return new Response(null, { status: 404 });
  // The account page obtains the actor from the server and checks the admin role.
  const location = live ? "/tai-khoan/nguoi-dung" : "/v5/permissions.html#" + section;
  return new Response(null, {
    status: 307,
    headers: { Location: location, "Cache-Control": "private, no-store" },
  });
}
