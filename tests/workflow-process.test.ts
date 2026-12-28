import { test } from "node:test";
import assert from "node:assert/strict";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { copyFileSync, mkdtempSync, readFileSync, writeFileSync } from "node:fs";
import { randomUUID } from "node:crypto";
import { localServer } from "../scripts/workflow-preview";
import {
  execute,
  seedRoom,
  skeleton,
  library,
  initialRoom,
  inspect,
  assignees,
  forUser,
  hour,
  pathFor,
  type Person,
  type Room,
  type Command,
} from "../modules/teamspace/flow/logic/process";
const now = Date.parse("2026-12-26T07:00:00+07:00");
const id = "PX-001";
const advance: Command = { kind: "advance", id, note: "Mẫu" };
const create: Command = {
  kind: "create",
  data: {
    doc: "PH-01",
    title: "Phiếu thử",
    qty: 4,
    amount: 7000000,
    answers: { quote: "B-01" },
    route: "stock",
  },
};
function act(s: Room, a: Command, who: Person = "manager", when = now) {
  return execute(s, a, who, s.rev, when);
}
test("30 biến thể hợp lệ, nhánh tồn và nhà máy, chặn bước thiếu và tự duyệt", () => {
  assert.equal(library.length, 30);
  assert.equal(new Set(library.map((x) => x.design.name)).size, 30);
  for (const { design: d } of library) {
    assert.deepEqual(inspect(d), []);
    assert.ok(!pathFor(d, "stock").some((n) => n.id === "factory"));
    assert.ok(pathFor(d, "factory").some((n) => n.id === "factory"));
  }
  for (const id of [
    "factory",
    "request",
    "debt",
    "export",
    "deliver",
    "review",
  ]) {
    const d = structuredClone(skeleton);
    d.nodes = d.nodes.filter((n) => n.id !== id);
    assert.ok(inspect(d).length);
  }
  const d = structuredClone(skeleton);
  d.nodes[3].second = "sale";
  assert.match(inspect(d).join(" "), /tự duyệt/);
  d.nodes.reverse();
  assert.throws(() => act(initialRoom(), { kind: "publish", design: d }));
});
test("Trường bắt buộc theo nhánh, quyền phát hành, chống trùng mã, phiên bản cũ giữ nguyên", () => {
  const a = structuredClone(create);
  a.data.route = "factory";
  const b = initialRoom();
  assert.throws(() => act(b, a, "sale"), /Ngày hẹn/);
  a.data.answers.schedule = "2026-12-30";
  const s = act(b, a, "sale");
  assert.throws(() => act(s, a, "sale"), /đã có/);
  assert.throws(() => act(s, { kind: "publish", design: skeleton }, "sale"));
  const newer = act(s, { kind: "publish", design: library[0].design });
  assert.equal(newer.tickets[0].version, 1);
  assert.equal(newer.versions.length, 2);
  assert.equal(assignees(newer, newer.tickets[0])[0], "plant");
  assert.equal(forUser(newer, "store").tickets.length, 0);
});
test("Duyệt song song, trả lại, giao từng phần, duyệt doanh số đúng một lần", () => {
  const d = structuredClone(skeleton);
  d.nodes[3].second = "tech";
  let s = act(initialRoom(), { kind: "publish", design: d });
  s = act(s, create, "sale");
  s = act(s, advance, "store");
  s = act(s, advance, "sale");
  assert.throws(() => act(s, advance, "manager"));
  s = act(s, advance, "tech");
  assert.deepEqual(assignees(s, s.tickets[0]), ["accounts"]);
  s = act(s, { kind: "return", id, note: "Thiếu chứng từ" }, "accounts");
  assert.throws(() => act(s, advance, "sale"));
  s = act(s, { kind: "resume", id, note: "Bổ sung" }, "sale");
  assert.deepEqual(assignees(s, s.tickets[0]), ["accounts", "tech"]);
  s = act(s, advance, "accounts");
  s = act(s, advance, "tech");
  s = act(s, advance, "store");
  s = act(s, { ...advance, qty: 1 }, "ship");
  assert.throws(() => act(s, advance));
  assert.throws(() => act(s, { ...advance, qty: 4 }, "ship"));
  s = act(s, { ...advance, qty: 3 }, "ship");
  s = act(s, advance);
  assert.equal(s.tickets[0].posted, now);
  assert.throws(() => act(s, advance));
});
test("Báo trước, báo cấp trên đúng hạn và thử lại độc lập", () => {
  let s = seedRoom(now);
  const n = s.notices[0];
  assert.equal(n.state, "failed");
  const retry: Command = { kind: "retry", id: n.key };
  s = act(s, retry);
  assert.throws(() => act(s, retry));
  const tick: Command = { kind: "tick", hours: 0 };
  assert.equal(act(s, tick, "manager", now + 6 * hour - 1), s);
  s = act(s, tick, "manager", now + 6 * hour);
  assert.equal(s.notices[0].to, "accounts");
  assert.equal(act(s, tick, "manager", now + 6 * hour + 1), s);
  s = act(s, tick, "manager", now + 8 * hour);
  assert.equal(s.notices[0].to, "manager");
  assert.match(s.notices[0].body, /Quá hạn/);
  assert.equal(act(s, tick, "manager", now + 9 * hour), s);
  assert.equal(s.tickets[0].index, 2);
});
test("Máy thử chia phiên, chống mạo vai, hai người duyệt đồng thời, đọc lại bản sao", async () => {
  const dir = mkdtempSync(join(tmpdir(), "wk-test-"));
  const srv = localServer(dir, dir);
  await new Promise<void>((r) => srv.listen(0, "127.0.0.1", r));
  const addr = srv.address();
  assert.ok(addr && typeof addr !== "string");
  const base = `http://${addr.address}:${addr.port}`;
  const post = (
    url: string,
    body: unknown = {},
    token?: { id: string; csrf: string },
    key = randomUUID(),
  ) =>
    fetch(base + "/wf/" + url, {
      method: "POST",
      body: JSON.stringify(body),
      headers: {
        "content-type": "application/json",
        origin: base,
        "x-vk-preview": "workflow",
        "x-vk-session": token?.id ?? "",
        "x-vk-csrf": token?.csrf ?? "",
        "idempotency-key": key,
      },
    });
  try {
    const page = "<html><head></head><body></body></html>";
    const file = join(dir, "workflow.html");
    writeFileSync(file, page);
    const localPage = await (await fetch(base + "/workflow.html")).text();
    assert.ok(
      localPage.includes(
        `<meta name="vk-workflow-room" content="${new URL(base).host}">`,
      ),
    );
    assert.equal(readFileSync(file, "utf8"), page);
    const cards = (await (await post("cards")).json()).cards as {
      who: Person;
      code: string;
    }[];
    async function login(who: Person) {
      return await (
        await post("login", { code: cards.find((c) => c.who === who)!.code })
      ).json();
    }
    const first = await login("accounts"),
      second = await login("accounts"),
      other = await login("tech");
    const body = { action: advance, version: 3 };
    assert.equal((await post("command", body)).status, 401);
    assert.equal(
      (await post("command", { ...body, role: "accounts" }, other)).status,
      400,
    );
    assert.equal((await post("command", body, other)).status, 409);
    assert.equal(
      (await (await post("state", {}, other)).json()).state.tickets.length,
      0,
    );
    const keys = [randomUUID(), randomUUID()];
    const replies = await Promise.all([
      post("command", body, first, keys[0]),
      post("command", body, second, keys[1]),
    ]);
    assert.deepEqual(replies.map((r) => r.status).sort(), [200, 409]);
    const key = keys[replies.findIndex((r) => r.ok)];
    assert.equal((await post("command", body, first, key)).status, 200);
    assert.equal(
      (await post("command", { ...body, version: 4 }, first, key)).status,
      409,
    );
    const current = await (
      await post("state", {}, await login("manager"))
    ).json();
    assert.equal(current.state.rev, 4);
    await post("logout", {}, first);
    assert.equal((await post("state", {}, first)).status, 401);
    const copy = mkdtempSync(join(tmpdir(), "wk-backup-"));
    copyFileSync(join(dir, "previous.json"), join(copy, "workflow.json"));
    const backup = localServer(copy, copy);
    await new Promise<void>((r) => backup.listen(0, "127.0.0.1", r));
    const address = backup.address();
    assert.ok(address && typeof address !== "string");
    const origin = `http://${address.address}:${address.port}`;
    try {
      const ask = async (
        path: string,
        data: unknown,
        headers: Record<string, string> = {},
      ) =>
        (
          await fetch(origin + "/wf/" + path, {
            method: "POST",
            body: JSON.stringify(data),
            headers: {
              "content-type": "application/json",
              origin,
              "x-vk-preview": "workflow",
              ...headers,
            },
          })
        ).json();
      const token = await ask("login", {
        code: (await ask("cards", {})).cards[0].code,
      });
      assert.equal(
        (
          await ask(
            "state",
            {},
            { "x-vk-session": token.id, "x-vk-csrf": token.csrf },
          )
        ).state.rev,
        3,
      );
    } finally {
      backup.close();
    }
  } finally {
    srv.close();
  }
});
