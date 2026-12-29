import assert from "node:assert/strict";
import test from "node:test";
import { createServer } from "node:http";
import { once } from "node:events";
import { randomUUID } from "node:crypto";
import type { AddressInfo } from "node:net";
import {
  createReceiver,
  type Published,
  type Connector,
} from "../modules/teamspace/automation/logic/inbound";
import {
  sampleEvent,
  fields,
} from "../modules/teamspace/automation/logic/engine";

const flow: Published = {
  flow: 7,
  version: 3,
  active: true,
  definition: {
    name: "HTTP thử",
    app: 5,
    ev: 0,
    folder: "Tích hợp",
    cond: 6,
    steps: [{ a: 5, g: 7, body: "Xử lý [Mã phiếu]" }],
  },
};
const actor = { organization: "lab", allowedFlows: [7] };
const input = { id: "EV-01", data: sampleEvent(0, 6) };
function fixture(exec: Connector["execute"]): Connector {
  return {
    listEvents: () => ["Webhook"],
    listActions: () => ["HTTP Request"],
    getFieldSchema: () => [...fields],
    testConnection: async () => true,
    execute: exec,
  };
}
test("Webhook cục bộ → HTTP cục bộ · kiểm quyền, trùng, đúng phiên bản, không gọi dịch vụ ngoài", async () => {
  let hits = 0,
    host = "";
  const token = randomUUID();
  const receiver = createReceiver(
    fixture(async (_, body, id, signal) => {
      const response = await fetch(host + "/fixture", {
        method: "POST",
        headers: {
          "X-Idempotency-Key": encodeURIComponent(id),
          Authorization: "Bearer " + token,
        },
        body,
        redirect: "error",
        signal,
      });
      return { status: response.status, message: "" };
    }),
    async () => {},
    15000,
  );
  const server = createServer(async (req, res) => {
    if (
      req.method !== "POST" ||
      req.headers.authorization !== "Bearer " + token
    ) {
      res.writeHead(403).end();
      return;
    }
    if (req.url === "/fixture") {
      let data = "";
      for await (const part of req) data += part;
      if (data !== "Xử lý WF-018" || !req.headers["x-idempotency-key"]) {
        res.writeHead(422).end();
        return;
      }
      hits++;
      res.writeHead(204).end();
      return;
    }
    if (req.url !== "/webhook") {
      res.writeHead(404).end();
      return;
    }
    try {
      let data = "";
      for await (const part of req) {
        data += part;
        if (data.length > 4096) throw Error("large");
      }
      const run = await receiver.receive(actor, flow, JSON.parse(data));
      res.writeHead(200).end(JSON.stringify(run));
    } catch {
      res.writeHead(400).end();
    }
  });
  server.listen(0, "127.0.0.1");
  await once(server, "listening");
  try {
    host = "http://127.0.0.1:" + (server.address() as AddressInfo).port;
    const post = (payload: unknown, allowed = true) =>
      fetch(host + "/webhook", {
        method: "POST",
        headers: allowed ? { Authorization: "Bearer " + token } : {},
        body: JSON.stringify(payload),
        redirect: "error",
        signal: AbortSignal.timeout(30000),
      });
    assert.equal((await post(input, false)).status, 403);
    assert.equal((await post({ ...input, endpoint: "invalid" })).status, 400);
    const pair = await Promise.all([post(input), post(input)]);
    for (const p of pair) {
      assert.equal(p.status, 200);
      const receipt = await p.json();
      assert.equal(receipt.status, "ok");
      assert.equal(receipt.version, 3);
    }
    assert.equal(hits, 1);
  } finally {
    server.closeAllConnections();
    server.close();
  }
});
test("Bản tiếp nhận không thay đổi khi có phiên bản mới, thử lại có giới hạn", async () => {
  const wait: number[] = [];
  const receiver = createReceiver(
    fixture(async () => ({ status: 503, message: "" })),
    async (ms) => {
      wait.push(ms);
    },
  );
  const next = structuredClone(flow);
  const run = receiver.receive(actor, next, input);
  next.version = 4;
  const result = await run;
  assert.equal(result.version, 3);
  assert.deepEqual(wait, [500, 1000, 2000]);
  assert.equal(result.steps[0].attempts, 4);
  assert.equal(result.status, "failed");
  assert.throws(() => receiver.receive(null, flow, input));
  assert.throws(() =>
    receiver.receive({ ...actor, allowedFlows: [] }, flow, input),
  );
});
test("Dừng lượt trước khi chạy và không tự gửi lại khi không biết kết quả", async () => {
  let total = 0;
  const receiver = createReceiver(
    fixture(async () => {
      total++;
      throw Error("Chưa rõ");
    }),
    async () => {},
  );
  const first = receiver.receive(actor, flow, input);
  assert.ok(receiver.stop(actor, 7, input.id));
  assert.equal((await first).status, "stopped");
  assert.equal(total, 0);
  const other = await receiver.receive(actor, flow, { ...input, id: "EV-02" });
  assert.equal(other.steps[0].state, "unknown");
  assert.equal(total, 1);
});
