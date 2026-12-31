import { test } from "node:test";
import assert from "node:assert/strict";
import {createServer} from "node:http";
import {readFile} from "node:fs/promises";
import {createRequire} from "node:module";
import {once} from "node:events";
const {chromium}=createRequire(import.meta.url)(process.env.VK_PLAYWRIGHT||"playwright-core");
async function browserPage(t){
 const base=process.env.PEOPLE_PUBLIC;
 if(base)assert.equal(base,"https://media.vinakin.vn");
 const server=createServer(async(req,res)=>{
 const path=new URL(req.url,"http://localhost").pathname.slice(1);
 try{
 if(!/^(?:[a-z0-9-]+\.html|(?:assets|fonts)\/[a-zA-Z0-9._/-]+)$/.test(path)||path.includes(".."))throw Error();
 const data=await readFile(path);
 const mime={html:"text/html; charset=utf-8",css:"text/css",svg:"image/svg+xml",webp:"image/webp",gif:"image/gif",png:"image/png",ttf:"font/ttf",js:"text/javascript",woff2:"font/woff2"};
 res.writeHead(200,{"Content-Type":mime[path.split(".").pop()]||"application/octet-stream"});res.end(data)
 }catch{res.writeHead(404);res.end()}
 });
 if(!base){server.listen(0,"127.0.0.1");await once(server,"listening");t.after(()=>{server.closeAllConnections();server.close()})}
 const origin=base||"http://127.0.0.1:"+server.address().port;
 const browser=await chromium.launch({headless:true,executablePath:process.env.CHROME_BIN});t.after(()=>browser.close());
 const context=await browser.newContext({viewport:{width:1280,height:870},serviceWorkers:"block"});
 const p=await context.newPage();p.setDefaultTimeout(28000);
 const issues=[];
 p.on("pageerror",e=>issues.push(e.message.slice(0,110)));
 await context.route("**/*",async route=>{
 const url=new URL(route.request().url());
 if(url.protocol.startsWith("http")&&(url.origin!==origin||route.request().method()!=="GET")){issues.push(url.origin);return route.abort()}
 return route.continue()
 });
 async function open(path){await p.goto(origin+"/"+path,{waitUntil:"domcontentloaded"});}
 async function shot(name){
 if(process.env.PEOPLE_SHOTS)await p.screenshot({animations:"disabled",path:process.env.PEOPLE_SHOTS+"/c6-"+name+".png"});
 }
 async function fits(w){await p.setViewportSize({width:w,height:870});await p.evaluate(()=>document.fonts.ready);assert.ok(await p.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1),String(w)+"px");}
 const btn=name=>p.getByRole("button",{name,exact:true});
 t.after(()=>{assert.deepEqual(issues,[])});
 return {p,open,btn,shot,fits}
}
test("Q75 · đề xuất kèm tệp, duyệt ba cấp, chuyển sang Workflow, nhập Excel tại Thêm nhân viên", {timeout:180000},async t=>{
 const {p,open,btn,shot,fits}=await browserPage(t);
 await open("people.html?tab=proposals");
 await btn("Tạo đề xuất").waitFor();
 assert.equal(await btn("Trình bày").count(),0);
 await btn("Tạo đề xuất").click();await btn("Web & Marketing").click();
 const form=p.locator(".dx-create");
 await form.locator("[name=title]").fill("Thiết kế tài liệu");
 await form.locator("[name=amount]").fill("5000000");
 await form.locator("[name=note]").fill("Tài liệu huấn luyện");
 await form.locator("[name=due]").fill("2026-12-31");
 await form.locator("[type=file]").setInputFiles({name:"mau.pdf",mimeType:"application/pdf",buffer:Buffer.from("%PDF-1.4\n%%EOF")});
 await form.getByText("Năm triệu đồng").waitFor();await shot("create");
 await btn("Gửi duyệt").click();
 const row=p.locator(".dx-open").filter({hasText:"Thiết kế tài liệu"});
 await row.waitFor();await shot("list");
 for(const w of [320,390,768,1280]){await fits(w);if(w===390)await shot("mobile")}
 assert.equal(await p.getByLabel("Vai trò đề xuất").count(),0);
 for(const actor of ["manager","accounting","director"]){
  await open("people.html?tab=proposals&seat="+actor);await row.click();
 await p.locator(".dx-detail").getByText(/Tài liệu 1/).waitFor();
 if(actor==="manager"){await shot("details");await btn("Trả lại").click();await p.getByText(/Cần nêu lý do/).waitFor();}
 await btn("Chấp thuận").click();await p.locator("dialog[open]").waitFor({state:"hidden"});
 }
 const state=await p.evaluate(()=>JSON.parse(localStorage.getItem("vk.workflow.plan.3")));
 assert.equal(state.requests[0].status,"done");assert.equal(state.jobs.filter(j=>j.source===state.requests[0].id).length,1);
 await open("workflow.html?tab=requests&role=NV000001");
 await p.getByText("Thiết kế tài liệu",{exact:true}).first().waitFor();
 await open("people.html");await p.locator(".pp-heading").getByText("Thêm nhân viên").click();
 await p.locator("dialog").getByRole("button",{name:"Nhập Excel"}).click();
 assert.equal(await btn("Chuyển sang Excel").count(),0);
 await p.getByRole("heading",{name:/Nhập Excel ·/}).waitFor();
 assert.equal(new URL(p.url()).searchParams.get("excel"),"list");
});
test("Q99 · thông báo có kiểm duyệt đến các ứng dụng, lọc và đọc trên điện thoại", {timeout:175000},async t=>{
 const {p,open,btn,shot,fits}=await browserPage(t);
 await open("people.html?tab=notices");
 await btn("Soạn thông báo").click();await p.locator("select[name=kind]").selectOption("Chính sách bán hàng");
 await p.locator("[name=subject]").fill("Chính sách tháng mới");await p.locator("[name=body]").fill("Xem nội dung trong CRM Kinh doanh.");
 await btn("Gửi Giám đốc duyệt").click();await p.locator(".dx-queue").waitFor();
 assert.equal(await p.locator(".dx-news").count(),0);
 assert.equal(await p.getByLabel("Vai trò thông báo").count(),0);
 await open("people.html?tab=notices&seat=director");await btn("Duyệt và đăng").click();
 await p.locator(".dx-news").getByText("Chính sách tháng mới").waitFor();await shot("news");
 await fits(390);await btn("Đánh dấu đã đọc").click();await btn("Chỉ chưa đọc").click();
 assert.equal(await p.locator(".dx-news").count(),0);
 for(const app of ["home","hr","business","workflow","chat","payroll","people"]){
 await open(app+".html");console.log("Mở chuông",app);
 await fits(1280);
 const bell=p.locator('button[title="Thông báo"]:visible,button.vn-bell:visible,button[aria-label="Thông báo"]:visible').first();
 await bell.click();await p.locator(".vn-system-line:visible").first().waitFor();
 await fits(390);
 }
});

test("Q80 · chờ thẻ khác nhả khóa trước khi hiện danh sách nhân viên mới", {timeout:120000}, async t=>{
 const {p,open,btn}=await browserPage(t);
 await open("people.html?sample=248&tab=list&view=new");
 const peer=await p.context().newPage();
 await peer.goto(new URL("people.html?sample=248",p.url()).href);
 await peer.evaluate(()=>new Promise(resolve=>{
   void navigator.locks.request("vk.people.presentation.1",()=>new Promise(finish=>{
     window.releasePeople=finish; resolve(true)
   }));
 }));
 const dialog=p.locator("dialog[open]").last();
 const field=k=>dialog.locator("[name="+k+"]");
 const values={id:"UV-C6",name:"Người kiểm tra",title:"Chuyên viên",position:"Thiết kế",department:"Phòng mẫu",joined:"2026-10-15",phone:"0900000109",workEmail:"uv-c6@example.test",team:"Tổ thiết kế"};
 for(const [k,v] of Object.entries(values))await field(k).fill(v);
 await field("org").selectOption("VP");await field("manager").selectOption("NS001");
 await btn("Lưu hồ sơ").click();
 await dialog.getByRole("status").filter({hasText:"Đang lưu hồ sơ"}).waitFor();
 assert.ok(await btn("Lưu hồ sơ").isDisabled());
 assert.equal(await p.locator(".pp-list:visible").count(),0);
 await peer.evaluate(()=>window.releasePeople());
 await p.locator(".pp-list").waitFor();
 const count=await p.evaluate(()=>JSON.parse(localStorage.getItem("vk.people.presentation.1")).staff.filter(x=>x.id==="UV-C6").length);
 assert.equal(count,1);
});

test("Nhóm thiếu người → đề xuất có nội dung sẵn → duyệt → việc trong Workflow", {timeout:120000},async t=>{
 const {p,open,btn,fits}=await browserPage(t);
 await open("people.html?tab=dashboard");
 await btn("Định biên nhóm").click();
 const target=p.getByLabel("Chỉ tiêu BAN LÃNH ĐẠO");
 await target.fill("5");
 await btn("Lưu định biên").click();
 await p.locator("dialog[open]").waitFor({state:"hidden"});
 await btn("Định biên nhóm").click();
 await btn("Đề xuất bổ sung").click();
 const form=p.locator(".dx-create");
 await fits(390);
 assert.equal(await form.locator("[name=title]").inputValue(),"Bổ sung nhân sự");
 assert.match(await form.locator("[name=note]").inputValue(),/BAN LÃNH ĐẠO · Cần bổ sung 2 người/);
 await btn("Gửi duyệt").click();
 await p.locator("dialog[open]").waitFor({state:"hidden"});
 await open("people.html?tab=proposals&seat=manager&box=4");
 await p.locator(".dx-open").filter({hasText:"Bổ sung nhân sự"}).first().click();
 await btn("Chấp thuận").click();
 await p.locator("dialog[open]").waitFor({state:"hidden"});
 await open("workflow.html?tab=work");
 await p.getByText("Thực hiện · Bổ sung nhân sự",{exact:true}).first().waitFor();
 const data=await p.evaluate(()=>JSON.parse(localStorage.getItem("vk.teamspace.preview.1")));
 assert.equal(data.directory.teamTargets.VK_BLD,5);
 assert.equal(data.staff.length,25);
});

test("Điều phối kiểm tra lại dữ liệu nhân sự khi lưu ở hai tab", {timeout:120000},async t=>{
 const {p,open,btn}=await browserPage(t);
 await open("workflow.html?tab=work&view=new&unit=dispatch");
 const f=p.locator("dialog[open]");
 await f.locator("[name=title]").fill("Khảo sát");
 await f.locator("[name=project]").fill("Dự án thử");
 await f.locator("[name=owner]").selectOption({index:1});
 const other=await p.context().newPage();
 await other.goto(new URL("people.html?tab=groups&life=capacity",p.url()).href);
 await other.getByLabel("Chỉ tiêu BAN LÃNH ĐẠO").fill("4");
 await other.getByRole("button",{name:"Lưu định biên"}).click();
 await other.locator("dialog[open]").waitFor({state:"hidden"});
 await btn("Giao việc").click();
 await p.getByText(/Danh sách nhân sự đã thay đổi/).first().waitFor();
 assert.equal(await p.evaluate(()=>localStorage.getItem("vk.workflow.plan.3")),null);
 await other.close();
});
