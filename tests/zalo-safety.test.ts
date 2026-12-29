import assert from "node:assert/strict";
import test from "node:test";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { ZaloChannelPanel } from "../components/chat/ZaloChannelPanel";
import {
  samples,
  suggestOrder,
  addDraft,
} from "../lib/group/zalo-care-preview";
import {
  createBotGateway,
  receiveBotText,
  type BotRoute,
} from "../integration/zalo/bot-gateway";

test("Chế độ thật không hiện khách, thao tác thử hay ô nhập khóa", () => {
  const html = renderToStaticMarkup(
    createElement(ZaloChannelPanel, { live: true, close() {} }),
  );
  assert.match(html, /Hộp thư Zalo chưa khả dụng/);
  assert.doesNotMatch(
    html,
    /Khách hàng mẫu|Vai trò thử|<input|<textarea|Lập nháp/,
  );
});

test("Nhận đúng số lượng cuối câu, từ chối số lẻ, mã trùng hoặc nhiều mã", () => {
  const t = samples()[1];
  assert.deepEqual(suggestOrder(t, "employee")?.order, {
    sku: "GE-MAU",
    qty: 2,
    state: "suggested",
  });
  for (const text of [
    "GE-MAU x 0",
    "GE-MAU x 12.5",
    "GE-MAU x 2,5",
    "GE-MAU x 12000",
    "GE-MAU x 2abc",
    "GE-MAU x 2 và GE-MAU x 4",
    "RO-MAU x 3 GE-MAU x 2",
  ]) {
    assert.equal(suggestOrder({ ...t, incoming: [text] }, "employee"), null);
  }
  assert.equal(suggestOrder(t, "manager"), null);
  assert.equal(addDraft(t, "employee", "r", "  "), null);
  assert.equal(addDraft(t, "employee", "r", "a".repeat(2001)), null);
  const draft = addDraft(t, "employee", "r", "a".repeat(2000))!;
  assert.equal(addDraft(draft, "employee", "r", "mẫu"), null);
});

const route: BotRoute = {
  tenant: "sample",
  botAccount: "bot-demo",
  chatId: "chat-demo",
  chatType: "PRIVATE",
  activeConsent: true,
  projectIds: [],
};
const reply = {
  tenant: route.tenant,
  botAccount: route.botAccount,
  chatId: route.chatId,
  text: "Mẫu",
  draftedBy: "NV",
  approvedBy: "QL",
  state: "approved" as const,
  consent: true,
};
test("Chặn thiếu cấu hình, sai tài khoản, rút đồng ý trước mọi yêu cầu gửi", async () => {
  let calls = 0;
  const fetcher: typeof fetch = async () => {
    calls++;
    return Response.json({});
  };
  const config = {
    token: "sample-only",
    botAccount: route.botAccount,
    enabled: true,
    fetcher,
  };
  await assert.rejects(
    createBotGateway({ ...config, token: "" }).getIdentity(),
    /BOT_(DISABLED|TOKEN_INVALID)/,
  );
  await assert.rejects(
    createBotGateway({ ...config, botAccount: "" }).getIdentity(),
    /BOT_DISABLED/,
  );
  const bot = createBotGateway(config);
  await assert.rejects(
    bot.sendApprovedText({ ...reply, consent: false }, route),
    /NOT_APPROVED/,
  );
  await assert.rejects(
    bot.sendApprovedText(reply, { ...route, activeConsent: false }),
    /NOT_APPROVED/,
  );
  await assert.rejects(
    bot.sendApprovedText({ ...reply, tenant: "other" }, route),
    /NOT_APPROVED/,
  );
  await assert.rejects(
    bot.sendApprovedText({ ...reply, text: "x".repeat(2001) }, route),
    /NOT_APPROVED/,
  );
  assert.equal(calls, 0);
});

test("Hai thông báo cùng mã chỉ lưu một lần, lỗi ghi không báo thành công", async () => {
  const seen = new Set<string>();
  const input = {
    header: "demo-only",
    secret: "demo-only",
    botAccount: route.botAccount,
    allowGroupBeta: false,
    body: {
      event_name: "message.text.received",
      message: {
        message_id: "demo",
        date: 10000,
        message_type: "CHAT_TEXT",
        from: { id: "sample", is_bot: false },
        chat: { id: route.chatId, chat_type: "PRIVATE" },
        text: "Mẫu",
      },
    },
    inbox: {
      async findRoute() {
        return route;
      },
      async insertOnce({ key }: { key: string }) {
        if (seen.has(key)) return false;
        seen.add(key);
        return true;
      },
    },
  };
  assert.deepEqual(
    (await Promise.all([receiveBotText(input), receiveBotText(input)])).sort(),
    ["ACCEPTED", "DUPLICATE"],
  );
  await assert.rejects(
    receiveBotText({
      ...input,
      inbox: {
        ...input.inbox,
        async insertOnce() {
          throw Error("lỗi lưu thử");
        },
      },
    }),
    /lỗi lưu thử/,
  );
  assert.equal(
    await receiveBotText({
      ...input,
      inbox: {
        ...input.inbox,
        async findRoute() {
          return { ...route, activeConsent: false };
        },
      },
    }),
    "IGNORED",
  );
});

test("Lỗi 429, 500, nội dung dở dang hoặc mất kết nối không tự gửi lại", async () => {
  for (const response of [
    new Response(null, { status: 429 }),
    new Response(null, { status: 500 }),
    new Response("{"),
    null,
  ]) {
    let calls = 0;
    const bot = createBotGateway({
      token: "sample-only",
      botAccount: route.botAccount,
      enabled: true,
      fetcher: async () => {
        calls++;
        if (!response) throw new Error("sample-only");
        return response;
      },
    });
    await assert.rejects(
      bot.sendApprovedText(reply, route),
      /^Error: BOT_(PROVIDER_REJECTED|BAD_RESPONSE|NETWORK_ERROR)$/,
    );
    assert.equal(calls, 1);
  }
});
