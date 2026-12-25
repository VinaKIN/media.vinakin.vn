import { spawn } from "node:child_process";
import { cpSync, existsSync, mkdirSync } from "node:fs";
import { networkInterfaces } from "node:os";
import { join } from "node:path";
import { Feedback } from "./feedback";
import { TrialFiles } from "./files";
import { StaffGate } from "./guest";
import { applyPolicy } from "./policy";
import { trialServer } from "./server";
import { setAside, TrialStore } from "./store";

// npm run build, then npm run trial. TRIAL_HOST and TRIAL_PORT are optional.
// TRIAL_ORIGIN is the https address of the tunnel, see docs/HUONG-DAN-TUNNEL.md.
// npm run trial -- --moi starts again from the sample records.
const root = join(__dirname, "../.."),
  built = join(root, ".next/standalone"),
  port = Number(process.env.TRIAL_PORT ?? 3183),
  inner = port + 1;
const home = Object.values(networkInterfaces())
  .flat()
  .find(
    (n) =>
      n?.family === "IPv4" &&
      /^(192\.168\.|10\.|172\.(1[6-9]|2\d|3[01])\.)/.test(n.address),
  )?.address;
const site = process.env.TRIAL_ORIGIN
  ? new URL(process.env.TRIAL_ORIGIN)
  : undefined;
if (site && site.protocol !== "https:")
  throw Error("TRIAL_ORIGIN phải bắt đầu bằng https://");
const host = process.env.TRIAL_HOST ?? (site ? "127.0.0.1" : home);
if (site && host !== "127.0.0.1")
  throw Error("Chạy qua Tunnel thì TRIAL_HOST phải là 127.0.0.1.");
if (!host)
  throw Error("Máy chưa nối mạng nội bộ. Đặt TRIAL_HOST để chọn địa chỉ.");
if (!existsSync(join(built, "server.js")))
  throw Error("Chưa có bản build. Chạy npm run build trước.");
cpSync(join(root, ".next/static"), join(built, ".next/static"), {
  recursive: true,
});
for (const name of ["assets", "fonts", "index.html"])
  cpSync(join(root, name), join(built, name), { recursive: true });
mkdirSync(join(root, ".trial"), { recursive: true });

const data = join(root, ".trial/data.json");
if (process.argv.includes("--moi")) {
  const old = setAside(data);
  console.log("Bắt đầu lại từ dữ liệu mẫu." + (old ? " Bản cũ: " + old : ""));
}
const store = new TrialStore(data);
console.log(
  {
    sample: "Ngưỡng duyệt: số mẫu. Đặt số thật trong .trial/chinh-sach.json.",
    loaded: "Ngưỡng duyệt: đã nạp từ .trial/chinh-sach.json.",
    kept: "Ngưỡng duyệt: giữ số đang dùng trong bản thử.",
  }[applyPolicy(store, join(root, ".trial/chinh-sach.json"))],
);
const code = join(root, ".trial/ma-nhan-vien.txt"),
  gate = site ? undefined : StaffGate.open(code);
if (gate) console.log("Mã vào bản thử cho nhân viên nằm trong tệp: " + code);
const app = spawn(process.execPath, [join(built, "server.js")], {
  env: { ...process.env, PORT: String(inner), HOSTNAME: "127.0.0.1" },
  stdio: "inherit",
});
const server = trialServer(store, new URL("http://127.0.0.1:" + inner), {
  site,
  gate,
  files: new TrialFiles(join(root, ".trial/tep")),
  feedback: new Feedback(join(root, ".trial/gop-y.txt")),
});
server.listen(port, host, () =>
  console.log(
    site
      ? `Mở qua Tunnel: ${site.origin}/crm/workspace (máy này: http://${host}:${port}/crm/workspace)`
      : `Mở trên điện thoại và máy tính: http://${host}:${port}/crm/workspace`,
  ),
);
app.on("exit", (code) => process.exit(code ?? 1));
for (const name of ["SIGINT", "SIGTERM"] as const)
  process.on(name, () => {
    app.kill();
    process.exit(0);
  });
