import { test } from "node:test";
import assert from "node:assert/strict";
import { createRequire } from "node:module";
import { existsSync, readFileSync } from "node:fs";
type Dealer = {id:string};
type State = {elapsed:number; slot:string|null; web:boolean; call:boolean; replied:boolean; events:{a:string;note:string}[]};
const load=createRequire(import.meta.url);
const {initial,step,replay,next,reason,dealers}:{
 initial():State; step(s:State,a:string):State; replay(actions:string[]):State;
 next(s:State):Dealer|undefined; reason(s:State,d:Dealer):string; dealers:Dealer[];
}=load("../crm-guide/ban-hang/transfer.js");
test("Mốc 4 · Giữ đường dẫn cũ và tiếp tục được tại bài thực hành",()=>{
 type Rows = {choice:string;note:string}[];
 const ui:{
 stages:{steps:string[][]}[];reviewSteps(n:number):string[][];
 readState(s:null):Rows;backupReview(s:Rows,i:number,j:number):string;
 parseReview(s:string):{state:Rows;current:number;part:number};
 }=load("../crm-guide/review.js");
 const steps=ui.reviewSteps(3);
 assert.deepEqual(steps.slice(0,6),ui.stages[3].steps);
 assert.equal(steps[6][1],"crm-guide/ban-hang/index.html");
 const state=ui.readState(null);
 state[3].note="Xem lại công trình";
 for(const part of [5,6]){
 const restored=ui.parseReview(ui.backupReview(state,3,part));
 assert.deepEqual(restored.state,state);
 assert.deepEqual([restored.current,restored.part],[3,part]);
 }
 const dir="crm-guide/ban-hang/";
 for(const file of ["trials.js","trials.css","transfer.js","index.html"])
 assert.doesNotMatch(readFileSync(dir+file,"utf8"),/https?:|localhost|127\.0\.0\.1|fetch\(/);
 for(const page of ["project","dealer"])for(const width of [1280,390])
 for(const shot of ["ghi","giao","thu",...(page==="project"?["bao-gia","quyen"]:[])])
 assert.ok(existsSync(dir+"anh/"+page+"-"+width+"-"+shot+".jpg"));
});
const both=['web','call'],sent=[...both,'send'];
test('Q33 · Phải có đồng ý trên web và hỏi lại khi gọi, không nhận chứng cứ thay thế',()=>{
  assert.throws(()=>step(initial(),'send'));assert.throws(()=>step(initial(),'call'));
  assert.throws(()=>replay(['web','send']));assert.throws(()=>replay(['web','web']));
  assert.equal(replay(sent).slot,'DL-01');
  assert.throws(()=>replay([...sent,'send']));
  assert.throws(()=>replay([...sent,'won']));
});
test('Q32 · Chọn gần nhất trong tập đang hoạt động, cùng địa bàn và hãng',()=>{
  assert.equal(next(initial())?.id,'DL-01');
  assert.deepEqual(dealers.slice(2).map(d=>reason(initial(),d)),['Đã tạm dừng','Khác thương hiệu','Khác tỉnh, thành']);
});
test('Q32 · Đúng 24 giờ còn phản hồi được, phút tiếp theo đổi đại lý và hết danh sách thì dừng',()=>{
  const edge=replay([...sent,...Array(24).fill('plus')]);
  assert.equal(edge.elapsed,1440);assert.equal(edge.slot,'DL-01');
  assert.equal(step(edge,'reply').replied,true);
  const redirected=step(edge,'tick');
  assert.deepEqual([redirected.slot,redirected.elapsed],['DL-02',0]);
  const {events:manual,...afterTicks}=redirected;
  const {events:fast,...afterJump}=replay([...sent,'late']);
  assert.deepEqual(afterTicks,afterJump);
  assert.deepEqual([manual.length,fast.length],[28,4]);
  assert.equal(manual.at(-1)?.note,fast.at(-1)?.note);
  const empty=step(redirected,'late');
  assert.equal(empty.slot,null);assert.equal(next(empty),undefined);
  for(const a of ['reply','won','send'])assert.throws(()=>step(empty,a));
});
test('Q33 · Từ chối hoặc rút giữa chừng không thể tiếp tục chia sẻ',()=>{
  for(const sequence of [['reject'],['web','reject'],[...both,'withdraw'],[...sent,'withdraw'],[...sent,'reply','withdraw']]){
    const s=replay(sequence);
    assert.deepEqual([s.web,s.call,s.slot],[false,false,null]);
    for(const a of ['reply','send','won','late'])assert.throws(()=>step(s,a));
  }
});
test('Q32 · Kết quả chỉ một lần sau phản hồi, đọc lại đúng thứ tự',()=>{
  for(const end of ['won','lost']){
    const s=replay([...sent,'late','reply',end]);
    assert.deepEqual(s,replay(s.events.map(e=>e.a)));assert.equal(s.slot,'DL-02');
    assert.throws(()=>step(s,end));assert.throws(()=>step(s,'late'));
  }
  assert.throws(()=>replay(['__proto__']));assert.throws(()=>replay(['reply']));
});
