import test from "node:test";
import assert from "node:assert/strict";
import { createServer, request, type Server } from "node:http";
import {
  existsSync,
  mkdtempSync,
  readFileSync,
  rmSync,
  writeFileSync,
} from "node:fs";
import type { AddressInfo } from "node:net";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { empty, salesKey } from "../lib/crm/sales-model";
import { seedAll } from "../lib/crm/sales-seed-web";
import { execute, loadChanges } from "../lib/crm/sales-store";
import { demoNow } from "../lib/group/demo";
import { Feedback } from "../scripts/trial/feedback";
import { setAside, TrialStore } from "../scripts/trial/store";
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

// A CRM page is not needed for these: every request ends in the trial server.
const nowhere = new URL("http://127.0.0.1:9");
type Reply = { status: number; body: { value?: string | null } };
const post = (
  port: number,
  path: string,
  body: unknown,
  headers: Record<string, string> = {},
) =>
  new Promise<Reply>((done, fail) => {
    const r = request(
      {
        port,
        host: "127.0.0.1",
        path,
        method: "POST",
        headers: {
          host: "127.0.0.1:" + port,
          origin: "http://127.0.0.1:" + port,
          "content-type": "application/json",
          ...headers,
        },
      },
      (res) => {
        let text = "";
        res.on("data", (x) => (text += x));
        res.on("end", () =>
          done({ status: res.statusCode!, body: JSON.parse(text) }),
        );
      },
    );
    r.on("error", fail);
    r.end(JSON.stringify(body));
  });

test("A6: ten people work at once, two on one order; nothing is lost", async () => {
  const base = seedAll(demoNow),
    store = new TrialStore(),
    server = trialServer(store, nowhere),
    port = await listen(server);
  let conflicts = 0;
  const save = async (note: string, id: string) => {
    let seen: string | null = null;
    for (;;) {
      const before = loadChanges(seen) ?? empty(),
        row = { ...base, ...before.rows }[id],
        next = execute(
          base,
          before,
          "manager",
          {
            id,
            action: "save",
            data: { address: [row.address, note].join(" / ") },
          },
          demoNow,
        );
      const r = await post(port, "/__sync/write", {
        key: salesKey,
        base: seen,
        value: JSON.stringify(next),
      });
      if (r.status === 200) return;
      assert.equal(r.status, 409);
      conflicts++;
      seen = r.body.value ?? null;
    }
  };
  try {
    // Eight customers with one writer each, one with two.
    const ids = Object.values(base)
      .filter((r) => r.kind === "customer")
      .slice(0, 9)
      .map((r) => r.id);
    await Promise.all(
      [...ids, ids[0]].map((id, i) => save("người " + (i + 1), id)),
    );
    const rows = loadChanges(store.since(0).values[salesKey]!)!.rows;
    ids.forEach((id, i) =>
      assert.match(rows[id].address!, new RegExp("người " + (i + 1))),
    );
    assert.match(rows[ids[0]].address!, /người 10/);
    assert.ok(conflicts > 0);
  } finally {
    server.close();
    server.closeAllConnections();
  }
});
test("a damaged file names the last good copy; a fresh start keeps the old one", () => {
  const dir = mkdtempSync(join(tmpdir(), "vk-trial-")),
    file = join(dir, "data.json");
  try {
    assert.equal(setAside(file), undefined);
    const a = new TrialStore(file);
    a.write(key, null, '{"a":1}');
    new TrialStore(file);
    writeFileSync(file, "{");
    assert.throws(() => new TrialStore(file), /data\.json\.bak/);
    assert.equal(
      JSON.parse(readFileSync(file + ".bak", "utf8")).values[key],
      '{"a":1}',
    );
    const old = setAside(file)!;
    assert.ok(existsSync(old));
    const fresh = new TrialStore(file);
    assert.deepEqual(fresh.since(0).values, {});
    assert.notEqual(fresh.id, a.id);
  } finally {
    rmSync(dir, { recursive: true });
  }
});
test("the tunnel address opens only behind Access and only for its own pages", async () => {
  const site = new URL("https://thu.example.test"),
    server = trialServer(new TrialStore(), nowhere, { site }),
    port = await listen(server);
  const body = { key, base: null, value: "{}" },
    access = { "cf-access-jwt-assertion": "x" },
    from = (host: string, origin: string, more = {}) =>
      post(port, "/__sync/write", body, { host, origin, ...more }).then(
        (r) => r.status,
      );
  try {
    assert.equal(await from(site.host, site.origin), 403);
    assert.equal(
      await from(site.host, "https://evil.example.test", access),
      403,
    );
    assert.equal(await from("evil.example.test", site.origin, access), 421);
    assert.equal(await from(site.host, site.origin, access), 200);
  } finally {
    server.close();
    server.closeAllConnections();
  }
});
test("opinions are kept in a text file; limits hold", async () => {
  const dir = mkdtempSync(join(tmpdir(), "vk-trial-")),
    file = join(dir, "gop-y.txt");
  const server = trialServer(new TrialStore(), nowhere, {
      feedback: new Feedback(file, () => new Date("2026-12-24T03:00:00Z")),
    }),
    port = await listen(server);
  const send = (x: object, headers = {}) =>
    post(
      port,
      "/__sync/feedback",
      { text: "Nút hơi nhỏ", page: "/crm/orders", ...x },
      headers,
    ).then((r) => r.status);
  try {
    assert.equal(await send({ by: "Nhân viên A", role: "sale" }), 200);
    const text = readFileSync(file, "utf8");
    assert.match(text, /10:00:00.*Nhân viên A \| Kinh doanh \| \/crm\/orders/);
    assert.match(text, / {4}Nút hơi nhỏ/);
    // Nobody can fake the header of another opinion.
    assert.equal(await send({ text: "a\n=== b", by: "x\n=== y" }), 200);
    assert.equal(readFileSync(file, "utf8").match(/^=== /gm)!.length, 2);
    for (const x of [{ text: " " }, { text: "a".repeat(2001) }, { more: 1 }])
      assert.equal(await send(x), 400);
    assert.equal(await send({}, { origin: "https://evil.example.test" }), 403);
    for (let i = 0; i < 28; i++) assert.equal(await send({}), 200);
    assert.equal(await send({}), 429);
  } finally {
    server.close();
    server.closeAllConnections();
    rmSync(dir, { recursive: true });
  }
});
