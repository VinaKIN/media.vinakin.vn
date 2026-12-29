// Build a portable sample from tracked, browser-facing assets only.
// Run from the repository root after npm run preview:static.
import { execFileSync } from "node:child_process";
import { createHash } from "node:crypto";
import { existsSync, lstatSync, mkdirSync, readFileSync, writeFileSync, realpathSync } from "node:fs";
import { dirname, resolve, relative, sep } from "node:path";
import { fileURLToPath } from "node:url";
import { brotliCompressSync, constants } from "node:zlib";

const root = fileURLToPath(new URL("../../", import.meta.url));
const here = dirname(fileURLToPath(import.meta.url));
const out = process.argv[2] && resolve(process.argv[2]);
if (!out || existsSync(out) || !relative(root,out).startsWith(".." + sep))
  throw Error("Chọn thư mục mới bên ngoài kho mã.");
const tracked = execFileSync("git", ["ls-files","-z"], { cwd:root, encoding:"utf8", windowsHide:true }).split("\0").filter(Boolean);
const screens = [
  "index","home","business","chat","hr","marketing","marketing-v10","payroll",
  "people","settings","vinakin-id","workflow","crm-7-moc",
].map(name => name+".html");
const v5 = ["index","home","business","chat","hr","payroll","people","settings","vinakin-id","workflow","permissions"].map(name=>"v5/"+name+".html");
const guide = ["device.html","excel.html","touch.html","review.js","prepare.js","sheet.js"].map(name=>"crm-guide/"+name);
const resources = tracked.filter(name =>
  /^(?:assets\/(?:crm|logo|mascot2?|welcome)|fonts\/arimo)\/[\w./-]+\.(?:css|gif|json|png|svg|ttf|webp|txt)$/.test(name));
const entries = [...screens,...v5,...guide,...resources,"v5/v5.js","hr-sw.js","hr.webmanifest","v5/hr-sw.js","v5/hr.webmanifest"];
for (const name of entries) {
  const path=resolve(root,name);
  if(!tracked.includes(name) || !lstatSync(path).isFile() ||
    !realpathSync(path).startsWith(realpathSync(root)+sep)) throw Error("Thiếu tệp hợp lệ "+name);
}

// Keep the same Apache ECharts release as the original Marketing page.
// Verify the npm archive before extracting only the needed files.
const archive = process.argv[3] ? readFileSync(process.argv[3]) : await (async()=>{
  const res=await fetch("https://registry.npmjs.org/echarts/-/echarts-5.4.3.tgz", {redirect:"error",signal:AbortSignal.timeout(90000)});
  if(!res.ok)throw Error("Không tải được ECharts");
  return Buffer.from(await res.arrayBuffer());
})();
if(createHash("sha512").update(archive).digest("base64")!=="mYKxLxhzy6zyTi/FaEbJMOZU1ULGEQHaeIeuMR5L+JnJTpz+YR03mnnpBhbR4+UYJAgiXgpyTVLffPAjOTLkZA==")
  throw Error("Gói ECharts không đúng phiên bản đã kiểm tra.");
const vendor = part=>execFileSync("tar",["-xzOf","-","package/"+part],{input:archive,windowsHide:true,maxBuffer:3e6});
const chart="https://cdnjs.cloudflare.com/ajax/libs/echarts/5.4.3/echarts.min.js";
const sha = buf=>createHash("sha256").update(buf).digest("hex");
const records = [];
mkdirSync(out,{recursive:true});
function put(name,bytes) {
  const path=resolve(out,"site",name);
  mkdirSync(dirname(path),{recursive:true});
  writeFileSync(path,bytes,{flag:"wx"});
  const item={name,size:bytes.length,sha256:sha(bytes)};
  if(/\.(html|js|css|json|svg|webmanifest)$/.test(name)&&bytes.length>1024){
    const compressed=brotliCompressSync(bytes,{params:{[constants.BROTLI_PARAM_QUALITY]:5}});
    writeFileSync(path+".br",compressed,{flag:"wx"});
    item.br=sha(compressed);
  }
  records.push(item);
}
for(const file of entries.sort()){
  let raw=readFileSync(resolve(root,file));
  if(/\.(?:html|css|js|json|txt|webmanifest|svg)$/.test(file))
    raw=Buffer.from(raw.toString("utf8").replaceAll("\r\n","\n"));
  if(file.endsWith(".html")){
    let page=raw.toString("utf8").replaceAll(chart, "/vendor/echarts.min.js");
    if(/<script\b[^>]*\bsrc=["']https?:/i.test(page))throw Error("Còn mã tải từ xa trong "+file);
    // A few standalone review forms use the optional HTML head end tag.
    // Marketing limits scripts with a page-specific CSP. Preserve its policy
    // and the exact bytes of the approved script; use a CSS-only notice.
    // The attendance service worker also needs the notice when offline.
    const embeddedNotice=["marketing.html","marketing-v10.html","hr.html","v5/hr.html"].includes(file);
    const notice=embeddedNotice
      ? '<style id="preview-note">@keyframes vkTrialHide{to{visibility:hidden}}html::after{content:"Bản dùng thử · Không nhập dữ liệu thật";position:fixed;left:50%;transform:translateX(-50%);bottom:calc(env(safe-area-inset-bottom, 0px) + 12px);z-index:2147483600;pointer-events:none;max-width:calc(100vw - 32px);width:max-content;padding:8px 14px;background:#102b4df2;color:#fff4dc;border:1px solid #d3b276;border-radius:12px;text-align:center;font:600 12px/1.5 system-ui;animation:vkTrialHide 0s 5.5s forwards}</style>'
      : '<script src="/preview-note.js" defer></script>';
    if(embeddedNotice)page=page.replace(/<title>/i,"$&Bản thử · ");
    const note='<meta name="robots" content="noindex,nofollow">'+notice;
    if (/<\/head>/i.test(page)) page=page.replace(/<\/head>/i,note+"$&");
    else if (/<meta\s+charset=[^>]*>/i.test(page))
      page=page.replace(/<meta\s+charset=[^>]*>/i,"$&"+note);
    else throw Error("Thiếu phần đầu trang "+file);
    raw=Buffer.from(page);
  }
  put(file,raw);
}
put("preview-note.js",Buffer.from(readFileSync(resolve(here,"preview-note.js"),"utf8").replaceAll("\r\n","\n")));
put("vendor/echarts.min.js",vendor("dist/echarts.min.js"));
for(const file of ["LICENSE","NOTICE","licenses/LICENSE-d3"])
  put("vendor/"+file.split("/").pop()+".txt",vendor(file));
const release={mode:"preview",id:sha(JSON.stringify(records)).slice(0,16),files:records};
writeFileSync(resolve(out,"release.json"),JSON.stringify(release,null,2)+"\n");
for (const file of ["compose.yaml","Dockerfile",".dockerignore","server.mjs","check.mjs","README.md"])
  writeFileSync(resolve(out,file),readFileSync(resolve(here,file),"utf8").replaceAll("\r\n","\n"));
console.log(JSON.stringify({release:release.id,files:records.length,pages:records.filter(x=>x.name.endsWith(".html")).length,bytes:records.reduce((n,r)=>n+r.size,0)}));
