import { readRecords } from "../../../lib/crm/guard";
import { failure } from "../../../lib/crm/records";
async function handle(req: Request) {
  try {
    return await readRecords(req);
  } catch (error) {
    return failure(error);
  }
}
export { handle as GET, handle as POST };
