import { readFileSync } from "node:fs";
import { z } from "zod";
import { archive } from "./chatbot";

// Build only. The public static fixture in index.html is the source of the
// original scripts. Extract JSON, never evaluate the old page or copy its DB.
export function chatbotExamples() {
  const html = readFileSync("index.html", "utf8");
  const rules = html.match(/\bvar NEWSEED=(\{[^\r\n]+\});/);
  const fixture = html.match(/id="vkApiData">([^\r\n]+?)<\/script>/);
  if (!rules || !fixture) throw Error("Thiếu bộ ví dụ Chatbot gốc");
  const examples = z
    .record(z.string(), z.object({ title: z.string(), text: z.string() }))
    .parse(JSON.parse(rules[1]));
  const db = z.record(z.string(), z.unknown()).parse(JSON.parse(fixture[1]));
  const inbox = z
    .object({
      rows: z.array(z.object({ id: z.string(), sandbox: z.literal(true) })),
    })
    .parse(db["/api/chatbot/inbox?sandbox=1"]);
  const threads = inbox.rows.map(({ id }, i) => {
    const c = z
      .object({
        channel: z.string(),
        sandbox: z.literal(true),
        human: z.boolean(),
        msgs: z.array(z.object({ r: z.string(), t: z.string() })),
      })
      .parse(db["/api/chatbot/conv?id=" + id]);
    return {
      ...c,
      id: "sample-" + i,
      name: "Khách mẫu " + (i + 1),
      sample: true,
    };
  });
  const leads = z
    .object({
      rows: z.array(
        z.object({
          sandbox: z.literal(true),
          sample: z.literal(true),
          channel: z.string(),
          sale: z.string(),
          need: z.string(),
          region: z.string(),
        }),
      ),
    })
    .parse(db["/api/chatbot/leads"]);
  const sales = z
    .object({ rows: z.array(z.object({ kv: z.string() })) })
    .parse(db["/api/sale"]);
  const data = archive({
    sales: {
      rows: sales.rows.map((r, i) => ({ kv: r.kv, nm: "Sale mẫu " + (i + 1) })),
    },
    v: 2,
    templates: Object.fromEntries(
      Object.entries(examples).map(([key, t]) => [
        key,
        { ...t, key, ver: 1, status: "cho_duyet" },
      ]),
    ),
    convs: Object.fromEntries(threads.map((c) => [c.id, c])),
    order: threads.map((c) => c.id),
    leads: leads.rows.map((row, i) => ({
      ...row,
      name: "Liên hệ mẫu " + (i + 1),
      sale: row.sale ? "Sale khu vực " + row.region : "",
      status: "moi",
    })),
    unanswered: [],
  });
  if (!data) throw Error("Dữ liệu mẫu Chatbot không đúng định dạng");
  const cases = z
    .object({ rows: z.array(z.object({ q: z.string(), expect: z.string() })) })
    .parse(db["/api/chatbot/tests"]);
  return { ...data, questions: cases.rows.filter((r) => r.expect !== "sạch") };
}
