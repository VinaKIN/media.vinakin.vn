import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { loginKit, type LoginEnv } from "./login-suite";
export async function studioSuite(db: LoginEnv) {
  const k = loginKit(db),
    tenant = randomUUID();
  await db.admin.query(
    "select sys.first_admin($1,'boss@example.test','Quản trị')",
    [tenant],
  );
  const session = await k.signIn("boss", "boss@example.test");
  assert.ok(session);
  const boss = await k.confirm(session);
  await k.value(boss, "select sys.team_add('Đội thử')");
  const team = await k.value(boss, "select id from sys.teams_list() limit 1");
  for (const email of ["a@example.test", "b@example.test"])
    assert.equal(
      await k.save(boss, { email, roles: [{ role: "sale", team }] }),
      "ok",
    );
  const users = await k.people(boss);
  const a = await k.signIn("a", "a@example.test"),
    b = await k.signIn("b", "b@example.test");
  assert.ok(a && b);
  const owner = users.find((x) => x.email === "a@example.test").id,
    reviewer = users.find((x) => x.email === "b@example.test").id;
  const id = randomUUID(),
    group = randomUUID();
  const set = (token: string, v: number, members: string[]) =>
    k.value(
      token,
      "select mkt_studio.profile_save($1,$2,'Biên tập',array['write','content.review','approve'],$3)",
      [group, v, members],
    );
  const change = (token: string, v: number, act: string) =>
    k.value(token, "select mkt_studio.save($1,$2,'post',$3,'{}')", [
      id,
      v,
      act,
    ]);
  assert.equal(await change(a, 0, "draft"), "denied");
  assert.equal(await set(a, 0, [owner]), "denied");
  assert.equal(await set(boss, 0, [randomUUID()]), "denied");
  assert.equal(await set(boss, 0, [owner, reviewer]), "ok");
  assert.equal(await set(boss, 0, [owner]), "conflict");
  assert.equal(await change(a, 0, "draft"), "ok");
  assert.equal(await change(a, 0, "draft"), "conflict");
  assert.equal(await change(a, 1, "review"), "conflict");
  assert.equal(await change(b, 1, "approve"), "conflict");
  assert.equal(await change(b, 1, "review"), "ok");
  assert.equal(await change(a, 2, "approve"), "conflict");
  assert.equal(await change(b, 2, "approve"), "ok");
  assert.equal(await set(boss, 1, [reviewer]), "ok");
  assert.equal(await change(a, 3, "draft"), "denied");
  assert.equal(
    await k.value(a, "select count(*)::int from mkt_studio.read('post')"),
    0,
  );
  assert.equal(
    await k.value(b, "select count(*)::int from mkt_studio.read('post')"),
    1,
  );
  await assert.rejects(k.value(b, "select count(*) from mkt_studio.documents"));
}
