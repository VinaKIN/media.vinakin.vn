import assert from "node:assert/strict";
import { createServer, request, type Server } from "node:http";
import { mkdtempSync, rmSync } from "node:fs";
import type { AddressInfo } from "node:net";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { test } from "node:test";
import {
  applyRoom,
  readRooms,
  roomsKey,
  type RoomCommand,
} from "../lib/group/chat-rooms";
import { TrialFiles } from "../scripts/trial/files";
import { StaffGate } from "../scripts/trial/guest";
import { trialServer } from "../scripts/trial/server";
import { TrialStore } from "../scripts/trial/store";

const code = "TEST-TEST-TEST",
  token = "ma-moi-thu-nghiem-1234567890",
  secretLimit = "nguong-that-khong-duoc-lo";
const listen = (s: Server) =>
  new Promise<number>((done) =>
    s.listen(0, "127.0.0.1", () => done((s.address() as AddressInfo).port)),
  );
async function world(
  work: (w: Awaited<ReturnType<typeof build>>) => Promise<void>,
) {
  const w = await build();
  try {
    await work(w);
  } finally {
    w.server.close();
    w.app.close();
    rmSync(w.home, { recursive: true });
  }
}
async function build() {
  const seen: string[] = [],
    headers: Record<string, unknown>[] = [],
    app = createServer((q, r) => {
      seen.push(q.url!);
      headers.push(q.headers);
      r.setHeader("content-type", "text/html");
      r.end("<head></head>trang " + q.url);
    }),
    store = new TrialStore(),
    home = mkdtempSync(join(tmpdir(), "vk-tep-")),
    inner = await listen(app),
    server = trialServer(store, new URL("http://127.0.0.1:" + inner), {
      gate: new StaffGate(code),
      files: new TrialFiles(home),
    }),
    port = await listen(server);
  store.write("vk.crm.layout.v1", null, JSON.stringify({ x: secretLimit }));
  // Commands of staff members, saved the way the browser does it.
  const staff = (me: string, c: RoomCommand) => {
    const raw = store.value(roomsKey),
      next = applyRoom(readRooms(raw)!, me, c, new Date().toISOString());
    assert.equal(store.write(roomsKey, raw, JSON.stringify(next)).status, 200);
  };
  const ask = (
    path: string,
    {
      method = "GET",
      body,
      cookie,
      origin = `http://127.0.0.1:${port}`,
    }: {
      method?: string;
      body?: unknown;
      cookie?: string;
      origin?: string;
    } = {},
  ) =>
    new Promise<{ status: number; text: string; cookie?: string }>(
      (done, fail) => {
        const r = request(
          {
            port,
            host: "127.0.0.1",
            path,
            method,
            headers: {
              accept: "text/html",
              ...(cookie ? { cookie } : {}),
              ...(body ? { origin, "content-type": "application/json" } : {}),
            },
          },
          (res) => {
            let text = "";
            res.on("data", (x) => (text += x));
            res.on("end", () =>
              done({
                status: res.statusCode!,
                text,
                cookie: res.headers["set-cookie"]?.[0],
              }),
            );
          },
        );
        r.on("error", fail);
        r.end(body ? JSON.stringify(body) : undefined);
      },
    );
  const guest = async (body: object, cookie?: string) => {
    const r = await ask("/__sync/guest", { method: "POST", body, cookie });
    return { ...r, json: JSON.parse(r.text) };
  };
  staff("ql-1", {
    op: "create",
    id: "nhom-thu",
    name: "Nhóm thử",
    members: ["sale-1"],
  });
  staff("ql-1", {
    op: "invite",
    room: "nhom-thu",
    id: "moi-1",
    token,
    until: new Date(Date.now() + 3600000).toISOString(),
    max: 20,
  });
  return { app, server, store, staff, ask, guest, seen, headers, home, port };
}
async function enter(w: Awaited<ReturnType<typeof build>>, name: string) {
  const r = await w.guest({ op: "join", token, name }),
    cookie = r.cookie!.split(";")[0];
  assert.equal(r.json.view.status, "wait");
  const waiting = readRooms(w.store.value(roomsKey))!
    .rooms.find((x) => x.id === "nhom-thu")!
    .waiting.at(-1)!;
  w.staff("ql-1", {
    op: "answer",
    room: "nhom-thu",
    guest: waiting.id,
    accept: true,
  });
  return cookie;
}

test("Người ngoài vào bằng mã, chờ duyệt, rồi chỉ nhận đúng một phòng", () =>
  world(async (w) => {
    w.staff("ql-1", {
      op: "say",
      room: "nhom-thu",
      id: "cu-1",
      text: "Tin trước khi khách vào",
      internal: false,
    });
    assert.equal(
      (await w.guest({ op: "look", token })).json.view.status,
      "ask",
    );
    const first = await w.guest({ op: "join", token, name: "Khách Thử" });
    assert.match(first.cookie!, /HttpOnly; SameSite=Lax/);
    const cookie = first.cookie!.split(";")[0];
    assert.deepEqual((await w.guest({ op: "look", token }, cookie)).json, {
      view: { status: "wait" },
    });
    const room = readRooms(w.store.value(roomsKey))!.rooms.find(
      (x) => x.id === "nhom-thu",
    )!;
    // Staff see the id of a guest; it must not be the cookie.
    assert.ok(!cookie.includes(room.waiting[0].id));
    w.staff("ql-1", {
      op: "answer",
      room: "nhom-thu",
      guest: room.waiting[0].id,
      accept: true,
    });
    w.staff("ql-1", {
      op: "say",
      room: "nhom-thu",
      id: "nb-1",
      text: "Giá nội bộ",
      internal: true,
    });
    w.staff("ql-1", {
      op: "say",
      room: "nhom-thu",
      id: "chung-1",
      text: "Chào anh chị",
      internal: false,
    });
    const said = await w.guest(
      {
        op: "do",
        token,
        command: { op: "say", id: "k-1", text: "Chào nhóm", internal: false },
      },
      cookie,
    );
    assert.equal(said.json.error, undefined);
    assert.deepEqual(
      said.json.view.messages.map((m: { text: string }) => m.text),
      ["Chào anh chị", "Chào nhóm"],
    );
    for (const secret of [
      "Giá nội bộ",
      "Tin trước",
      "Phòng Kinh doanh",
      secretLimit,
    ])
      assert.ok(!said.text.includes(secret), secret);
  }));

test("Người ngoài không gọi được đường dữ liệu chung và các trang CRM", () =>
  world(async (w) => {
    const cookie = await enter(w, "Khách Thử");
    for (const path of [
      "/__sync/state?since=0",
      "/__sync/client.js",
      "/crm/workspace",
      "/crm/chat",
      "/",
      "/api/group",
      "/index.html",
      "/crm/moi/../workspace",
      "/crm/moi%2f..%2fworkspace",
      "/assets/%2e%2e/crm/workspace",
      "/assets/..%5c..%5ccrm/workspace",
      "//crm/moi",
      "//x/crm/moi",
      "/_next/data/x/crm/workspace.json",
      "/_next/image?url=%2Fcrm%2Fworkspace&w=64&q=75",
    ]) {
      const r = await w.ask(path, { cookie });
      assert.equal(r.status, 401, path);
      assert.ok(!r.text.includes(secretLimit), path);
      assert.ok(!r.text.includes("trang "), path);
    }
    for (const path of ["/__sync/write", "/__sync/feedback"])
      assert.equal(
        (
          await w.ask(path, {
            method: "POST",
            cookie,
            body: { key: roomsKey, base: null, value: null },
          })
        ).status,
        401,
      );
    assert.deepEqual(w.seen, []);
  }));

test("Trang lời mời mở được, không kèm dữ liệu chung", () =>
  world(async (w) => {
    const r = await w.ask("/crm/moi?ma=" + token, { cookie: "la=1" });
    assert.equal(r.status, 200);
    assert.ok(!r.text.includes("/__sync/client.js"));
    assert.equal(w.headers[0].cookie, undefined);
    // Staff opening the same page do not get the data script there either.
    const staff = (
      await w.ask("/__sync/staff", { method: "POST", body: { code } })
    ).cookie!.split(";")[0];
    assert.ok(
      !(await w.ask("/crm/moi?ma=" + token, { cookie: staff })).text.includes(
        "/__sync/client.js",
      ),
    );
    assert.ok(
      (await w.ask("/crm/chat", { cookie: staff })).text.includes(
        "/__sync/client.js",
      ),
    );
  }));

test("Mã nhân viên: sai năm lần thì phải chờ, đúng thì vào", () =>
  world(async (w) => {
    const send = (value: unknown, origin?: string) =>
      w.ask("/__sync/staff", {
        method: "POST",
        body: { code: value },
        ...(origin ? { origin } : {}),
      });
    assert.equal((await send(code, "http://la.test")).status, 403);
    const ok = await send("test test test");
    assert.equal(ok.status, 200);
    assert.match(ok.cookie!, /^vk_nv=[\w-]+; .*HttpOnly; SameSite=Lax/);
    assert.ok(!ok.cookie!.toUpperCase().includes("TEST"));
    assert.equal(
      (await w.ask("/__sync/state", { cookie: ok.cookie!.split(";")[0] }))
        .status,
      200,
    );
    for (let n = 0; n < 5; n++) assert.equal((await send("sai")).status, 403);
    assert.equal((await send(code)).status, 429);
  }));

test("Trang người ngoài không chọn được phòng, không giả được người khác", () =>
  world(async (w) => {
    const cookie = await enter(w, "Khách Thử");
    const other = await w.guest(
      {
        op: "do",
        token,
        command: {
          op: "say",
          room: "nhom-kinh-doanh",
          id: "k-2",
          text: "Vào nhầm phòng",
          internal: false,
        },
      },
      cookie,
    );
    assert.equal(other.json.error, undefined);
    const rooms = readRooms(w.store.value(roomsKey))!.rooms;
    assert.ok(
      !rooms
        .find((r) => r.id === "nhom-kinh-doanh")!
        .messages.some((m) => m.id === "k-2"),
    );
    for (const op of [
      "add",
      "invite",
      "answer",
      "rank",
      "pin",
      "note",
      "create",
    ])
      assert.equal(
        (await w.guest({ op: "do", token, command: { op } }, cookie)).status,
        400,
        op,
      );
    // The id shown to staff is not a way in.
    const member = rooms
      .find((r) => r.id === "nhom-thu")!
      .members.find((m) => m.outside)!;
    assert.equal(
      (await w.guest({ op: "look", token }, "vk_guest=" + member.id)).json.view
        .status,
      "ask",
    );
    assert.equal(
      (
        await w.ask("/__sync/guest", {
          method: "POST",
          cookie,
          origin: "http://la.test",
          body: { op: "look", token },
        })
      ).status,
      403,
    );
    w.staff("ql-1", { op: "block", room: "nhom-thu", member: member.id });
    assert.equal(
      (await w.guest({ op: "look", token }, cookie)).json.view.status,
      "over",
    );
  }));

test("Mười người nhắn cùng lúc không mất tin nào", () =>
  world(async (w) => {
    const cookie = await enter(w, "Khách Thử"),
      staff = (
        await w.ask("/__sync/staff", { method: "POST", body: { code } })
      ).cookie!.split(";")[0],
      people = ["ql-1", "sale-1"];
    // Staff devices write whole copies and try again when someone was faster.
    async function device(n: number) {
      let raw = w.store.value(roomsKey);
      for (;;) {
        const next = applyRoom(
          readRooms(raw)!,
          people[n % 2],
          {
            op: "say",
            room: "nhom-thu",
            id: "may-" + n,
            text: "Tin " + n,
            internal: true,
          },
          new Date().toISOString(),
        );
        const r = await w.ask("/__sync/write", {
          method: "POST",
          cookie: staff,
          body: { key: roomsKey, base: raw, value: JSON.stringify(next) },
        });
        if (r.status === 200) return;
        assert.equal(r.status, 409);
        raw = JSON.parse(r.text).value;
      }
    }
    await Promise.all([
      ...Array.from({ length: 8 }, (_, n) => device(n)),
      ...["a", "b"].map((x) =>
        w.guest(
          {
            op: "do",
            token,
            command: { op: "say", id: "khach-" + x, text: x, internal: false },
          },
          cookie,
        ),
      ),
    ]);
    const ids = readRooms(w.store.value(roomsKey))!
      .rooms.find((r) => r.id === "nhom-thu")!
      .messages.map((m) => m.id)
      .sort();
    assert.deepEqual(ids, [
      ...["a", "b"].map((x) => "khach-" + x),
      ...Array.from({ length: 8 }, (_, n) => "may-" + n),
    ]);
  }));
test("Tệp trong chat: khách chỉ mở được tệp của phòng mình, nhân viên phải có mã", () =>
  world(async (w) => {
    const base = "http://127.0.0.1:" + w.port,
      cookie = await enter(w, "Khách Thử"),
      bytes = { "content-type": "application/octet-stream", origin: base },
      pass = "vk_nv=" + new StaffGate(code).pass,
      put = (path: string, headers: Record<string, string>, body = "du lieu") =>
        fetch(base + path, { method: "POST", headers, body }).then(
          (r) => r.status,
        ),
      open = (file: string, who = cookie) =>
        fetch(base + "/__sync/guest/file", {
          method: "POST",
          headers: {
            "content-type": "application/json",
            origin: base,
            cookie: who,
          },
          body: JSON.stringify({ token, file }),
        }),
      say = (id: string, file: string, internal: boolean) =>
        w.staff("ql-1", {
          op: "say",
          room: "nhom-thu",
          id,
          text: "",
          internal,
          part: {
            kind: "files",
            files: [{ kind: "file", id: file, size: 7, name: "a.pdf" }],
          },
        });
    // Staff side: the code of the trial is needed for both ways.
    assert.equal(await put("/__sync/file/tep-noi-bo", bytes), 401);
    assert.equal(
      await put("/__sync/file/tep-noi-bo", { ...bytes, cookie: pass }),
      200,
    );
    assert.equal(
      await put("/__sync/file/tep-chung", { ...bytes, cookie: pass }),
      200,
    );
    assert.equal(
      await put("/__sync/file/tep-la", {
        ...bytes,
        origin: "https://example.test",
        cookie: pass,
      }),
      403,
    );
    assert.equal(
      (await fetch(base + "/__sync/file/tep-chung", { headers: { cookie } }))
        .status,
      401,
    );
    const got = await fetch(base + "/__sync/file/tep-chung", {
      headers: { cookie: pass },
    });
    assert.equal(await got.text(), "du lieu");
    assert.equal(got.headers.get("content-disposition"), "attachment");
    assert.equal(got.headers.get("x-content-type-options"), "nosniff");
    say("t-1", "tep-noi-bo", true);
    say("t-2", "tep-chung", false);
    assert.equal((await open("tep-noi-bo")).status, 403);
    assert.equal(await (await open("tep-chung")).text(), "du lieu");
    assert.equal(
      (await open("tep-chung", "vk_guest=" + "x".repeat(32))).status,
      403,
    );
    // The guest sends one back.
    const mine = {
      ...bytes,
      cookie,
      "x-vk-room": token,
      "x-vk-file": "tep-khach",
    };
    assert.equal(await put("/__sync/guest/file", mine), 200);
    assert.equal((await open("tep-khach")).status, 403, "chưa gửi vào phòng");
    const said = await w.guest(
      {
        op: "do",
        token,
        command: {
          op: "say",
          id: "k-1",
          text: "",
          internal: false,
          part: {
            kind: "files",
            files: [{ kind: "file", id: "tep-khach", size: 7, name: "b.pdf" }],
          },
        },
      },
      cookie,
    );
    assert.equal(said.json.error, undefined);
    assert.equal((await open("tep-khach")).status, 200);
    assert.equal(
      await put(
        "/__sync/guest/file",
        { ...mine, "x-vk-file": "tep-chung" },
        "de len",
      ),
      409,
    );
    // Taking the message back deletes the file itself.
    w.staff("ql-1", { op: "recall", room: "nhom-thu", message: "t-2" });
    assert.equal((await open("tep-chung")).status, 403);
    assert.equal(
      (
        await fetch(base + "/__sync/file/tep-chung", {
          headers: { cookie: pass },
        })
      ).status,
      404,
    );
  }));
