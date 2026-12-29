// Read-only preview. No filesystem path is constructed from a request.
import { createServer } from "node:http";
import { readFileSync, lstatSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { createHash } from "node:crypto";
import { extname } from "node:path";
const env=process.env;
if(env.VINAKIN_MODE!=="preview" || Object.keys(env).some(key=>/^(CRM_|DATABASE_URL$|POSTGRES_|REDIS_URL$)/.test(key)))
  throw Error("Chỉ nhận cấu hình chạy thử. Không gắn các biến dữ liệu thật.");
const manifest=JSON.parse(readFileSync(new URL("release.json",import.meta.url),"utf8"));
const sha=buf=>createHash("sha256").update(buf).digest("hex");
if(manifest.mode!=="preview"||sha(JSON.stringify(manifest.files)).slice(0,16)!==manifest.id)
  throw Error("Danh mục bản thử không hợp lệ.");
const types={
  ".html":"text/html; charset=utf-8",".css":"text/css; charset=utf-8",".js":"text/javascript; charset=utf-8",
  ".png":"image/png",".gif":"image/gif",".ttf":"font/ttf",".webp":"image/webp",".svg":"image/svg+xml",
  ".webmanifest":"application/manifest+json",".json":"application/json",".txt":"text/plain; charset=utf-8"
};
function load(name,expected) {
  const file=fileURLToPath(new URL("./site/"+name,import.meta.url));
  if(!lstatSync(file).isFile())throw Error("Tệp không hợp lệ");
  const data=readFileSync(file);
  if(sha(data)!==expected)throw Error("Sai nội dung bản thử "+name);
  return data;
}
const pages=new Map();
for(const {name,sha256,br} of manifest.files) {
  const mime=types[extname(name)];
  if(!mime||!/^[\w./-]+$/.test(name)||name.includes("..")||name.startsWith("/")||pages.has("/"+name))
    throw Error("Đường dẫn bản thử không hợp lệ.");
  pages.set("/"+name,{mime,data:load(name,sha256),br:br&&load(name+".br",br)});
}
for(const name of ["home","index","workflow","business","people","payroll","hr","marketing","chat","settings"])
  if(!pages.has("/"+name+".html"))throw Error("Thiếu trang "+name);
const headers={
  "X-Content-Type-Options":"nosniff","X-Frame-Options":"SAMEORIGIN","Referrer-Policy":"no-referrer",
  "X-Robots-Tag":"noindex, nofollow","Cache-Control":"no-store","X-VinaKIN-Preview":manifest.id,
  "Content-Security-Policy":"default-src 'self'; script-src 'self' 'unsafe-inline' blob:; style-src 'self' 'unsafe-inline'; font-src 'self' data:; img-src 'self' data: blob:; media-src 'self' blob: data:; connect-src 'self' blob: data:; frame-src 'self' blob:; worker-src 'self' blob:; object-src 'none'; form-action 'self'; frame-ancestors 'self'; base-uri 'self'"
};
const health=Buffer.from(JSON.stringify({mode:"preview",release:manifest.id,files:pages.size}));
const server=createServer((req,res)=>{
  const path=(req.url||"").split("?",1)[0];
  if(req.method!=="GET"&&req.method!=="HEAD")return res.writeHead(405,{...headers,Allow:"GET, HEAD"}).end();
  if(path==="/")return res.writeHead(302,{...headers,Location:"/home.html"}).end();
  const page=path==="/healthz"?{mime:types[".json"],data:health}:pages.get(path);
  if(!page)return res.writeHead(404,headers).end();
  const useBr=page.br && (req.headers["accept-encoding"]||"").split(",").some(s=>s.trim()==="br");
  const body=useBr?page.br:page.data;
  res.writeHead(200,{...headers,"Content-Type":page.mime,"Content-Length":body.length,
    Vary:"Accept-Encoding",...(useBr&&{"Content-Encoding":"br"})});
  res.end(req.method==="HEAD"?undefined:body);
});
const port=Number(env.PORT||8080);
if(!Number.isInteger(port)||port<0||port>65535)throw Error("Cổng không hợp lệ");
server.listen(port,env.VINAKIN_CONTAINER==="1"?"0.0.0.0":"127.0.0.1",()=>{
  console.log("VinaKIN preview "+manifest.id+" port "+server.address().port);
});
for(const sig of ["SIGTERM","SIGINT"])process.once(sig,()=>server.close());
