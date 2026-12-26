import { test } from "node:test";
import assert from "node:assert/strict";
import { seed } from "../modules/teamspace/logic/model";
import { sample } from "../modules/teamspace/flow/logic/model";
import { example, scope, impact, work } from "../modules/teamspace/flow/logic/workdesk";

const today = "2026-12-26";
const b = seed(today);
const s = sample(b,today);
test("Hồ sơ chỉ có đơn đúng người, không cấp quyền bằng góc nhìn",()=>{
  const own=scope(s,b,"VNK01");
  assert.ok(own.orders.length>0 && own.orders.length<s.orders.length);
  assert.ok(own.orders.every(o=>o.sale==="VNK01"));
  assert.equal(scope(s,b,"missing").orders.length,0);
  assert.deepEqual(work(s,b,"VNK01","hr",today),work(s,b,"VNK01","staff",today));
  assert.equal(work(s,b,"VNK01","director",today).some(t=>t.group==="staff"),false);
});
test("Bàn làm việc tách công việc theo bộ phận, không lẫn đơn minh họa",()=>{
  for(const lens of ["hr","manager","director","tech","sales","dispatch"] as const){
    const q=work(s,b,"manager",lens,today);
    assert.ok(q.length);
    assert.ok(q.every((t,i)=>!i || q[i-1].due<=t.due));
    assert.ok(q.every(t=>t.id!=="VK-026"));
    if(lens==="tech") assert.ok(q.every(t=>t.group==="task"));
    if(lens==="hr") assert.ok(q.every(t=>t.group==="staff"));
    if(lens==="dispatch") assert.ok(q.every(t=>t.group==="order"));
  }
});
test("Mô phỏng bốn trường hợp không ghi đơn, KPI hoặc công",()=>{
  const o=example(today);
  const before=JSON.stringify(o);
  assert.match(impact(o,"size",2)!.actions.join(" "),/10 bộ/);
  assert.match(impact(o,"fix",2)!.points,/một lần/);
  assert.match(impact(o,"cancel",2)!.actions.join(" "),/chưa hoàn tiền/);
  assert.match(impact(o,"shift",2)!.points,/Không ghi công/);
  assert.equal(JSON.stringify(o),before);
});
test("Đã giao một phần không dùng số lượng cũ, đã kết thúc chỉ đọc",()=>{
  const o=s.orders.find(x=>x.delivered===2)!;
  for (const count of [-1,0,1.5,3,NaN]) assert.equal(impact(o,"size",count),null);
  assert.match(impact(o,"size",1)!.actions.join(" "),/2 bộ đã giao/);
  assert.match(impact({...o,stage:"done"},"cancel",2)!.actions[0],/kết thúc/);
});
