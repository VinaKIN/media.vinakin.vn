import { readFileSync } from "node:fs";
import { createHash } from "node:crypto";
import assert from "node:assert/strict";
const build=JSON.parse(readFileSync(new URL("release.json",import.meta.url),"utf8"));
const origin="http://127.0.0.1:"+Number(process.env.PORT||8080);
const request=(path,options={})=>fetch(origin+path,{signal:AbortSignal.timeout(6000), redirect:"manual", ...options});
const health=await request("/healthz");
assert.equal(health.status,200);
assert.deepEqual(await health.json(),{mode:"preview",release:build.id,files:build.files.length});
if(process.argv.includes("--health"))process.exit(0);
const root=await request("/");
assert.equal(root.status,302);
assert.equal(root.headers.get("location"),"/home.html");
let html=0;
for (const item of build.files) {
  const r=await request("/"+item.name,{headers:{"Accept-Encoding":"br"}});
  assert.equal(r.status,200,item.name);
  assert.equal(r.headers.get("x-vinakin-preview"),build.id);
  if(item.br)assert.equal(r.headers.get("content-encoding"),"br",item.name);
  const body=Buffer.from(await r.arrayBuffer());
  assert.equal(createHash("sha256").update(body).digest("hex"),item.sha256,item.name);
  if(item.name.endsWith(".html")){
    html++;
    if(["marketing.html","marketing-v10.html","hr.html","v5/hr.html"].includes(item.name)){
      assert.ok(body.includes('<style id="preview-note">') && body.includes("Bản dùng thử"),item.name);
      assert.ok(!body.includes("/preview-note.js"),item.name);
    } else assert.ok(body.includes("/preview-note.js"),item.name);
    if(item.name==="workflow.html")assert.ok(body.includes("allDuplicates"),"Thiếu cảnh báo Workflow");
  }
}
for(const path of ["/README.md","/server.mjs","/release.json","/package.json","/api/health","/api/records","/db/001_core.sql"])
  assert.equal((await request(path)).status,404,path);
assert.equal((await request("/home.html",{method:"POST"})).status,405);
assert.equal((await request("/workflow.html?studio=flows",{method:"HEAD"})).status,200);
console.log("OK",build.id,html,"HTML,",build.files.length,"files");
