'use strict';
const model=transferModel;
const $=id=>document.getElementById(id);
const key='vk.crm77.transfer.trial.v1';
let state=model.initial(),page='home',picture='thu',size='1280',restoreIssue=false;
const label={home:'Chủ nhà',project:'Công trình',dealer:'Đại lý'};
try{state=model.replay(JSON.parse(sessionStorage.getItem(key)||'[]'))}catch{restoreIssue=true}
function notice(msg){$('message').textContent=msg}
function apply(a){
  try{
    const s=a==='again'?model.initial():model.step(state,a);
    state=s;
    try{sessionStorage.setItem(key,JSON.stringify(s.events.map(e=>e.a)));restoreIssue=false}catch{restoreIssue=true}
    render();
    notice((s.events.at(-1)?.note||'Bắt đầu lượt mới')+(restoreIssue?' · Chưa lưu được trên thiết bị.':''));
    const target=document.querySelector('.primary[data-action]:not(:disabled)')||document.querySelector('[data-action="again"]');
    target?.focus({preventScroll:true});
  }catch(e){notice(e.message)}
}
const action=(a,primary=false,disabled=false)=>'<button data-action="'+a+'" class="'+(primary?'primary':'')+'" '+(disabled?'disabled':'')+'>'+(a==='again'?'Thử lại':model.labels[a])+'</button>';
const logTime=m=>String(Math.floor(m/60)).padStart(2,'0')+':'+String(m%60).padStart(2,'0');
function homeowner(){
 const s=state,wait=s.slot&&!s.replied,ready=s.web&&s.call&&!s.slot&&model.next(s);
 const status=s.closed||(!s.web?'Chờ biểu mẫu':!s.call?'Chờ cuộc gọi':s.replied?'Chờ kết quả':wait?'Đã chuyển':ready?'Đủ xác nhận':'Chờ quản lý');
 const item=(n,title,sub,ok)=>'<div class="tick '+(ok?'ok':'')+'"><span class="icon">'+(ok?'✓':n)+'</span><div><h3>'+title+'</h3><p class="sub">'+sub+'</p></div></div>';
 let flow='';
 if(s.closed){
   const result=s.replied?'Đại lý '+s.slot+' · '+s.closed+'. Kết quả mẫu không ghi doanh số.':'Đã dừng chuyển thông tin. Lịch sử bên dưới giữ lại các bước đã thử.';
   flow='<div class="notice">'+result+'</div>';
 }else if(!s.call){
   flow=item(1,'Đồng ý trên biểu mẫu',s.web?'Đã cho phép chuyển thông tin tới đại lý.':'Cần khách đồng ý riêng cho việc chuyển thông tin.',s.web)+
   item(2,'Xác nhận lại qua cuộc gọi','Sale hỏi lại cùng mục đích và ghi nhận câu trả lời.',s.call)+
   '<div class="actions">'+action(s.web?'call':'web',true)+action('reject')+'</div><div class="notice warn">Chưa được chia sẻ thông tin khách.</div>';
 }else if(s.replied){
   flow=item(3,'Đã nhận phản hồi từ '+s.slot,'Chọn kết quả do đại lý báo lại.',true)+'<div class="actions">'+action('won',true)+action('lost')+'</div>';
 }else if(wait){
   flow=item(3,'Đã chuyển tới '+s.slot,'Đồng hồ thử tính theo giờ liên tục.',true)+
    '<div class="notice '+(s.elapsed>=1380?'warn':'')+'"><strong>Còn '+logTime(1440-s.elapsed)+'</strong> (giờ và phút) · Sau 24 giờ chuyển cho đại lý khác.</div><div class="actions">'+action('reply',true)+action('plus')+action('late')+'</div>';
 }else if(ready){
   flow=item(2,'Đã có cả hai xác nhận','Đề xuất điểm gần nhất đang hoạt động, cùng địa bàn và thương hiệu.',true)+
    '<div class="notice"><b>'+ready.id+' · '+ready.district+'</b> &nbsp; '+ready.km.toLocaleString('vi-VN')+' km</div><div class="actions">'+action('send',true)+'</div>';
 }else flow='<div class="notice warn">Đã hết đại lý phù hợp. Chờ quản lý phân công. Không chuyển lại cho điểm đã quá hạn.</div>';
 const history=s.events.slice().reverse().map(e=>'<li><time>+'+logTime(e.time)+'</time><span>'+e.note+'</span></li>').join('');
 return '<div class="cols"><div class="flow"><article class="card flow"><div class="head"><div><h2>Chuyển yêu cầu tới đại lý</h2><p class="sub">KH-103 · CH-250 · TP.HCM · GERTIO</p></div><span class="pill">'+status+'</span></div>'+flow+
 '<div class="actions">'+(s.call&&!s.closed?action('withdraw'):'')+action('again',false,!s.events.length)+'<a target="_blank" rel="noopener" href="../../business.html#crm-customers?view=KH-103&amp;full=1">Hồ sơ gốc ↗</a></div></article>'+
 '<details class="card"><summary>Đại lý theo địa bàn · 5 điểm mẫu</summary>'+model.dealers.map(d=>'<div class="line"><span><b>'+d.id+'</b> · '+d.district+'<br><small>'+d.brand+' · '+d.km.toLocaleString('vi-VN')+' km</small></span><small>'+(model.reason(s,d)||'Phù hợp')+'</small></div>').join('')+'</details></div>'+
 '<aside class="card flow"><div class="head"><h2>Nhật ký thử</h2><span class="pill">'+s.events.length+' bước</span></div>'+(history?'<ol class="log">'+history+'</ol>':'<p>Chọn thao tác đầu tiên để bắt đầu. Thời gian được tính từ lúc thử.</p>')+
 '<p>Dữ liệu và khoảng cách giả định. Thử trên thẻ trình duyệt này, không gửi thông tin ra ngoài và không sửa hồ sơ gốc.</p></aside></div>';
}
function sales(){
 const project=page==='project';
 const stats=project?['28.512.000','10.000.000','18.512.000']:['4.320.000','4.320.000','0'];
 const items=project?[
 ['Cơ hội · CH-253','Nhà thầu KH-101. Kiểm tra nhu cầu, phương án kỹ thuật và tồn trước khi trình.'],
 ['Báo giá · BG-126','30.000.000 đ, giảm 12% còn 26.400.000 đ. VAT 8% là 2.112.000 đ.'],
 ['Xác nhận đơn','Phiên thử riêng bắt đầu từ báo giá đã duyệt bằng lệnh kiểm thử. Sale ghi phản hồi và khách đồng ý trước khi chốt đơn.'],
 ['Giao từng đợt','Giao 4/10 SP-04. Chưa được đề nghị ghi doanh số. Giao 6 SP-04 còn lại và 10 SP-05.']
 ]:[
 ['Đặt lại · KH-105','Khách đại lý đã từng mua. Đơn nháp có 2 SP-04, mỗi sản phẩm 2.000.000 đ, VAT 8%.'],
 ['Xác nhận đơn','Trình đơn, kiểm tra tồn rồi xác nhận giữ 2 sản phẩm.'],
 ['Giao hàng','Sale đề nghị xuất kho, người có quyền duyệt trước khi lập phiếu giao đủ 2 sản phẩm.']
 ];
 items.push(['Đối chiếu thu tiền','Sale báo thu '+stats[1]+' đ. Chỉ giảm nợ sau khi khoản thu được xác nhận.'],['Ghi doanh số','Giao đủ, Sale đề nghị, quản lý cùng đội duyệt. Đội khác không mở được đơn.']);
 const images=[...(project?[['quyen','Quyền duyệt'],['bao-gia','Báo giá']]:[]),['giao','Giao hàng'],['thu','Thu tiền'],['ghi','Doanh số']];
 const shots=images.map(([id,name])=>'<button data-photo="'+id+'" class="'+(picture===id?'selected':'')+'" aria-pressed="'+(picture===id)+'">'+name+'</button>').join('');
 const path='anh/'+page+'-'+size+'-'+picture+'.jpg';
 const summary=stats.map((s,i)=>'<div class="card"><small>'+['Giá trị gồm VAT','Đã thu','Còn phải thu'][i]+'</small><big>'+s+' đ</big></div>').join('');
 const gate=project?'<div class="notice warn" style="margin-top:14px"><b>BG-126 · Chờ cấp quyền duyệt</b><p>Quản lý B1 xem được báo giá nhưng V5 khóa nút Duyệt. Phần giao và thu bên dưới được thử riêng từ một báo giá đã duyệt sẵn. Quyền của tài khoản giữ nguyên.</p></div>':'';
 return gate+'<div class="stats">'+summary+'</div><div class="cols"><article class="card flow"><div class="head"><h2>Ảnh đối chiếu giao dịch</h2><div class="actions">'+[['1280','Máy tính'],['390','Điện thoại']].map(([id,name])=>'<button data-size="'+id+'" aria-pressed="'+(size===id)+'" class="'+(size===id?'selected':'')+'">'+name+'</button>').join('')+'</div></div><div class="actions">'+shots+'</div><a class="photoLink" href="'+path+'" target="_blank" rel="noopener"><img class="photo" src="'+path+'" alt="'+label[page]+' · '+images.find(x=>x[0]===picture)[1]+' · '+size+' px"></a><p class="sub">Ảnh kiểm tra từ Chrome ở '+size+' px. Nhấn ảnh để phóng to. Mỗi kịch bản chạy trong một phiên riêng từ bản nháp mẫu. Vai trò Giám đốc duyệt thay Kế toán trong bản thử.</p></article>'+
 '<aside class="card flow"><h2>'+label[page]+' · Các bước kiểm tra</h2>'+items.map(([title,note],i)=>'<div class="tick"><span class="icon">'+(i+1)+'</span><div><h3>'+title+'</h3><p>'+note+'</p></div></div>').join('')+
 '<a target="_blank" rel="noopener" href="../../business.html#crm-customers?view='+(project?'KH-101':'KH-105')+'&amp;full=1">Mở hồ sơ ban đầu ↗</a></aside></div>';
}
function render(){
 document.querySelectorAll('[data-page]').forEach(b=>b.setAttribute('aria-pressed',String(b.dataset.page===page)));
 $('panel').innerHTML=page==='home'?homeowner():sales();
 notice(restoreIssue?'Không thể đọc phiên trước. Có thể thử lại trong thẻ này.':'');
}
const dlg=document.querySelector('dialog');
let pending=null;
dlg.addEventListener('close',()=>{
 const a=pending;pending=null;
 if(dlg.returnValue==='go'&&a)apply(a);
});
document.addEventListener('click',e=>{
 const b=e.target.closest('button');if(!b||b.disabled)return;
 const d=b.dataset;
 if(d.page){page=d.page;picture='thu';render();return}
 if(d.photo||d.size){
   picture=d.photo||picture;size=d.size||size;render();
   document.querySelector(d.photo?'[data-photo="'+picture+'"]':'[data-size="'+size+'"]').focus({preventScroll:true});return;
 }
 const a=d.action;if(!a)return;
 if(['reject','withdraw','again','send','won','lost'].includes(a)){
   pending=a;$('dt').textContent=a==='again'?'Thử lại từ đầu':model.labels[a];
   $('question').textContent=a==='again'?'Bắt đầu lượt mẫu mới trong thẻ này. Nhật ký của lượt thử sẽ được đặt lại.':
   a==='send'?'Thử giao CH-250 cho '+model.next(state).id+' và bắt đầu tính hạn 24 giờ. Không gửi liên hệ ra ngoài.':
   ['won','lost'].includes(a)?'Kết thúc tình huống mẫu. Không phát sinh đơn hàng hay doanh số.':'Dừng chuyển thông tin của hồ sơ mẫu KH-103 và kết thúc lượt thử.';
   dlg.returnValue='back';dlg.showModal();
 }else apply(a);
});
render();
