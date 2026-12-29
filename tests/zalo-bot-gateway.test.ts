import test from "node:test";
import assert from "node:assert/strict";
import {
  createBotGateway,
  receiveBotText,
  type BotInbound,
  type BotRoute,
} from "../integration/zalo/bot-gateway";

const route: BotRoute = {
  tenant: "tenant-demo",
  botAccount: "bot-demo",
  chatId: "group.demo",
  chatType: "GROUP",
  activeConsent: true,
  projectIds: ["CT-DEMO"],
};
const body = {
  event_name: "message.text.received",
  message: {
    message_id: "message-demo",
    date: 100000,
    message_type: "CHAT_TEXT",
    from: { id: "sender-demo", is_bot: false },
    chat: { id: "group.demo", chat_type: "GROUP" },
    text: "Yêu cầu mẫu",
  },
};
const secret = "secret-demo-123";
function fixture() {
  const seen = new Map<string, BotInbound>();
  const inbox = {
    async findRoute(bot: string, chat: string) {
      return bot === route.botAccount && chat === route.chatId
        ? route
        : undefined;
    },
    async insertOnce(event: BotInbound) {
      if (seen.has(event.key)) return false;
      seen.set(event.key, event);
      return true;
    },
  };
  return { seen, inbox };
}
test("Xác thực trước khi tra cứu, nhóm phải được cho phép riêng", async () => {
  const f = fixture();
  const input = {
    header: secret,
    secret,
    botAccount: route.botAccount,
    body,
    inbox: f.inbox,
    allowGroupBeta: true,
  };
  assert.equal(
    await receiveBotText({ ...input, header: "wrong" }),
    "UNAUTHORIZED",
  );
  assert.equal(
    await receiveBotText({ ...input, allowGroupBeta: false }),
    "IGNORED",
  );
  assert.equal(f.seen.size, 0);
});
test("Chỉ nhận hội thoại được cấp quyền và lưu một lần theo mã tin", async () => {
  const f = fixture();
  const input = {
    header: secret,
    secret,
    botAccount: route.botAccount,
    body,
    inbox: f.inbox,
    allowGroupBeta: true,
  };
  assert.equal(
    await receiveBotText({ ...input, botAccount: "other" }),
    "IGNORED",
  );
  assert.equal(await receiveBotText(input), "ACCEPTED");
  assert.equal(await receiveBotText(input), "DUPLICATE");
  assert.equal(f.seen.size, 1);
  assert.deepEqual([...f.seen.values()][0].projectIds, ["CT-DEMO"]);
});
test("Bỏ qua sự kiện không hỗ trợ và tin do Bot gửi, từ chối dữ liệu lỗi", async () => {
  const f = fixture();
  const input = {
    header: secret,
    secret,
    botAccount: route.botAccount,
    body,
    inbox: f.inbox,
    allowGroupBeta: true,
  };
  assert.equal(
    await receiveBotText({
      ...input,
      body: { event_name: "message.unsupported.received" },
    }),
    "IGNORED",
  );
  assert.equal(
    await receiveBotText({
      ...input,
      body: {
        ...body,
        message: { ...body.message, from: { id: "bot-demo", is_bot: true } },
      },
    }),
    "IGNORED",
  );
  assert.equal(
    await receiveBotText({ ...input, body: { ...body, message: {} } }),
    "INVALID",
  );
});
test("Bot tắt mặc định, chỉ đọc thông tin tài khoản đã xác minh", async () => {
  let calls = 0;
  const fetcher: typeof fetch = async () => {
    calls++;
    return Response.json({
      ok: true,
      result: {
        id: "bot-demo",
        account_name: "Bot Demo",
        can_join_groups: false,
      },
    });
  };
  const off = createBotGateway({
    token: "test-token",
    botAccount: route.botAccount,
    enabled: false,
    fetcher,
  });
  await assert.rejects(off.getIdentity(), /BOT_DISABLED/);
  assert.equal(calls, 0);
  const on = createBotGateway({
    token: "test-token",
    botAccount: route.botAccount,
    enabled: true,
    fetcher,
  });
  assert.equal((await on.getIdentity()).canJoinGroups, false);
});
test("Chỉ gửi khi người duyệt khác người soạn, đúng hội thoại và có biên nhận", async () => {
  const calls: unknown[] = [];
  const fetcher: typeof fetch = async (_url, init) => {
    calls.push(JSON.parse(String(init?.body)));
    return Response.json({
      ok: true,
      result: { message_id: "provider-demo", date: 123 },
    });
  };
  const api = createBotGateway({
    token: "test-token",
    botAccount: route.botAccount,
    enabled: true,
    allowGroupBeta: true,
    fetcher,
  });
  const reply = {
    tenant: route.tenant,
    botAccount: route.botAccount,
    chatId: route.chatId,
    text: "Trả lời mẫu",
    draftedBy: "NV-DEMO",
    approvedBy: "QL-DEMO",
    state: "approved" as const,
    consent: true,
  };
  await assert.rejects(
    api.sendApprovedText({ ...reply, approvedBy: reply.draftedBy }, route),
    /BOT_SEND_NOT_APPROVED/,
  );
  await assert.rejects(
    api.sendApprovedText({ ...reply, chatId: "other" }, route),
    /BOT_SEND_NOT_APPROVED/,
  );
  assert.equal(calls.length, 0);
  assert.equal(
    (await api.sendApprovedText(reply, route)).providerMessageId,
    "provider-demo",
  );
  assert.deepEqual(calls, [{ chat_id: route.chatId, text: "Trả lời mẫu" }]);
});
test("Lỗi mạng không lộ bí mật và không tự thử lại", async () => {
  let calls = 0;
  const fetcher: typeof fetch = async () => {
    calls++;
    throw Error("token-sensitive");
  };
  const api = createBotGateway({
    token: "test-token",
    botAccount: route.botAccount,
    enabled: true,
    fetcher,
  });
  await assert.rejects(api.getIdentity(), /^Error: BOT_NETWORK_ERROR$/);
  assert.equal(calls, 1);
});
test("Chặn gửi nhóm khi chưa được phép", async () => {
  let calls = 0;
  const fetcher: typeof fetch = async () => {
    calls++;
    return Response.json({
      ok: true,
      result: { message_id: "provider-demo", date: 123 },
    });
  };
  const api = createBotGateway({
    token: "test-token",
    botAccount: route.botAccount,
    enabled: true,
    fetcher,
  });
  await assert.rejects(
    api.sendApprovedText(
      {
        tenant: route.tenant,
        botAccount: route.botAccount,
        chatId: route.chatId,
        text: "Mẫu",
        draftedBy: "NV-DEMO",
        approvedBy: "QL-DEMO",
        state: "approved",
        consent: true,
      },
      route,
    ),
    /BOT_GROUP_BETA_DISABLED/,
  );
  assert.equal(calls, 0);
});
