// Tác vụ chạy một lượt, mặc định không gửi.
import { settings } from "../modules/identity/server/config";
import { loginPool } from "../modules/identity/server/auth";
import { firstTransport, sendNextInvitation } from "../modules/identity/server/first-access";
async function run() {
  const s = settings();
  const sender = firstTransport();
  if (!s?.key || !sender) {
    console.log("Kênh gửi chưa bật hoặc thiếu cấu hình. Không gửi thư.");
    return;
  }
  const db = loginPool(s);
  try {
    for (let i = 0; i < 20; i++) if (!await sendNextInvitation(db, s, sender)) break;
  } finally { await db.end(); }
}
run().catch(() => { console.error("Không xử lý được hàng chờ thư mời."); process.exitCode = 1; });
