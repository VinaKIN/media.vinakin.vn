// Tạo tài khoản quản trị đầu tiên. Người vận hành chạy đúng một lần, ngay trên máy chủ cơ sở dữ liệu, bằng role migration.
// Kết nối lấy từ PGHOST, PGDATABASE, PGUSER, PGPASSFILE. Không nhận mật khẩu trên dòng lệnh.
import { Client } from "pg";
import { z } from "zod";

const input = z.tuple([z.uuid(), z.email().max(254), z.string().trim().min(1).max(120)]);

async function main() {
  const args = process.argv.slice(2);
  const write = args.includes("--ghi");
  const parsed = input.safeParse(args.filter((x) => x !== "--ghi"));
  if (!parsed.success || !process.env.PGDATABASE) {
    console.error('Cách dùng: npx --no-install tsx scripts/first-admin.ts MÃ-CÔNG-TY email@tên-miền "Họ và tên" [--ghi]. Cần đặt PGHOST, PGDATABASE, PGUSER.');
    process.exitCode = 1;
    return;
  }
  console.log(`Cơ sở dữ liệu: ${process.env.PGDATABASE} tại ${process.env.PGHOST ?? "máy này"}`);
  if (!write) {
    console.log("Mới kiểm tra dữ liệu nhập, chưa ghi gì. Đúng nơi rồi thì chạy lại, thêm --ghi.");
    return;
  }
  const client = new Client();
  await client.connect();
  try {
    await client.query("select sys.first_admin($1,$2,$3)", parsed.data);
    console.log("Đã tạo. Người này đăng nhập bằng Google, rồi cài mã 6 số trong 10 phút đầu.");
  } finally {
    await client.end();
  }
}
main().catch((e: unknown) => {
  const known = e instanceof Error && /already exists/.test(e.message);
  console.error(known ? "Đã có tài khoản quản trị. Lệnh này chỉ chạy một lần." : "Không tạo được. Kiểm kết nối, quyền của role và migration 015.");
  process.exitCode = 1;
});
