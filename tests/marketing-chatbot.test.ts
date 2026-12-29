import { test } from "node:test";
import assert from "node:assert/strict";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { registerHooks } from "node:module";
import { initial, clockStart } from "../scripts/marketing-v10/operations";
import {
  readArchive,
  archiveKey,
  intent,
  checkTemplate,
  channelName,
} from "../scripts/marketing-v10/chatbot";
import { chatbotExamples } from "../scripts/marketing-v10/chatbot-samples";

const old = {
  v: 2,
  order: ["b", "a", "b"],
  convs: Object.fromEntries(
    ["a", "b", "c"].map((id) => [
      id,
      {
        id,
        channel: "web",
        sandbox: true,
        info: { contact: "PRIVATE" },
        msgs: [{ r: "u", t: "Tư vấn", sid: "PRIVATE" }],
      },
    ]),
  ),
  templates: {
    hello: {
      key: "hello",
      title: "Chào",
      text: "Đã sửa",
      ver: 2,
      status: "duyet",
      hist: [{ ver: 1, text: "Bản trước" }],
    },
  },
  unanswered: [{ q: "Hỏi thêm" }],
  leads: [
    { channel: "web", sandbox: true, name: "Người thử", contact: "PRIVATE" },
  ],
  channels: { web: { bot: true, key: "PRIVATE" } },
  sales: { rows: [{ kv: "Nam", nm: "Sale mẫu", tp: "PRIVATE" }] },
  connect: "PRIVATE",
};
const storage = (raw: string | null) => ({
  getItem: (key: string) => (key === archiveKey ? raw : null),
});
const signed = {
  getItem: (key: string) => (key === "vk_static_login" ? "1" : null),
};

test("Bản lưu cũ được đọc riêng, giữ thứ tự, phiên bản, không lấy liên hệ và cấu hình ngoài phạm vi", () => {
  const record = readArchive("Marketing", storage(JSON.stringify(old)), signed);
  assert.ok(record.state === "ready");
  assert.deepEqual(
    record.data.threads.map((t) => t.id),
    ["b", "a", "c"],
  );
  assert.equal(record.data.templates[0].hist[0].text, "Bản trước");
  assert.equal(record.data.templates[0].status, "duyet");
  assert.equal(record.data.leads.length, 1);
  assert.equal(record.data.unanswered.length, 1);
  assert.equal(record.data.channels.web.bot, true);
  assert.ok(!JSON.stringify(record).includes("PRIVATE"));
});
test("Không khởi tạo đè dữ liệu, phân biệt sai quyền, thiếu phiên, lỗi lưu trữ, phiên bản và bản rỗng", () => {
  const local = storage(JSON.stringify(old));
  const blocked = {
    getItem: () => {
      throw Error("Không được đọc");
    },
  };
  assert.deepEqual(readArchive("Sale", blocked, blocked), { state: "denied" });
  assert.deepEqual(readArchive("QLKD", blocked, blocked), { state: "denied" });
  assert.deepEqual(readArchive("Marketing", local, storage(null)), {
    state: "locked",
  });
  assert.deepEqual(readArchive("Marketing", blocked, signed), {
    state: "unavailable",
  });
  assert.deepEqual(readArchive("Giám đốc", storage(null), signed), {
    state: "empty",
  });
  for (const raw of [
    "{",
    "",
    JSON.stringify({ ...old, v: 1 }),
    JSON.stringify({ ...old, leads: [{ channel: "web", sandbox: false }] }),
  ])
    assert.deepEqual(readArchive("Giám đốc", storage(raw), signed), {
      state: "invalid",
    });
  const saved = readArchive(
    "Giám đốc",
    storage(JSON.stringify({ ...old, convs: {}, leads: [], templates: {} })),
    signed,
  );
  assert.ok(
    saved.state === "ready" &&
      !saved.data.threads.length &&
      !saved.data.templates.length,
  );
});
test("Đối chiếu mẫu gốc, bài nhận diện, lọc kịch bản và kênh", () => {
  const sample = chatbotExamples();
  assert.deepEqual(
    [
      sample.templates.length,
      sample.threads.length,
      sample.leads.length,
      sample.questions.length,
    ],
    [23, 8, 2, 14],
  );
  assert.ok(sample.templates.every((t) => t.status === "cho_duyet"));
  for (const q of sample.questions) assert.equal(intent(q.q), q.expect, q.q);
  assert.ok(checkTemplate("[CẦN XÁC NHẬN]"));
  assert.ok(checkTemplate("giá 1234"));
  assert.equal(checkTemplate("Chào anh chị"), "");
  assert.deepEqual(
    ["zalo", "Zalo OA", "Facebook", "sandbox", "web", "TikTok"].map(
      channelName,
    ),
    ["Zalo", "Zalo", "Messenger", "Web", "Web", "TikTok"],
  );
});

test("Trung tâm Chatbot mở tổng quan với 10 thẻ gốc, tách khỏi cấu hình trả lời", async () => {
  const css = registerHooks({
    load(url, context, next) {
      return url.endsWith(".css")
        ? { format: "module", source: "", shortCircuit: true }
        : next(url, context);
    },
  });
  const { Suite } = await import("../scripts/marketing-v10/ui/Suite").finally(
    () => css.deregister(),
  );
  const ctx = {
    seat: "Marketing" as const,
    m: initial().marketing,
    now: clockStart,
    tickets: [],
    cid: "",
    canExport: false,
    go: () => {},
    pick: () => {},
    setCid: () => {},
    clock: () => {},
    act: async () => false,
  };
  const html = renderToStaticMarkup(
    createElement(Suite, { ctx, page: "Trung tâm Chatbot" }),
  );
  assert.equal((html.match(/role="tab"/g) ?? []).length, 10);
  for (const title of [
    "Tổng quan",
    "Zalo",
    "Messenger",
    "TikTok",
    "Web",
    "Kịch bản",
    "Đào tạo",
    "Khách",
    "Bình luận",
    "Cài đặt kênh",
    "Luồng chatbot",
    "Bộ não chatbot",
    "Hộp thư gần đây",
    "Thử kịch bản",
  ])
    assert.ok(html.includes(title), title);
  assert.ok(!html.includes("Lưu cấu hình thử"));
  const ai = renderToStaticMarkup(
    createElement(Suite, { ctx, page: "Tri thức AI" }),
  );
  assert.ok(ai.includes("Tài liệu") && !ai.includes("Bộ não chatbot"));
});
