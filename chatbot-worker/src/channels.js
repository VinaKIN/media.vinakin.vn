/**
 * Các cửa nhận tin của chatbot-worker (21/11/2026): Messenger, Zalo OA, widget web, báo Telegram, nhật ký câu chưa trả lời.
 *
 * Công tắc: biến CHANNELS_ENABLED (danh sách cách nhau bằng dấu phẩy: messenger, zalo, web). MẶC ĐỊNH TRỐNG = chưa kênh nào chạy.
 * Chỉ bật sau khi anh Huy duyệt kịch bản (file 19 trong bộ quy tắc riêng tư).
 *
 * Quy tắc cứng:
 *  - Mọi webhook phải qua kiểm tra chữ ký; thiếu cấu hình hoặc sai chữ ký thì từ chối.
 *  - Tin có số điện thoại, email hay chuỗi giống khóa KHÔNG gửi tới AI và KHÔNG lưu; bot báo đã chuyển tư vấn viên.
 *  - Mỗi người một luồng (Durable Object): chỉ nhớ tối đa 6 lượt trong 30 phút, tự xóa sau 2 giờ; tối đa 30 tin mỗi giờ.
 *  - Khi nhân viên trả lời tay (Messenger gửi sự kiện echo) hoặc khi bot chuyển người, bot im lặng 30 phút ở luồng đó.
 *  - Tin báo Telegram không kèm số điện thoại, email; chỉ kèm câu hỏi (đã qua kiểm tra) và mã luồng rút gọn.
 *  - Không có khóa nào trong mã: tất cả là secret của Worker.
 */

const HOTLINE = "0947 686 668";
const THREAD = Object.freeze({ HISTORY_TURNS: 6, TTL_MS: 30 * 60 * 1000, KEEP_MS: 2 * 60 * 60 * 1000, PAUSE_MS: 30 * 60 * 1000, LIMIT: 30, WINDOW_MS: 60 * 60 * 1000 });
const GRAPH = "https://graph.facebook.com/v21.0/me/messages";
const ZALO_SEND = "https://openapi.zalo.me/v3.0/oa/message/cs";
const ZALO_TOKEN = "https://oauth.zaloapp.com/v4/oa/access_token";
const TELEGRAM = "https://api.telegram.org";
const MAX_WEBHOOK_BYTES = 64 * 1024;
const NET_TIMEOUT_MS = 10_000;

const DISCLOSURE = "Em là trợ lý AI của VinaKIN DOOR.";
const REPLY_PII = `Dạ, em đã ghi nhận và báo tư vấn viên của VinaKIN liên hệ anh/chị. Em là trợ lý AI nên không lưu số điện thoại hay email trong cuộc trò chuyện này ạ. Anh/chị vui lòng chờ tư vấn viên hoặc gọi Hotline ${HOTLINE} ạ.`;
const REPLY_HUMAN = `Dạ, em đã báo tư vấn viên của VinaKIN. Anh/chị vui lòng chờ trong giây lát hoặc gọi Hotline ${HOTLINE} ạ.`;
const REPLY_MEDIA = `Dạ, em chỉ đọc được tin nhắn chữ ạ. Anh/chị gõ câu hỏi giúp em, hoặc gọi Hotline ${HOTLINE} để được hỗ trợ ạ.`;
const WANT_HUMAN = /(tư vấn viên|nhân viên|người thật|gặp người|nói chuyện với người|gọi lại cho|liên hệ lại)/iu;

const json = (status, body, extra = {}) =>
  new Response(JSON.stringify(body), { status, headers: { "Content-Type": "application/json; charset=utf-8", "Cache-Control": "no-store", ...extra } });

// ───────────────────────── công tắc và nguồn web ─────────────────────────

export function enabledChannels(env) {
  return new Set(String(env.CHANNELS_ENABLED || "").split(",").map((s) => s.trim().toLowerCase()).filter(Boolean));
}

/** Các website được gọi /chat từ trình duyệt chỉ khi công tắc "web" bật. */
export function widgetOrigins(env) {
  if (!enabledChannels(env).has("web")) return [];
  return String(env.WIDGET_SITES || "").split(",").map((s) => s.trim().replace(/\/+$/, "")).filter(Boolean);
}

// ───────────────────────── mật mã ─────────────────────────

const hex = (buf) => [...new Uint8Array(buf)].map((b) => b.toString(16).padStart(2, "0")).join("");
const enc = (s) => new TextEncoder().encode(s);

async function sha256(s) {
  return hex(await crypto.subtle.digest("SHA-256", enc(s)));
}

async function hmacSha256(key, data) {
  const k = await crypto.subtle.importKey("raw", enc(key), { name: "HMAC", hash: "SHA-256" }, false, ["sign"]);
  return hex(await crypto.subtle.sign("HMAC", k, enc(data)));
}

/** So sánh không lộ độ dài khớp. */
function safeEqual(a, b) {
  const x = enc(String(a)), y = enc(String(b));
  let d = x.length ^ y.length;
  for (let i = 0; i < Math.max(x.length, y.length); i++) d |= (x[i] ?? 0) ^ (y[i] ?? 0);
  return d === 0;
}

const secret = (v) => String(v || "").trim();

// ───────────────────────── trạng thái (Durable Object) ─────────────────────────

/**
 * Một lớp, ba vai trò theo tên: luồng chat của từng người ("thread:..."), nhật ký câu chưa trả lời ("log") và kho token Zalo ("zalo-token").
 * Chỉ luồng chat đặt báo thức xóa dữ liệu (2 giờ sau tin cuối); nhật ký và token giữ lâu.
 */
export class ChannelState {
  constructor(state) {
    this.state = state;
  }

  async fetch(request) {
    const op = await request.json();
    const st = this.state.storage;
    const now = Date.now();
    switch (op.op) {
      case "turn": {
        const rec = (await st.get("t")) || { hist: [], greeted: false, humanUntil: 0, last: 0, w: { start: now, count: 0 } };
        if (now >= rec.w.start + THREAD.WINDOW_MS) rec.w = { start: now, count: 0 };
        if (rec.last && now - rec.last > THREAD.TTL_MS) rec.hist = [];
        const paused = now < rec.humanUntil;
        const ok = rec.w.count < THREAD.LIMIT;
        if (ok && !paused) rec.w.count += 1;
        const first = !rec.greeted;
        rec.last = now;
        await st.put("t", rec);
        await st.setAlarm(now + THREAD.KEEP_MS);
        return json(200, { paused, ok, first, history: rec.hist });
      }
      case "reply": {
        const rec = (await st.get("t")) || { hist: [], greeted: false, humanUntil: 0, last: now, w: { start: now, count: 0 } };
        rec.hist = [...rec.hist, { role: "user", content: String(op.q || "").slice(0, 500) }, { role: "assistant", content: String(op.a || "").slice(0, 500) }].slice(-THREAD.HISTORY_TURNS);
        rec.greeted = true;
        rec.last = now;
        await st.put("t", rec);
        await st.setAlarm(now + THREAD.KEEP_MS);
        return json(200, { ok: true });
      }
      case "pause": {
        const rec = (await st.get("t")) || { hist: [], greeted: true, humanUntil: 0, last: now, w: { start: now, count: 0 } };
        rec.humanUntil = now + (Number(op.ms) > 0 ? Number(op.ms) : THREAD.PAUSE_MS);
        rec.greeted = true;
        await st.put("t", rec);
        await st.setAlarm(now + THREAD.KEEP_MS);
        return json(200, { ok: true });
      }
      case "log_add": {
        const list = (await st.get("log")) || [];
        const q = String(op.q || "").slice(0, 300);
        if (!list.slice(0, 20).some((x) => x.q === q && x.ch === op.ch)) list.unshift({ q, ch: String(op.ch || ""), at: new Date(now).toISOString(), thread: String(op.thread || "") });
        await st.put("log", list.slice(0, 200));
        return json(200, { ok: true });
      }
      case "log_list":
        return json(200, { rows: (await st.get("log")) || [] });
      case "zalo_get":
        return json(200, (await st.get("zalo")) || {});
      case "zalo_put":
        await st.put("zalo", { access: String(op.access || ""), refresh: String(op.refresh || ""), at: now });
        return json(200, { ok: true });
      default:
        return json(400, { ok: false });
    }
  }

  async alarm() {
    await this.state.storage.deleteAll();
  }
}

async function stateOp(env, name, payload) {
  if (!env.CHANNEL_STATE) throw new Error("no-state");
  const id = env.CHANNEL_STATE.idFromName(name);
  const r = await env.CHANNEL_STATE.get(id).fetch("https://channel-state/op", { method: "POST", body: JSON.stringify(payload) });
  return r.json();
}
const threadName = async (channel, senderId) => `thread:${channel}:${await sha256(`${channel}:${senderId}`)}`;
const shortId = async (channel, senderId) => (await sha256(`${channel}:${senderId}`)).slice(0, 6);

// ───────────────────────── gọi ra ngoài ─────────────────────────

async function postJson(url, headers, body, form = false) {
  return fetch(url, {
    method: "POST",
    headers: { ...(form ? { "Content-Type": "application/x-www-form-urlencoded" } : { "Content-Type": "application/json" }), ...headers },
    body: form ? new URLSearchParams(body).toString() : JSON.stringify(body),
    signal: AbortSignal.timeout(NET_TIMEOUT_MS),
  });
}

/** Báo Telegram. Không ném lỗi. Không kèm số điện thoại, email. */
async function notifyTelegram(env, text) {
  const token = secret(env.TELEGRAM_BOT_TOKEN), chat = secret(env.TELEGRAM_CHAT_ID);
  if (!token || !chat) return false;
  try {
    const r = await postJson(`${TELEGRAM}/bot${token}/sendMessage`, {}, { chat_id: chat, text: String(text).slice(0, 700), disable_web_page_preview: true });
    return r.ok;
  } catch {
    return false;
  }
}

async function sendMessenger(env, psid, text) {
  const tok = secret(env.PAGE_ACCESS_TOKEN);
  if (!tok) return false;
  try {
    const r = await postJson(GRAPH, { Authorization: `Bearer ${tok}` }, { recipient: { id: psid }, messaging_type: "RESPONSE", message: { text: String(text).slice(0, 1900) } });
    return r.ok;
  } catch {
    return false;
  }
}

async function zaloTokens(env) {
  let t = {};
  try {
    t = await stateOp(env, "zalo-token", { op: "zalo_get" });
  } catch {}
  return { access: t.access || secret(env.ZALO_ACCESS_TOKEN), refresh: t.refresh || secret(env.ZALO_REFRESH_TOKEN) };
}

async function zaloRefresh(env, refresh) {
  const appId = secret(env.ZALO_APP_ID), appSecret = secret(env.ZALO_APP_SECRET);
  if (!appId || !appSecret || !refresh) return null;
  try {
    const r = await postJson(ZALO_TOKEN, { secret_key: appSecret }, { refresh_token: refresh, app_id: appId, grant_type: "refresh_token" }, true);
    const j = await r.json();
    if (!j.access_token) return null;
    const next = { access: String(j.access_token), refresh: String(j.refresh_token || refresh) };
    try {
      await stateOp(env, "zalo-token", { op: "zalo_put", ...next });
    } catch {}
    return next;
  } catch {
    return null;
  }
}

async function sendZalo(env, userId, text) {
  const body = { recipient: { user_id: userId }, message: { text: String(text).slice(0, 1900) } };
  const attempt = async (access) => {
    try {
      const r = await postJson(ZALO_SEND, { access_token: access }, body);
      const j = await r.json().catch(() => ({}));
      return { ok: r.ok && (j.error === 0 || j.error === undefined), code: j.error };
    } catch {
      return { ok: false };
    }
  };
  let t = await zaloTokens(env);
  if (!t.access && !t.refresh) return false;
  let r = t.access ? await attempt(t.access) : { ok: false, code: -216 };
  if (!r.ok && (r.code === -216 || r.code === -124 || !t.access)) {
    const n = await zaloRefresh(env, t.refresh);
    if (n) r = await attempt(n.access);
  }
  return r.ok;
}

// ───────────────────────── hội thoại chung cho mọi kênh ─────────────────────────

/** Xử lý một tin chữ của khách. send(text) gửi trả lời lên kênh. Trả về chuỗi mô tả kết quả (để kiểm thử và nhật ký). */
async function converse(env, deps, { channel, senderId, text, send }) {
  const name = await threadName(channel, senderId);
  const short = await shortId(channel, senderId);
  const t = await stateOp(env, name, { op: "turn" });
  if (t.paused) return "paused";
  if (!t.ok) return "rate";

  let reply, handoff = false, note = "", logQ = "", save = true;
  if (deps.hasPII(text)) {
    reply = REPLY_PII; handoff = true; note = "khách để lại thông tin liên hệ (nội dung tin không được lưu)"; save = false;
  } else if (WANT_HUMAN.test(text)) {
    reply = REPLY_HUMAN; handoff = true; note = "khách muốn gặp tư vấn viên"; logQ = text; save = false;
  } else {
    const r = await deps.answerText(env, text, t.history);
    if (!r.ok || r.filtered) {
      reply = deps.fallbackReply; handoff = true; note = "bot chưa trả lời được (giá, bảo hành, ngoài catalog hoặc lỗi AI)"; logQ = text; save = false;
    } else reply = r.text;
  }
  const out = t.first ? `${DISCLOSURE}\n${reply}` : reply;
  const sent = await send(out);
  if (!sent) return "send-failed";
  if (save) await stateOp(env, name, { op: "reply", q: text, a: reply });
  if (handoff) {
    await stateOp(env, name, { op: "pause" });
    if (logQ) await stateOp(env, "log", { op: "log_add", q: logQ, ch: channel, thread: short });
    await notifyTelegram(env, `Chatbot ${channel}: ${note}. Mã luồng ${short}.${logQ ? `\nCâu hỏi: ${logQ.slice(0, 160)}` : ""}\nVào hộp thư ${channel} để trả lời (bot đã dừng 30 phút ở luồng này).`);
  }
  return handoff ? "handoff" : "answered";
}

// ───────────────────────── Messenger ─────────────────────────

async function handleMessenger(request, env, ctx, deps, url) {
  if (request.method === "GET") {
    const vt = secret(env.MESSENGER_VERIFY_TOKEN);
    if (!vt) return json(503, { ok: false, error: "Chưa cấu hình." });
    const ok = url.searchParams.get("hub.mode") === "subscribe" && safeEqual(url.searchParams.get("hub.verify_token") || "", vt);
    return ok ? new Response(url.searchParams.get("hub.challenge") || "", { status: 200, headers: { "Content-Type": "text/plain" } }) : json(403, { ok: false });
  }
  if (request.method !== "POST") return json(405, { ok: false }, { Allow: "GET, POST" });
  const appSecret = secret(env.META_APP_SECRET);
  if (!appSecret) return json(503, { ok: false, error: "Chưa cấu hình." });
  const raw = await deps.readLimited(request, MAX_WEBHOOK_BYTES);
  if (raw.tooLarge) return json(413, { ok: false });
  const sig = (request.headers.get("X-Hub-Signature-256") || "").replace(/^sha256=/i, "");
  if (!sig || !safeEqual(sig, await hmacSha256(appSecret, raw.text))) return json(401, { ok: false, error: "Sai chữ ký." });
  let body;
  try {
    body = JSON.parse(raw.text);
  } catch {
    return json(400, { ok: false });
  }
  const events = [];
  for (const e of Array.isArray(body.entry) ? body.entry : []) for (const m of Array.isArray(e.messaging) ? e.messaging : []) events.push(m);
  const work = (async () => {
    const on = enabledChannels(env).has("messenger");
    for (const ev of events.slice(0, 20)) {
      try {
        // Tin do Trang gửi (echo): nhân viên trả lời tay thì bot dừng 30 phút. Tin do chính ứng dụng này gửi (cùng app_id) thì bỏ qua.
        if (ev.message && ev.message.is_echo) {
          const rid = ev.recipient && ev.recipient.id;
          const mine = secret(env.META_APP_ID) && String(ev.message.app_id) === secret(env.META_APP_ID);
          if (rid && !mine) await stateOp(env, await threadName("messenger", rid), { op: "pause" });
          continue;
        }
        if (!on || !ev.sender || !ev.sender.id || !ev.message) continue;
        const psid = String(ev.sender.id);
        const text = typeof ev.message.text === "string" ? ev.message.text.replace(/[ \t]+/g, " ").trim().slice(0, 500) : "";
        if (!text) {
          await sendMessenger(env, psid, REPLY_MEDIA);
          continue;
        }
        await converse(env, deps, { channel: "messenger", senderId: psid, text, send: (t) => sendMessenger(env, psid, t) });
      } catch {
        // một sự kiện lỗi không làm hỏng các sự kiện còn lại; không ghi nội dung tin
      }
    }
  })();
  ctx && ctx.waitUntil ? ctx.waitUntil(work) : await work;
  return new Response("EVENT_RECEIVED", { status: 200, headers: { "Content-Type": "text/plain" } });
}

// ───────────────────────── Zalo OA ─────────────────────────

async function handleZalo(request, env, ctx, deps) {
  if (request.method !== "POST") return json(405, { ok: false }, { Allow: "POST" });
  const appId = secret(env.ZALO_APP_ID), oaSecret = secret(env.ZALO_OA_SECRET);
  if (!appId || !oaSecret) return json(503, { ok: false, error: "Chưa cấu hình." });
  const raw = await deps.readLimited(request, MAX_WEBHOOK_BYTES);
  if (raw.tooLarge) return json(413, { ok: false });
  let body;
  try {
    body = JSON.parse(raw.text);
  } catch {
    return json(400, { ok: false });
  }
  // Chữ ký Zalo theo tài liệu: sha256(app_id + nội dung gốc + timestamp + khóa bí mật của OA). CHƯA kiểm với Zalo thật (21/11/2026).
  const got = (request.headers.get("X-ZEvent-Signature") || "").replace(/^mac=/i, "").trim().toLowerCase();
  const want = await sha256(`${appId}${raw.text}${body.timestamp ?? ""}${oaSecret}`);
  if (!got || !safeEqual(got, want)) return json(401, { ok: false, error: "Sai chữ ký." });
  const work = (async () => {
    try {
      if (!enabledChannels(env).has("zalo")) return;
      if (body.event_name !== "user_send_text") return;
      const uid = body.sender && body.sender.id ? String(body.sender.id) : "";
      const text = body.message && typeof body.message.text === "string" ? body.message.text.replace(/[ \t]+/g, " ").trim().slice(0, 500) : "";
      if (!uid || !text) return;
      await converse(env, deps, { channel: "zalo", senderId: uid, text, send: (t) => sendZalo(env, uid, t) });
    } catch {
      // không ghi nội dung tin
    }
  })();
  ctx && ctx.waitUntil ? ctx.waitUntil(work) : await work;
  return json(200, { ok: true });
}

// ───────────────────────── widget web ─────────────────────────

const WIDGET_JS = `(function(){
if(window.__vkTuVan)return;window.__vkTuVan=1;
var BASE="__BASE__",HOT="0947 686 668",MSG="https://m.me/650951221675939",MAX=500,H=[];
var PH=/(?<!\\d)(?:\\+?84|0)[\\s.\\-]?\\d{2,3}[\\s.\\-]?\\d{3}[\\s.\\-]?\\d{3,4}(?!\\d)/,EM=/[\\w.+\\-]+@[\\w\\-]+\\.[\\w.\\-]+/;
var host=document.createElement("div");host.style.cssText="position:fixed;right:20px;bottom:20px;z-index:2147483000";
var r=host.attachShadow({mode:"open"});
r.innerHTML='<style>*{box-sizing:border-box;font:14px/1.45 Arial,Helvetica,sans-serif}button{cursor:pointer}.b{display:flex;gap:8px;align-items:center;height:44px;padding:0 16px;border-radius:22px;border:1px solid #96BEFF;background:#10296A;color:#fff}.p{display:none;flex-direction:column;width:340px;max-width:calc(100vw - 32px);height:460px;max-height:calc(100vh - 100px);border-radius:14px;border:1px solid #96BEFF;background:#0A2260;color:#EEF4FF;overflow:hidden;box-shadow:0 20px 50px rgba(0,10,50,.5)}.o .p{display:flex}.o .b{display:none}.h{display:flex;align-items:center;padding:10px 12px;background:#10296A}.h b{flex:1}.x{background:none;border:0;color:#fff;font-size:20px}.m{flex:1;overflow:auto;padding:12px;display:flex;flex-direction:column;gap:8px}.g{max-width:86%;padding:8px 12px;border-radius:12px;white-space:pre-wrap;word-break:break-word}.u{align-self:flex-end;background:#B81C35}.a{align-self:flex-start;background:#10296A;border:1px solid #2a4a96}.e{align-self:flex-start;background:#4a1f2b}.g small{display:block;margin-top:4px;font-size:11px;color:#B4C8EA}.n{padding:6px 12px;font-size:12px;color:#B4C8EA;border-top:1px solid #2a4a96}.n a{color:#C8A96A}form{display:flex;gap:8px;padding:10px;background:#10296A}textarea{flex:1;height:40px;resize:none;border-radius:10px;border:1px solid #2a4a96;background:#0A2260;color:#fff;padding:9px}form button{width:60px;border:0;border-radius:10px;background:#B81C35;color:#fff;font-weight:700}</style><div id="w"><div class="p" role="dialog" aria-label="Trợ lý AI VinaKIN"><div class="h"><b>Trợ lý AI VinaKIN</b><button class="x" aria-label="Đóng">&times;</button></div><div class="m" aria-live="polite"></div><div class="n">Trợ lý AI, chỉ mang tính tham khảo, không báo giá. Đừng nhập số điện thoại hay email. <a href="'+MSG+'" target="_blank" rel="noopener">Nhắn Messenger</a> · <a href="tel:'+HOT.replace(/ /g,"")+'">Gọi '+HOT+'</a></div><form><textarea maxlength="500" placeholder="Nhập câu hỏi" aria-label="Câu hỏi"></textarea><button type="submit">Gửi</button></form></div><button class="b" aria-label="Mở trợ lý AI">Hỏi trợ lý AI</button></div>';
document.body.appendChild(host);
var w=r.getElementById("w"),M=r.querySelector(".m"),T=r.querySelector("textarea"),S=r.querySelector("form button"),busy=false;
function add(c,t,n){var d=document.createElement("div");d.className="g "+c;d.textContent=t;if(n){var s=document.createElement("small");s.textContent=n;d.appendChild(s)}M.appendChild(d);M.scrollTop=M.scrollHeight;return d}
function open(o){w.className=o?"o":"";if(o){if(!M.children.length)add("a","Xin chào anh/chị, em là trợ lý AI của VinaKIN DOOR. Anh/chị cần hỗ trợ điều gì ạ?","Trả lời bởi AI");T.focus()}}
r.querySelector(".b").onclick=function(){open(true)};r.querySelector(".x").onclick=function(){open(false)};
T.onkeydown=function(e){if(e.key==="Enter"&&!e.shiftKey){e.preventDefault();r.querySelector("form").requestSubmit()}};
r.querySelector("form").onsubmit=function(e){e.preventDefault();if(busy)return;var t=T.value.replace(/\\s+/g," ").trim();if(!t)return;
if([...t].length>MAX){add("e","Tin nhắn quá dài (tối đa "+MAX+" ký tự).");return}
var all=(t+" "+H.map(function(x){return x.content}).join(" ")).split(HOT).join("");
if(PH.test(all)||EM.test(all)){add("e","Vui lòng không nhập số điện thoại hoặc email trong khung chat này. Tư vấn viên sẽ liên hệ khi anh/chị nhắn Messenger.");return}
add("u",t);T.value="";busy=true;S.disabled=true;var wt=add("a","Đang soạn câu trả lời...");
fetch(BASE+"/chat",{method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify({message:t,provider:"gemini",history:H.slice(-6)}),credentials:"omit"})
.then(function(x){return x.json().catch(function(){return{}}).then(function(j){return{x:x,j:j}})})
.then(function(o){wt.remove();if(o.x.ok&&o.j.ok&&o.j.reply){add("a",o.j.reply,"Trả lời bởi AI");H.push({role:"user",content:t},{role:"assistant",content:o.j.reply});H=H.slice(-6)}
else add("e",o.x.status===429?"Anh/chị đã dùng hết lượt hỏi trong giờ này, vui lòng thử lại sau hoặc gọi Hotline "+HOT+".":"Trợ lý AI đang bận. Anh/chị gọi Hotline "+HOT+" giúp em ạ.")})
.catch(function(){wt.remove();add("e","Không nối được trợ lý AI. Anh/chị gọi Hotline "+HOT+" giúp em ạ.")})
.then(function(){busy=false;S.disabled=false;T.focus()})};
})();`;

function widgetResponse(request, env) {
  if (!enabledChannels(env).has("web")) return json(404, { ok: false, error: "Chưa bật." });
  const base = new URL(request.url).origin;
  return new Response(WIDGET_JS.replace("__BASE__", base), {
    status: 200,
    headers: { "Content-Type": "application/javascript; charset=utf-8", "Cache-Control": "public, max-age=300", "Access-Control-Allow-Origin": "*", "X-Content-Type-Options": "nosniff" },
  });
}

// ───────────────────────── điểm vào của mô-đun ─────────────────────────

/** Trả Response nếu đường dẫn thuộc mô-đun này, ngược lại trả null để index.js xử lý tiếp. */
export async function handleChannel(request, env, ctx, deps) {
  const url = new URL(request.url);
  switch (url.pathname) {
    case "/health": {
      if (request.method !== "GET") return json(405, { ok: false });
      const on = enabledChannels(env);
      return json(200, {
        ok: true,
        enabled: [...on],
        configured: {
          messenger: !!(secret(env.PAGE_ACCESS_TOKEN) && secret(env.META_APP_SECRET) && secret(env.MESSENGER_VERIFY_TOKEN)),
          zalo: !!(secret(env.ZALO_APP_ID) && secret(env.ZALO_OA_SECRET) && (secret(env.ZALO_ACCESS_TOKEN) || secret(env.ZALO_REFRESH_TOKEN))),
          telegram: !!(secret(env.TELEGRAM_BOT_TOKEN) && secret(env.TELEGRAM_CHAT_ID)),
        },
      });
    }
    case "/widget.js":
      return request.method === "GET" ? widgetResponse(request, env) : json(405, { ok: false });
    case "/webhook/messenger":
      return handleMessenger(request, env, ctx, deps, url);
    case "/webhook/zalo":
      return handleZalo(request, env, ctx, deps);
    case "/admin/unanswered": {
      const tok = secret(env.ADMIN_TOKEN);
      if (!tok) return json(404, { ok: false });
      const got = (request.headers.get("Authorization") || "").replace(/^Bearer\s+/i, "");
      if (!got || !safeEqual(got, tok)) return json(401, { ok: false });
      try {
        return json(200, { ok: true, ...(await stateOp(env, "log", { op: "log_list" })) });
      } catch {
        return json(503, { ok: false });
      }
    }
    default:
      return null;
  }
}
