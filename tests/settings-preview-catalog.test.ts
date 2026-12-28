import {test} from "node:test";
import assert from "node:assert/strict";
import {assertAdmin,authorize,code,columns,inScope,rank,title,unique,values} from "../modules/settings/logic/preview-catalog";

test("Thiết lập V5.1 · chỉ Admin đang hoạt động được cấu hình danh mục",()=>{
  assert.doesNotThrow(()=>assertAdmin(true,"admin"));
  for(const base of ["manager","director","hr","sale",""]) assert.throws(()=>assertAdmin(true,base));
  assert.throws(()=>assertAdmin(false,"admin"));
});
test("Mã duy nhất, tên chuẩn hóa và thứ tự hợp lệ",()=>{
  assert.equal(code(" ct_mb-1 ",[]),"CT_MB-1");
  assert.throws(()=>code("ct_mb-1",["CT_MB-1"]));
  for(const value of ["__proto__","a/b","B.2","Hồ sơ","x"]) assert.throws(()=>code(value,[]));
  assert.equal(title("  Đội  thi công "),"Đội thi công");
  assert.throws(()=>unique("doi Thi Cong",["Đội thi công"]));
  assert.throws(()=>title("<b>x</b>"));
  for(const value of ["","0","-1","1.2","NaN"])assert.throws(()=>rank(value));
  assert.equal(rank("1"),1);
});
test("Thêm cột giữ kiểu cũ, chống trùng cột và kiểm tra dữ liệu trước khi ghi",()=>{
  const prev=columns(["Mã khung"],["text"]);
  assert.throws(()=>columns(["A"],["number"],prev));
  assert.throws(()=>columns(["Mã","ma"],["text","date"]));
  assert.throws(()=>columns([],[],prev));
  const next=columns(["Mã cửa","Số lượng","Ngày"],["text","number","date"],prev);
  assert.deepEqual(values(next,["  C1 ","12","2028-02-29"]),["C1","12","2028-02-29"]);
  assert.throws(()=>values(next,["C1","x",""]));
  assert.throws(()=>values(next,["C1","2","2027-02-29"]));
  assert.throws(()=>values(next,["","2",""]));
});
test("Q133 và Q134 · quyền theo cá nhân và đội không cộng dồn",()=>{
  const viewer={id:"NV01",team:"B1"},peer={id:"NV02",team:"B1"},other={id:"NV03",team:"T1"};
  assert.ok(inScope(viewer,viewer,0));
  assert.ok(!inScope(viewer,peer,0));
  assert.ok(inScope(viewer,peer,1));
  assert.ok(!inScope(viewer,other,1));
  assert.ok(!inScope(viewer,other,2));
  assert.ok(inScope(viewer,other,3));
  assert.ok(!inScope(viewer,other,4));
});
test("Bảng tùy chỉnh chặn thao tác khi tạm ngừng, thiếu Chi tiết hoặc không được cấp",()=>{
  const actor={active:true,admin:false};
  assert.equal(authorize(actor,"2",{ops:"012",scope:1},true),1);
  assert.throws(()=>authorize(actor,"2",{ops:"02",scope:1},true));
  assert.throws(()=>authorize(actor,"3",{ops:"012",scope:1},true));
  assert.throws(()=>authorize(actor,"1",{ops:"0123",scope:1},false));
  assert.throws(()=>authorize({...actor,active:false},"1",{ops:"0123",scope:1},true));
});
