import { spawn } from "node:child_process";
import { cpSync, existsSync, mkdirSync } from "node:fs";
import { networkInterfaces } from "node:os";
import { join } from "node:path";
import { trialServer } from "./server";
import { TrialStore } from "./store";

// npm run build, then npm run trial. TRIAL_HOST and TRIAL_PORT are optional.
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
const host = process.env.TRIAL_HOST ?? home;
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

const store = new TrialStore(join(root, ".trial/data.json"));
const app = spawn(process.execPath, [join(built, "server.js")], {
  env: { ...process.env, PORT: String(inner), HOSTNAME: "127.0.0.1" },
  stdio: "inherit",
});
const server = trialServer(store, new URL("http://127.0.0.1:" + inner));
server.listen(port, host, () =>
  console.log(
    `Mở trên điện thoại và máy tính: http://${host}:${port}/crm/workspace`,
  ),
);
app.on("exit", (code) => process.exit(code ?? 1));
for (const name of ["SIGINT", "SIGTERM"] as const)
  process.on(name, () => {
    app.kill();
    process.exit(0);
  });
