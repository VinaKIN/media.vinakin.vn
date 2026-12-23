import test from "node:test";
import assert from "node:assert/strict";
import { createServer, request, type Server } from "node:http";
import { mkdtempSync, rmSync, writeFileSync } from "node:fs";
import type { AddressInfo } from "node:net";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { TrialStore } from "../scripts/trial/store";
import { trialServer } from "../scripts/trial/server";

const key = "vk.crm.layout.v1";
const listen = (s: Server) =>
  new Promise<number>((done) =>
    s.listen(0, "127.0.0.1", () => done((s.address() as AddressInfo).port)),
  );

test("a write from an old copy is refused and gets the newer value", () => {
  const s = new TrialStore();
  assert.equal(s.write(key, null, '{"a":1}').status, 200);
  assert.deepEqual(s.write(key, null, '{"a":2}'), {
    status: 409,
    value: '{"a":1}',
  });
  const seen = s.since(0);
  assert.equal(seen.values[key], '{"a":1}');
  assert.deepEqual(s.since(seen.rev).values, {});
  assert.equal(s.write(key, '{"a":1}', null).status, 200);
  assert.equal(s.since(seen.rev).values[key], null);
});
test("only known keys with readable data are kept", () => {
  const s = new TrialStore();
  for (const [k, v] of [
    ["vk.group.position", '"director"'],
    ["vk-cc-theme", "light"],
    ["__proto__", "{}"],
    ["constructor", "{}"],
    [key, "{"],
    ["vk.crm.demo.sales.v1", '{"rows":1}'],
    ["vk.crm.demo.customers.v1", "[]"],
  ])
    assert.equal(s.write(k, null, v).status, 400, k);
  assert.equal(s.write(key, null, 3).status, 400);
  assert.deepEqual(s.since(0).values, {});
});
test("data and identity survive a restart, a damaged file is not replaced", () => {
  const dir = mkdtempSync(join(tmpdir(), "vk-trial-")),
    file = join(dir, "data.json");
  try {
    const a = new TrialStore(file);
    a.write(key, null, "{}");
    const b = new TrialStore(file);
    assert.equal(b.id, a.id);
    assert.equal(b.since(0).values[key], "{}");
    writeFileSync(file, "{");
    assert.throws(() => new TrialStore(file));
  } finally {
    rmSync(dir, { recursive: true });
  }
});
test("the address serves the CRM with sync and refuses other sites", async () => {
  let seen: unknown;
  const app = createServer((req, res) => {
    seen = req.headers["x-verified-client-cert-sha256"];
    if (req.url === "/go") {
      res.writeHead(307, { location: `http://127.0.0.1:${inner}/crm` });
      return res.end();
    }
    res.setHeader(
      "content-type",
      req.url === "/x.js" ? "text/javascript" : "text/html",
    );
    res.end("<html><head><title>x</title></head></html>");
  });
  const inner = await listen(app);
  const server = trialServer(
    new TrialStore(),
    new URL("http://127.0.0.1:" + inner),
  );
  const at = "http://127.0.0.1:" + (await listen(server));
  const write = (origin: string, type = "application/json") =>
    fetch(at + "/__sync/write", {
      method: "POST",
      headers: { origin, "content-type": type },
      body: JSON.stringify({ key, base: null, value: "{}" }),
    }).then((r) => r.status);
  try {
    const page = await fetch(at + "/", {
      headers: { "x-verified-client-cert-sha256": "fake" },
    });
    assert.match(
      await page.text(),
      /<head><script src="\/__sync\/client\.js">/,
    );
    assert.equal(seen, undefined);
    assert.doesNotMatch(await (await fetch(at + "/x.js")).text(), /__sync/);
    const go = await fetch(at + "/go", { redirect: "manual" });
    assert.equal(go.headers.get("location"), at + "/crm");
    assert.equal(await write("http://evil.test"), 403);
    assert.equal(await write(at, "text/plain"), 403);
    assert.equal(await write(at), 200);
    assert.equal(await write(at), 409);
    assert.match(
      await (await fetch(at + "/__sync/client.js")).text(),
      /"vk\.crm\.layout\.v1":"\{\}"/,
    );
    const status = await new Promise((done) =>
      request(at + "/__sync/state", { headers: { host: "evil.test" } }, (r) => {
        r.resume();
        done(r.statusCode);
      }).end(),
    );
    assert.equal(status, 421);
  } finally {
    server.close();
    app.close();
    server.closeAllConnections();
    app.closeAllConnections();
  }
});
