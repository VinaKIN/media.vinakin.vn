// Đăng nhập web trên PostgreSQL thật: cùng bộ luật với npm test, thêm các tình huống hai việc cùng lúc.
import assert from "node:assert/strict";
import { randomUUID as uuid } from "node:crypto";
import { readFileSync, readdirSync } from "node:fs";
import test from "node:test";
import { Client, Pool } from "pg";
import { failure, records } from "../lib/crm/records";
import { webTransaction } from "../modules/identity/server/session";
import { loginKit } from "./fixtures/login-suite";


test("Q134 · hai đội bán hàng với phiên web và PostgreSQL", async (t) => {
  const connectionString = process.env.TEST_PG_URL;
  if (!connectionString || !["127.0.0.1", "localhost"].includes(new URL(connectionString).hostname))
    throw Error("TEST_PG_URL must point to a local disposable service");
  const root = new Client({ connectionString });
  await root.connect();
  const names: string[] = [],
    logins: string[] = [],
    pools: Pool[] = [];
  t.after(async () => {
    await Promise.all(pools.map((p) => p.end()));
    for (const name of names) await root.query("drop database " + name);
    if (logins.length) await root.query("drop role " + logins.join(","));
    await root.end();
  });
  async function database() {
    const name = "vk_test_" + uuid().replaceAll("-", "");
    await root.query("create database " + name);
    names.push(name);
    const url = new URL(connectionString!);
    url.pathname = "/" + name;
    const open = (href: string, options?: string) => {
      const pool = new Pool({ connectionString: href, max: 8, options });
      pool.on("error", () => undefined);
      pools.push(pool);
      return pool;
    };
    const admin = open(url.href);
    for (const file of readdirSync("db").sort()) {
      const c = await admin.connect();
      try {
        await c.query(readFileSync("db/" + file, "utf8"));
      } finally {
        c.release();
      }
    }
    const as = async (group: string) => {
      const target = new URL(url);
      target.username = name + "_" + group;
      target.password = uuid();
      await root.query(`create role ${target.username} login nosuperuser nobypassrls in role ${group} password '${target.password}'`);
      logins.push(target.username);
      return open(target.href, "-c role=" + group);
    };
    return { admin, runtime: await as("crm_runtime"), login: await as("crm_login") };
  }

  const env = await database();
  const k = loginKit(env);
  const tenant = uuid();
  const mail = (n: string) => n + "@example.test";
  const sign = async (n: string) => {
    const token = await k.signIn(n, mail(n));
    assert.ok(token, "Mở phiên mẫu " + n);
    return token;
  };
  const inbox = async (token: string) => (await k.as(token, c => c.query("select * from sys.inbox()"))).rows;
  const decide = (token: string, item: {id:string; step:number}) =>
    k.value(token, "select sys.settle($1,$2,true,null)", [item.id, item.step]);
  const api = (token: string, query: string | object = "") => webTransaction(
    env.runtime, token, (c,m) => records(typeof query === "string"
      ? new Request("http://localhost/api/records" + query)
      : new Request("http://localhost/api/records", {method:"POST", body:JSON.stringify(query)}), c, m)
  ).catch(failure);
  const ids = async (token: string, suffix = "") => {
    const response = await api(token, suffix);
    assert.equal(response.status, 200);
    return ((await response.json()) as {id:string}[]).map(x=>x.id).sort();
  };
  await env.admin.query("select sys.first_admin($1,$2,'Quản trị mẫu')", [tenant, mail("admin")]);
  const admin = await k.confirm(await sign("admin"));
  const person = (name:string,role:string,team?:string) =>
    k.save(admin,{email:mail(name),roles:[{role,team}]});
  assert.equal(await person("gd","director"),"ok");
  const director = await k.confirm(await sign("gd"));
  const teams: { code:string; manager:string; seller:string; data:Map<string,string> }[] = [];
  for (const n of ["bac","trung"]) {
    assert.equal(await k.value(admin,"select sys.team_add($1)",[n]),"ok");
    const code = String((await k.one("select id from sys.teams where name=$1",[n])).id);
    assert.equal(await person("ql"+n,"manager",code),"PENDING");
    assert.equal(await decide(director,(await inbox(director))[0]),"approved");
    assert.equal(await person("sale"+n,"sale",code),"ok");
    teams.push({code, manager:await sign("ql"+n), seller:await sign("sale"+n), data:new Map<string,string>()});
  }
  const [a,b] = teams;
  assert.notEqual(a.code,b.code);
  const kinds = ["customer","contact","activity","deal","quote","order"];
  await t.test("Q134 · cùng tên ở hai đội, tạo đúng đội và không trả mã trùng bên ngoài",async()=>{
    for(const team of teams) for(const resource of kinds){
      const r=await api(team.seller,{op:"create",resource,title:"Mẫu nội bộ "+resource});
      assert.equal(r.status,200,resource);
      const item=await r.json();
      assert.deepEqual(item.duplicateCandidates,[]);
      assert.equal((await k.one("select team from crm.records where id=$1",[item.id])).team,team.code);
      team.data.set(resource,item.id);
    }
  });
  await t.test("Q134 · hai danh sách và hai tệp xuất chỉ có hồ sơ của đội đang dùng",async()=>{
    for (const team of teams) {
      const owned=[...team.data.values()].sort();
      assert.equal(owned.length,6);
      assert.deepEqual(await ids(team.manager),owned);
      assert.deepEqual(await ids(team.manager,"?export=1"),owned);
      assert.deepEqual(await ids(team.seller),owned);
      assert.equal((await api(team.seller,"?export=1")).status,403);
    }
    assert.deepEqual(await ids(director),[...a.data.values(),...b.data.values()].sort());
  });
  await t.test("Q134 · truy cập trực tiếp, xuất và sửa chéo đều bị chặn ở cả hai chiều",async()=>{
    for (const [own,other] of [[a,b],[b,a]]) {
      for(const id of own.data.values()) {
        assert.equal((await api(own.manager,"?id="+id)).status,200);
        for(const query of ["?id="+id,"?export=1&id="+id,{op:"update",id,title:"Mẫu sửa",version:1}]){
          const r=await api(other.manager,query);
          assert.equal(r.status,404);
          assert.equal(await r.text(),"");
        }
        assert.equal((await k.one("select version from crm.records where id=$1",[id])).version,1);
      }
    }
  });
  await t.test("Q134 · truy vấn xen kẽ giữ đúng đội và đúng phiên",async()=>{
    await Promise.all(Array.from({length:16},async(_,i)=>{
      const team=teams[i%2];
      assert.deepEqual(await ids(team.manager),[...team.data.values()].sort());
    }));
  });
  await t.test("Q134 · phiếu báo giá chỉ tới quản lý đúng đội",async()=>{
    for(const [own,other] of [[a,b],[b,a]]){
      const id=own.data.get("quote");
      assert.equal((await api(own.seller,{op:"submit",id,version:1})).status,200);
      const item=(await inbox(own.manager)).find(x=>x.kind==="quote");
      assert.ok(item);
      assert.equal((await inbox(other.manager)).some(x=>x.id===item.id),false);
      assert.equal((await api(other.manager,{op:"approve",id,version:1,level:1,accept:true})).status,404);
      await decide(own.manager,item);
      assert.equal((await k.one("select count(*)::int n from sys.decisions where approval=$1",[item.id])).n,1);
    }
  });
  await t.test("Q134 · khóa tài khoản thu hồi ngay phiên đọc và xuất",async()=>{
    const manager=(await k.people(admin)).find(p=>p.email===mail("qlbac"));
    assert.ok(manager);
    assert.equal(await k.state(admin,manager.id,manager.version,"locked"),"ok");
    for(const q of ["","?export=1","?id="+a.data.get("customer")])assert.equal((await api(a.manager,q)).status,401);
    assert.deepEqual(await ids(b.manager),[...b.data.values()].sort());
  });
});
