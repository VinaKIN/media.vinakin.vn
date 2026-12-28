import { join } from "node:path";
import { localServer } from "./workflow-preview";
const root = process.cwd();
localServer(join(root, ".trial", "workflow-review"), root).listen(
  39638,
  "127.0.0.1",
  () => {
    console.log("Đã mở phòng thử Workflow trên máy ở cổng 39638.");
  },
);
