import { createHash, timingSafeEqual } from "node:crypto";

// Official Zalo Bot API; NOT a personal-account transport. Server-only module.
// https://docs.zaloplatforms.com/docs/BOT/webhook
type ChatType = "PRIVATE" | "GROUP";
type JsonObject = Record<string, unknown>;
const object = (x: unknown): x is JsonObject =>
  !!x && typeof x === "object" && !Array.isArray(x);
const bounded = (x: unknown, max: number): x is string =>
  typeof x === "string" && x.length > 0 && x.length <= max;
const id = (x: unknown): x is string =>
  bounded(x, 200) && /^[a-zA-Z0-9_.:-]+$/.test(x);
const sameSecret = (a: unknown, b: string) =>
  typeof a === "string" &&
  typeof b === "string" &&
  !!b.trim() &&
  a.length <= 256 &&
  b.length >= 8 &&
  b.length <= 256 &&
  timingSafeEqual(
    createHash("sha256").update(a).digest(),
    createHash("sha256").update(b).digest(),
  );

export type BotRoute = {
  tenant: string;
  botAccount: string;
  chatId: string;
  chatType: ChatType;
  activeConsent: boolean;
  projectIds: readonly string[];
};
export type BotInbound = {
  key: string;
  channel: "zalo_bot";
  tenant: string;
  botAccount: string;
  chatId: string;
  chatType: ChatType;
  messageId: string;
  senderId: string;
  at: number;
  text: string;
  projectIds: readonly string[];
};
export type BotInbox = {
  findRoute: (
    botAccount: string,
    chatId: string,
  ) => Promise<BotRoute | undefined>;
  insertOnce: (event: BotInbound) => Promise<boolean>;
};
export type InboundResult =
  "UNAUTHORIZED" | "IGNORED" | "INVALID" | "DUPLICATE" | "ACCEPTED";

/** Caller must supply a server-derived account and secret; insertOnce MUST be atomic and durable. */
export async function receiveBotText(input: {
  header: unknown;
  secret: string;
  botAccount: string;
  body: unknown;
  inbox: BotInbox;
  allowGroupBeta: boolean;
}): Promise<InboundResult> {
  if (!sameSecret(input.header, input.secret)) return "UNAUTHORIZED";
  if (!id(input.botAccount) || !object(input.body)) return "INVALID";
  if (input.body.event_name !== "message.text.received") return "IGNORED";
  const m = input.body.message;
  if (
    !object(m) ||
    m.message_type !== "CHAT_TEXT" ||
    !id(m.message_id) ||
    !bounded(m.text, 6000) ||
    typeof m.date !== "number" ||
    !Number.isSafeInteger(m.date) ||
    m.date <= 0 ||
    !object(m.from) ||
    !object(m.chat) ||
    !id(m.from.id) ||
    !id(m.chat.id) ||
    typeof m.from.is_bot !== "boolean"
  )
    return "INVALID";
  if (m.from.is_bot) return "IGNORED";
  const type = m.chat.chat_type;
  if (type !== "PRIVATE" && type !== "GROUP") return "IGNORED";
  if (type === "GROUP" && input.allowGroupBeta !== true) return "IGNORED";
  const route = await input.inbox.findRoute(input.botAccount, m.chat.id);
  if (
    route?.activeConsent !== true ||
    route.botAccount !== input.botAccount ||
    route.chatId !== m.chat.id ||
    route.chatType !== type ||
    !id(route.tenant)
  )
    return "IGNORED";
  const key = createHash("sha256")
    .update(
      JSON.stringify([route.tenant, route.botAccount, m.chat.id, m.message_id]),
    )
    .digest("hex");
  const saved = await input.inbox.insertOnce({
    key,
    channel: "zalo_bot",
    tenant: route.tenant,
    botAccount: route.botAccount,
    chatId: m.chat.id,
    chatType: type,
    messageId: m.message_id,
    senderId: m.from.id,
    at: m.date,
    text: m.text,
    projectIds: [...route.projectIds],
  });
  return saved ? "ACCEPTED" : "DUPLICATE";
}

export type BotIdentity = {
  id: string;
  accountName: string;
  canJoinGroups: boolean;
};
export type BotApprovedReply = {
  tenant: string;
  botAccount: string;
  chatId: string;
  text: string;
  draftedBy: string;
  approvedBy: string;
  state: "approved";
  consent: boolean;
};
/** Resolve route & approval from authenticated server state before calling; never use raw browser claims. */
export function createBotGateway(config: {
  token: string;
  botAccount: string;
  enabled: boolean;
  allowGroupBeta?: boolean;
  fetcher: typeof fetch;
}) {
  async function post(
    method: "getMe" | "sendMessage",
    body: JsonObject,
  ): Promise<JsonObject> {
    if (config.enabled !== true || !id(config.botAccount) || !config.token)
      throw Error("BOT_DISABLED");
    if (!bounded(config.token, 512) || !/^[A-Za-z0-9_.:-]+$/.test(config.token))
      throw Error("BOT_TOKEN_INVALID");
    let res: Response;
    try {
      res = await config.fetcher(
        `https://bot-api.zaloplatforms.com/bot${config.token}/${method}`,
        {
          method: "POST",
          redirect: "error",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify(body),
          signal: AbortSignal.timeout(15000),
        },
      );
    } catch {
      throw Error("BOT_NETWORK_ERROR");
    }
    if (!res.ok) throw Error("BOT_PROVIDER_REJECTED");
    let payload: unknown;
    try {
      payload = await res.json();
    } catch {
      throw Error("BOT_BAD_RESPONSE");
    }
    if (!object(payload) || payload.ok !== true || !object(payload.result))
      throw Error("BOT_PROVIDER_REJECTED");
    return payload.result;
  }
  return {
    async getIdentity(): Promise<BotIdentity> {
      const r = await post("getMe", {});
      if (
        !id(r.id) ||
        r.id !== config.botAccount ||
        !bounded(r.account_name, 200) ||
        typeof r.can_join_groups !== "boolean"
      )
        throw Error("BOT_BAD_RESPONSE");
      return {
        id: r.id,
        accountName: r.account_name,
        canJoinGroups: r.can_join_groups,
      };
    },
    async sendApprovedText(
      reply: BotApprovedReply,
      route: BotRoute,
    ): Promise<{ providerMessageId: string; at: number }> {
      if (
        !id(route.tenant) ||
        (route.chatType !== "PRIVATE" && route.chatType !== "GROUP") ||
        route.activeConsent !== true ||
        reply.consent !== true ||
        reply.state !== "approved" ||
        !id(reply.draftedBy) ||
        !id(reply.approvedBy) ||
        reply.draftedBy === reply.approvedBy ||
        reply.tenant !== route.tenant ||
        reply.botAccount !== route.botAccount ||
        route.botAccount !== config.botAccount ||
        reply.chatId !== route.chatId ||
        !id(route.chatId) ||
        !bounded(reply.text.trim(), 2000)
      )
        throw Error("BOT_SEND_NOT_APPROVED");
      if (route.chatType === "GROUP" && config.allowGroupBeta !== true)
        throw Error("BOT_GROUP_BETA_DISABLED");
      // A durable outbox must claim a unique send intent before invoking this method.
      // No automatic retry: an ambiguous network failure might already have sent the message.
      const r = await post("sendMessage", {
        chat_id: route.chatId,
        text: reply.text.trim(),
      });
      if (
        !id(r.message_id) ||
        typeof r.date !== "number" ||
        !Number.isSafeInteger(r.date) ||
        r.date <= 0
      )
        throw Error("BOT_BAD_RESPONSE");
      return { providerMessageId: r.message_id, at: r.date };
    },
  };
}
