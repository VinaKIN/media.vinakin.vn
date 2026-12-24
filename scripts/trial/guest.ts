import {
  createHash,
  createHmac,
  randomBytes,
  randomInt,
  timingSafeEqual,
} from "node:crypto";
import { existsSync, readFileSync, writeFileSync } from "node:fs";
import { guestAsk, readable, serveGuest } from "../../lib/group/chat-guest";
import { readRooms, roomsKey } from "../../lib/group/chat-rooms";
import type { TrialStore } from "./store";

// Counts per address and minute, so nobody can guess codes or flood a room.
export class Limit {
  private seen = new Map<string, { from: number; count: number }>();
  constructor(private max: number) {}
  over(who: string, now = Date.now()) {
    const old = this.seen.get(who);
    return !!old && now - old.from < 60_000 && old.count >= this.max;
  }
  add(who: string, now = Date.now()) {
    if (this.seen.size > 5000) this.seen.clear();
    const old = this.seen.get(who);
    if (old && now - old.from < 60_000) old.count++;
    else this.seen.set(who, { from: now, count: 1 });
  }
}

export const cookieOf = (header: string | undefined, name: string) =>
  header
    ?.split(";")
    .map((x) => x.trim())
    .find((x) => x.startsWith(name + "="))
    ?.slice(name.length + 1);

// ---- Outside people ----
export const guestCookie = "vk_guest";
export const newGuest = () => randomBytes(24).toString("base64url");
// Staff can see this id in the shared data; the cookie cannot be worked out
// from it, so nobody can speak as a guest.
export const guestId = (secret: string) =>
  "khach-" + createHash("sha256").update(secret).digest("hex").slice(0, 32);
export function answerGuest(
  store: TrialStore,
  body: unknown,
  secret: string,
  now = new Date().toISOString(),
) {
  const ask = guestAsk.safeParse(body);
  if (!ask.success) return undefined;
  const raw = () => store.value(roomsKey);
  return {
    op: ask.data.op,
    answer: serveGuest(
      () => readRooms(raw()),
      (step) => {
        const before = raw(),
          state = readRooms(before);
        if (!state) return "Phòng chat chưa mở được.";
        try {
          const next = step(state);
          if (next === state) return "";
          // Nothing else runs between reading and writing here, so no message
          // from another person can be lost.
          return store.write(roomsKey, before, JSON.stringify(next)).status ===
            200
            ? ""
            : "Chưa lưu được. Bạn thử lại nhé.";
        } catch (e) {
          return readable(e);
        }
      },
      ask.data,
      guestId(secret),
      now,
    ),
  };
}

// ---- Staff of the trial ----
// The QR brings outsiders to this address, so the rest of the CRM needs a code
// once per device. It is kept in a file outside git.
export const staffCookie = "vk_nv";
const letters = "ABCDEFGHJKMNPQRSTUVWXYZ23456789";
const plain = (s: string) => s.toUpperCase().replace(/[^A-Z0-9]/g, "");
export class StaffGate {
  private wrong = new Limit(5);
  constructor(private code: string) {
    if (plain(code).length < 8) throw Error("Mã nhân viên phải từ 8 ký tự.");
  }
  static open(file: string) {
    if (!existsSync(file)) {
      const pick = () =>
        Array.from(
          { length: 4 },
          () => letters[randomInt(letters.length)],
        ).join("");
      writeFileSync(file, pick() + "-" + pick() + "\r\n");
    }
    return new StaffGate(readFileSync(file, "utf8").trim());
  }
  // Changes with the code, so a new code signs every device out.
  get pass() {
    return createHmac("sha256", plain(this.code))
      .update("vk trial staff")
      .digest("base64url");
  }
  private same(a: string, b: string) {
    const x = createHash("sha256").update(a).digest(),
      y = createHash("sha256").update(b).digest();
    return timingSafeEqual(x, y);
  }
  has(header: string | undefined) {
    return this.same(cookieOf(header, staffCookie) ?? "", this.pass);
  }
  enter(code: unknown, from: string) {
    if (this.wrong.over(from)) return 429 as const;
    if (typeof code === "string" && this.same(plain(code), plain(this.code)))
      return 200 as const;
    this.wrong.add(from);
    return 403 as const;
  }
}
// The page asking for the code. No CRM data and no script from the CRM in it.
export const gatePage = `<!doctype html><html lang="vi"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>VinaKIN · Bản dùng thử</title><style>
body{margin:0;min-height:100vh;min-height:100dvh;display:grid;place-items:center;background:#eef4fc;color:#10243f;font:16px/1.5 Arimo,Arial,sans-serif}
form{width:min(340px,calc(100vw - 32px));box-sizing:border-box;padding:24px;background:#fff;border:1px solid #d5e2f3;border-radius:14px}
h1{margin:0 0 6px;font-size:20px}p{margin:0 0 14px;font-size:14px;color:#46566d}
input,button{box-sizing:border-box;width:100%;min-height:44px;border-radius:9px;font:inherit}
input{padding:0 12px;border:1px solid #9db4d3;letter-spacing:.08em;text-transform:uppercase}
button{margin-top:12px;border:0;background:#1a66c8;color:#fff;font-weight:700}
#loi{min-height:21px;margin:10px 0 0;color:#a3172f}</style></head><body><form><h1>Bản dùng thử VinaKIN</h1><p>Nhập mã dành cho nhân viên. Mỗi máy chỉ cần nhập một lần.</p><label>Mã nhân viên<input name="ma" autocomplete="off" autocapitalize="characters" required></label><button>Vào</button><p id="loi" role="alert"></p></form><script>
document.querySelector("form").onsubmit=function(e){e.preventDefault();var o=document.getElementById("loi");o.textContent="";
fetch("/__sync/staff",{method:"POST",headers:{"content-type":"application/json"},body:JSON.stringify({code:this.ma.value})}).then(function(r){if(r.ok)return location.reload();o.textContent=r.status===429?"Sai nhiều lần. Chờ một phút rồi thử lại.":"Mã chưa đúng."}).catch(function(){o.textContent="Chưa kết nối được. Thử lại."})}
</script></body></html>`;
