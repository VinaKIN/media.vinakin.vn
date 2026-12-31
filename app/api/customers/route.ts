import { guarded } from "../../../lib/crm/guard";
import { failure } from "../../../lib/crm/records";
import { customerApi } from "../../../modules/customers/server/api";

async function handle(req: Request) {
  if (process.env.CRM_GROUP_MODE !== "authenticated") return new Response(null, { status: 404 });
  try {
    return await guarded(req, customerApi);
  } catch (error) {
    return failure(error);
  }
}
export { handle as GET, handle as POST };
