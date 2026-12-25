import { allow } from "../../../../lib/crm/guard";
import { authHandler, liveDeps } from "../../../../modules/identity/server/auth";
const handle = authHandler(liveDeps((s, who, limit) => allow(s.redis, who, limit)));
export { handle as GET, handle as POST };
