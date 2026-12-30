import test from "node:test";
import assert from "node:assert/strict";
import { restrictRow, privilegedRow, assignable, moveItem, handover, sensitive } from "../modules/settings/logic/operations-preview";

test("Chỉ chủ vận hành được xem và xuất toàn công ty, không lập hay duyệt nghiệp vụ", () => {
  assert.deepEqual(privilegedRow(10, true, ["Lương"]), {ops:"015",scope:3,metrics:["Lương"]});
  assert.equal(privilegedRow(10, false, ["Lương"]).ops, "");
  assert.equal(privilegedRow(0, false, ["Khách"]).ops, "");
  assert.equal(privilegedRow(13, true, []).ops, "0123456");
  assert.equal(privilegedRow(12, false, []).ops, "01");
});
test("Phòng và cá nhân chỉ thu hẹp quyền, không thể phục hồi quyền đã bị chặn", () => {
  const row = {ops:"01234",scope:2,metrics:["A","B"]};
  assert.deepEqual(restrictRow(row, {ops:"01256",scope:1,metrics:["A"]},{ops:"01345",scope:3,metrics:["A","B"]}), {ops:"01",scope:1,metrics:["A"]});
  assert.deepEqual(restrictRow(row, {ops:"234",scope:3,metrics:["A"]}), {ops:"",scope:0,metrics:[]});
  assert.equal(restrictRow(row,undefined,{ops:"12",scope:0,metrics:["A"]}).metrics.length,0);
  assert.equal(row.ops,"01234");
});
test("Chỉ định đúng đội và ứng dụng, còn hạn, không tự giao hoặc cấp vượt", () => {
  const actor={id:"QL",team:"B1"}, other={id:"A",team:"B1"};
  const grant={team:"B1",apps:[0],end:"2026-12-30"};
  const check=(target=other,a=0,ops="01",date="2026-12-30")=>assignable(actor,target,grant,a,"012",ops,date);
  assert.ok(check());
  assert.ok(!check(actor) && !check({...other,team:"T1"}) && !check(other,1) && !check(other,0,"014") && !check(other,0,"01","2026-12-31"));
});
test("Sắp xếp không đổi quyền. Quyền thường, chuyển chủ và quyền cao đi đúng luồng",()=>{
  const old=["a","b","c"];
  assert.deepEqual(moveItem(old,2,0),["c","a","b"]);
  assert.deepEqual(old,["a","b","c"]);
  assert.equal(sensitive("role",["sale"]),false);
  assert.equal(sensitive("person",["hr"]),true);
  assert.equal(sensitive("owner",[]),true);
  const base={owner:"AD",backup:"AP",rev:2};
  assert.deepEqual(handover(base,"AP","AP","GD",2),{owner:"AP",backup:"AD",rev:3});
  for(const args of [["AP","AP","AP",2],["AP","X","GD",2],["AP","AP","GD",1],["AD","AD","GD",2],["AP","AP","AD",2]] as const)
    assert.throws(()=>handover(base,args[0],args[1],args[2],args[3]));
});
