'use strict';
const record='business.html#crm-customers?view=KH-108&full=1';
const examples=[
  ['cong-trinh','Công trình','KH-108','CH-249 · So sánh việc trễ và lịch hẹn sắp tới. Đổi cơ hội để kiểm tra hồ sơ liên quan.'],
  ['dai-ly','Đại lý','KH-105','BG-122 · Báo giá đang chờ phản hồi. Mở báo giá để xem hiệu lực và trạng thái.'],
  ['chu-nha','Chủ nhà','KH-103','CH-250 · Lên lịch gọi để hỏi lại chủ nhà trước khi chia sẻ thông tin với đại lý.'],
  ['da-giao','Đã giao','KHM-05','Mở đơn đã giao để đối chiếu số tiền đã thu và khoản còn phải thu.']
];
const stages=[
  {title:'Phân quyền',subtitle:'Đối chiếu phạm vi dữ liệu',steps:[
    ['Phạm vi dữ liệu','business.html#crm-workspace','Đối chiếu số khách và danh sách việc của tài khoản hiện tại. Dùng Bố cục để sắp xếp các thẻ trên Dashboard.'],
    ['Theo đội','v5/permissions.html#3.10','Trong Thiết lập, chọn tài khoản mẫu để xem quyền theo đội. Chỉ thay đổi dữ liệu giả định.'],
    ['Tài khoản','settings.html#roles','Kiểm tra vai trò và quyền ứng dụng. Các tài khoản ở đây chỉ phục vụ dùng thử.'],
    ['Xuất dữ liệu','business.html#crm-customers','Kiểm tra danh sách được giao và quyền xuất của tài khoản hiện tại. Chỉ dùng hồ sơ mẫu.']
  ]},
  {title:'Hồ sơ khách',subtitle:'Một khách hàng, nhiều cơ hội',steps:[
    ['Tiến trình',record,'Xem CH-249 ở bước 2, đổi giữa Sale, Khách hàng và Marketing. Chọn bước chỉ để đọc điều kiện.'],
    ['Menu hồ sơ',record+'&section=Thông%20tin','Mở dấu ba chấm cạnh Sinh đơn hàng. Thử đổi tóm tắt, ghim điểm hẹn mẫu và xem nhật ký. Không dùng GPS.'],
    ['Bảng khách','business.html#crm-customers','Tìm “vinh an”, mở khách rồi nhấn Esc. Thử lọc GERTIO, kéo đổi cột và lưu chế độ xem.'],
    ['Tiềm năng','business.html#crm-customers?tab=Tiềm%20năng','Mở một nguồn khách và xem người phụ trách, lịch sử cùng bước tiếp theo.'],
    ['Liên hệ','business.html#crm-contacts','Chọn người liên hệ để trở về khách hàng liên quan. Đối chiếu trước khi sửa.'],
    ['Tạo và sửa','business.html#crm-customers?view=new','Thử đóng ngay khi chưa nhập. Sau đó nhập tên giả định và đóng để kiểm tra cảnh báo giữ nội dung.']
  ]},
  {title:'Excel',subtitle:'Tách lô và kiểm tra trước khi nhập',steps:[
    ['Kiểm tra 5.000 dòng','crm-guide/excel.html','Tạo bảng mẫu, kiểm tra lỗi rồi tải từng tệp đúng giới hạn 2.000 dòng. Bước này chưa ghi vào CRM.'],
    ['Nhập khách hàng','business.html#crm-customers?op=import&what=customer','Chọn tệp, ghép cột, chọn cách xử lý trùng và kiểm tra trước khi ghi. Chỉ dùng dữ liệu giả định.'],
    ['Nhập liên hệ','business.html#crm-contacts?op=import&what=contact','Dùng mã khách đã tồn tại. Thử một dòng sai, tải về để sửa và nhập lại.'],
    ['Lịch sử','business.html#crm-all?tab=Thiết%20lập&section=import','Xem lịch sử nhập dữ liệu. Kiểm tra các thay đổi phát sinh trước khi hoàn tác.']
  ]},
  {title:'Bán hàng',subtitle:'Theo từng cơ hội đến khi có đơn',steps:[
    ['CH-249','business.html#crm-deals?view=CH-249&full=1','Kiểm tra hạn bước và việc trễ song song với lịch hẹn sắp đến. Mở việc liên quan từ cơ hội.'],
    ['Bảng cơ hội','business.html#crm-deals','Chọn nhóm cơ hội cần xử lý. Đối chiếu điều kiện trước khi chuyển bước hoặc tạo chứng từ.'],
    ['Hàng hóa','business.html#crm-products','Tra hàng khả dụng và kiểm tra quy cách trước khi lập báo giá.'],
    ['Báo giá','business.html#crm-quotes','Chọn một báo giá, xem hàng hóa, phiên bản và trạng thái duyệt.'],
    ['Trình duyệt','business.html#crm-customers?view=KH-101&full=1','Với quyền lập chứng từ, tạo nháp từ KH-101 rồi trở về menu Gửi phê duyệt. Xem đúng chứng từ và tổng tiền trước khi trình.'],
    ['Đơn hàng','business.html#crm-orders','Đổi phạm vi tháng và toàn bộ. Đối chiếu riêng ngày đặt, giao hàng, công nợ và phần đã ghi doanh số.']
  ]},
  {title:'Điều hành',subtitle:'Từ cảnh báo đến việc cần xử lý',steps:[
    ['Hôm nay','business.html#crm-workspace','Chọn thẻ cần xử lý, mở một việc rồi trở lại. Đối chiếu hạn và người thực hiện.'],
    ['Lịch tuần','business.html#crm-activities?tab=Lịch%20tuần','Chọn ngày, tuần hoặc tháng. Mở một việc để kiểm tra hồ sơ khách tương ứng.'],
    ['Ao cơ hội','business.html#crm-deals?tab=Ao%20cơ%20hội','Xem các cơ hội chờ nhận và người có thể tiếp nhận.'],
    ['Hóa đơn','business.html#crm-orders?tab=Đề%20nghị%20hóa%20đơn','Theo dõi đề nghị hóa đơn tại đơn gốc. Kiểm tra trạng thái trước khi thao tác.'],
    ['Sau bán','business.html#crm-orders?tab=Bảo%20hành%20%26%20chăm%20sóc','Mở yêu cầu chăm sóc hoặc bảo hành. Xem tình trạng và người đang xử lý.'],
    ['Mục tiêu','business.html#crm-reports?tab=Mục%20tiêu','Đối chiếu chỉ tiêu theo kỳ và thành tích của từng người trong phạm vi cho phép.']
  ]},
  {title:'Thiết lập',subtitle:'Đối chiếu cấu hình và số liệu',steps:[
    ['Tùy chỉnh','business.html#crm-all?tab=Thiết%20lập&section=extras','Dùng Giám đốc để mở thiết lập CRM. Thử trường mở rộng cho khách hàng và kiểm tra lại trên biểu mẫu.'],
    ['Mật độ','settings.html#catalog','Dùng quản trị mẫu để chọn mật độ theo bộ phận, sau đó trở về danh sách khách hàng.'],
    ['Loại hàng','business.html#crm-product-categories','Đối chiếu nhóm hàng, số mã hàng và chính sách áp dụng.'],
    ['Chính sách giá','business.html#crm-pricing-policy','Kiểm tra đối tượng, thời hạn và sản phẩm của chính sách.'],
    ['Doanh số','business.html#crm-reports?tab=Doanh%20số','Chọn kỳ và thương hiệu rồi đi từ số tổng đến chứng từ. Đối chiếu theo ngày ghi doanh số.'],
    ['Công nợ','business.html#crm-reports?tab=Công%20nợ','Đối chiếu số dư theo nhóm đơn. Tiền thu trong kỳ có thể thuộc đơn của kỳ khác.']
  ]},
  {title:'Kênh & AI',subtitle:'Theo dấu nguồn đến kết quả',steps:[
    ['Nhận khách','business.html#crm-customers?tab=Kết%20nối%20web','Với quyền quản lý, xem nguồn và sự kiện giả định. Kiểm tra trùng, sự đồng ý và người nhận.'],
    ['Đại lý','business.html#crm-customers?tab=Đại%20lý','Xem hồ sơ đại lý, yêu cầu, nguồn và trạng thái xử lý.'],
    ['Marketing',record+'&section=Marketing','Kiểm tra liên kết giữa khách Vĩnh An và thông tin nguồn được phép xem.'],
    ['Hỗ trợ',record+'&section=Hỗ%20trợ','Đối chiếu yêu cầu sau bán. Từ dấu ba chấm chọn chia sẻ qua VINAKIN CHAT để xem ngữ cảnh trước khi gửi.'],
    ['Trợ lý','business.html#crm-ai-center','Mở một gợi ý có hồ sơ đi kèm. Các gợi ý chạy trên dữ liệu mẫu, không gọi dịch vụ AI.'],
    ['Hiệu quả','business.html#crm-reports?tab=Nguồn%20khách','Đối chiếu nguồn khách, chuyển đổi và kết quả theo thời gian. Các kênh ngoài chưa được kích hoạt.']
  ]}
];
const labels={ok:'Đồng ý',revise:'Cần chỉnh','':'Chưa xem'};
// Giữ 38 đường dẫn nghiệp vụ cũ. Phần thực hành bổ sung nằm cuối mốc 4.
function reviewSteps(i){
  const steps=stages[i]?.steps;
  return i===3 ? [...steps,['Thử ba hành trình','crm-guide/ban-hang/index.html','Thử chuyển chủ nhà cho đại lý. Chọn Công trình hoặc Đại lý để xem cách ghi đơn, giao hàng và thu tiền.']] : steps;
}
function readState(input){
  let obj;
  try{obj=JSON.parse(input)}catch{}
  return stages.map((_,i)=>({
    choice:['ok','revise'].includes(obj?.[i]?.choice)?obj[i].choice:'',
    note:typeof obj?.[i]?.note==='string'?obj[i].note.slice(0,3000):''
  }));
}
function summary(state){
  const yes=state.filter(x=>x.choice==='ok').length;
  const edit=state.filter(x=>x.choice==='revise').length;
  return yes+' đồng ý · '+edit+' cần chỉnh · '+(state.length-yes-edit)+' chưa xem';
}
function report(state){
  return ['VinaKIN  /  CRM Kinh doanh  /  Góp ý 7 mốc',summary(state),
    ...stages.map((s,i)=>(i+1)+'. '+s.title+' — '+labels[state[i].choice]+'\n'+state[i].note.trim())].join('\n\n');
}
const autoNames=["Hồ sơ công trình","Hồ sơ đại lý","Hồ sơ chủ nhà","Đơn đã giao","Đóng hai biểu mẫu trống bằng ×","Mở và thu nhỏ Chat","Bảng vừa chiều ngang màn hình"];
const manualNames=['Đóng biểu mẫu trống','Chỉ tìm khách','Giữ nội dung đang nhập','Nút thêm và Chat','Menu và chuông','Đổi hướng màn hình'];
function deviceStatus(auto,phone){
  const bits=/^[01]{7}$/.test(auto?.bits)?auto.bits:'';
  const size=/^\d{1,5} × \d{1,5}$/.test(auto?.size)?' · '+auto.size+' px':'';
  const values=manualNames.map((_,i)=>['ok','bad'].includes(phone?.data?.[i])?phone.data[i]:'');
  const automatic=bits?bits.split('1').length-1+'/7 đạt'+size:'Chưa chạy';
  const manual=values.filter(Boolean).length+'/6 đã thử · '+values.filter(x=>x==='bad').length+' lỗi';
  return {bits,values,automatic,manual,line:'Tự kiểm tra · '+automatic+'  /  Thử chạm · '+manual};
}
function deviceReport(auto,phone){
  const {bits,values,automatic,manual}=deviceStatus(auto,phone);
  const lines=['KIỂM TRA TRÊN TRÌNH DUYỆT NÀY','Tự kiểm tra · '+automatic];
  if(bits)autoNames.forEach((n,i)=>lines.push(n+' — '+(bits[i]==='1'?'Đạt':'Kiểm tra lại')));
  lines.push('','Thử chạm · '+manual);
  if(typeof phone?.device==='string'&&phone.device.trim())lines.push(phone.device.slice(0,80));
  manualNames.forEach((n,i)=>lines.push(n+' — '+({ok:'Đạt',bad:'Gặp lỗi'}[values[i]]||'Chưa thử')));
  if(typeof phone?.memo==='string'&&phone.memo.trim())lines.push(phone.memo.slice(0,800));
  return lines.join('\n');
}
if(typeof module!=='undefined')module.exports={stages,reviewSteps,readState,summary,report,deviceReport};
else startReview();
function startReview(){
  const $=id=>document.getElementById(id), key='vk.crm77.review.seven.v1';
  const autoKey='vk.crm77.web.auto.v1',phoneKey='vnk.crm77.phone.qa1';
  const readCheck=k=>{try{return JSON.parse(localStorage.getItem(k))}catch{return null}};
  let auto=readCheck(autoKey);
  function updateChecks(){
    const text=deviceStatus(auto,readCheck(phoneKey)).line;
    $('deviceLine').textContent=$('outcome').textContent=text;
  }
  function panel(isAuto){
    const offline=location.protocol==='file:';
    $('localHelp').hidden=!(offline&&isAuto);
    $('autoTab').setAttribute('aria-pressed',String(isAuto));
    $('phoneTab').setAttribute('aria-pressed',String(!isAuto));
    for(const [id,on,file] of [['autoPane',isAuto&&!offline,'device.html'],['touchPane',!isAuto,'touch.html']]){
      const pane=$(id);
      pane.hidden=!on;
      if(on&&!pane.hasAttribute('src'))pane.src='crm-guide/'+file;
    }
    updateChecks();
  }
  $('verify').onclick=()=>{$('deviceCheck').showModal();panel(true)};
  $('autoTab').onclick=()=>panel(true);
  $('phoneTab').onclick=()=>panel(false);
  $('deviceClose').onclick=()=>$('deviceCheck').close();
  window.addEventListener('message',e=>{
    if(!['https:','http:'].includes(location.protocol)||e.origin!==location.origin)return;
    if(e.source===$('touchPane').contentWindow&&e.origin===location.origin&&e.data?.kind==='crm77-phone')updateChecks();
    if(e.source!==$('autoPane').contentWindow||e.data?.kind!=='crm77-check')return;
    const {bits,size}=e.data;
    if(typeof bits!=='string'||!/^([01]{7})?$/.test(bits)||typeof size!=='string'||!/^\d{1,5} × \d{1,5}$/.test(size))return;
    auto={bits,size};
    try{localStorage.setItem(autoKey,JSON.stringify(auto))}catch{}
    updateChecks();
  });
  window.addEventListener('storage',e=>{if(e.key===autoKey)auto=readCheck(autoKey);if([autoKey,phoneKey].includes(e.key))updateChecks()});
  let raw=null;
  try{raw=localStorage.getItem(key)}catch{}
  const state=readState(raw);
  let current=1,part=0;
  function refresh(){
    $('summary').textContent=summary(state);
    $('summaryFull').textContent=summary(state);
    $('progress').value=state.filter(v=>v.choice).length;
    for(const [i,b] of [...$('stages').children].entries()){
      b.dataset.status=state[i].choice;
      b.firstChild.textContent=state[i].choice==='ok'?'✓':state[i].choice==='revise'?'!':String(i+1).padStart(2,'0');
      b.setAttribute('aria-label','Mốc '+(i+1)+', '+stages[i].title+', '+labels[state[i].choice]);
    }
  }
  function save(){
    refresh();
    try{
      if(localStorage.getItem(key)!==raw)throw Error();
      const json=JSON.stringify(state);localStorage.setItem(key,json);raw=json;
      $('saved').textContent='Đã lưu trên trình duyệt này.';
    }catch{$('saved').textContent='Chưa lưu được hoặc có thay đổi ở thẻ khác. Tải phiếu để giữ nội dung.'}
  }
  function button(parent,name,fn){
    const b=document.createElement('button');b.type='button';b.textContent=name;b.onclick=fn;$(parent).append(b);return b;
  }
  stages.forEach((s,i)=>{
    const b=button('stages',s.title,()=>show(i,0));
    b.prepend(document.createElement('span'));
  });
  examples.forEach(([key,label,code])=>{
    const b=button('examples',label,()=>show(1,0,key));
    b.title=label+' · '+code;
  });
  function show(i,j,exampleKey){
    const s=stages[i],steps=reviewSteps(i);if(!steps?.[j])return;
    const example=i===1&&j===0 ? examples.find(([key])=>key===exampleKey)||examples[0] : null;
    const [label,file,hint]=steps[j];
    const url=example ? record.replace('KH-108',example[2]) : file;
    $('examples').hidden=!example;
    $('title').hidden=!!example;
    [...$('examples').children].forEach((b,k)=>b.setAttribute('aria-pressed',String(example===examples[k])));
    current=i;part=j;
    const selection='Mốc '+(i+1)+' · '+s.title;
    $('title').textContent=s.subtitle;
    $('guide').textContent=example ? example[2]+' · '+example[3] : hint;
    $('open').href=url;
    $('crm').title=selection+' · '+label;
    if($('crm').getAttribute('src')!==url)$('crm').src=url;
    $('step').replaceChildren(...steps.map(([name],k)=>new Option((k+1)+' / '+steps.length+'   '+name,String(k))));
    $('step').value=String(j);
    $('back').disabled=i===0&&j===0;$('next').disabled=i===6&&j===steps.length-1;
    [...$('stages').children].forEach((b,k)=>b.setAttribute('aria-current',k===i?'step':'false'));
    const active=$('stages').children[i];
    $('stages').scrollLeft=active.offsetLeft-($('stages').clientWidth-active.clientWidth)/2;
    const hash='#m'+(i+1)+'-'+(j+1)+(example&&example!==examples[0]?'-'+example[0]:'');
    if(location.hash!==hash)try{history.replaceState(null,'',hash)}catch{}
    document.title='VinaKIN · '+selection+' · '+label;
  }
  $('step').onchange=e=>show(current,Number(e.target.value));
  $('back').onclick=()=>part?show(current,part-1):show(current-1,reviewSteps(current-1).length-1);
  $('next').onclick=()=>part+1<reviewSteps(current).length?show(current,part+1):show(current+1,0);
  $('focus').onclick=()=>{
    const mini=document.body.classList.toggle('focus');$('focus').setAttribute('aria-expanded',String(!mini));$('focus').textContent=mini?'Hiện hướng dẫn':'Thu gọn';
  };
  $('feedback').onclick=()=>{
    updateChecks();
    $('choices').replaceChildren();
    stages.forEach((s,i)=>{
      const section=document.createElement('section');
      const title=document.createElement('strong');title.textContent=(i+1)+'. '+s.title;
      const select=document.createElement('select');select.setAttribute('aria-label',s.title);
      for(const v of ['','ok','revise'])select.append(new Option(labels[v],v));
      select.value=state[i].choice;select.onchange=()=>{state[i].choice=select.value;save()};
      const note=document.createElement('textarea');note.rows=2;note.maxLength=3000;note.value=state[i].note;
      note.setAttribute('aria-label','Góp ý '+s.title);note.placeholder='Điểm cần giữ hoặc chỉnh sửa…';
      note.oninput=()=>{state[i].note=note.value;save()};
      section.append(title,select,note);$('choices').append(section);
    });
    $('sheet').showModal();$('choices').scrollTop=$('choices').children[current].offsetTop;
    $('choices').children[current].lastChild.focus({preventScroll:true});
  };
  $('close').onclick=()=>$('sheet').close();
  $('export').onclick=()=>{
    const a=document.createElement('a');
    a.href=URL.createObjectURL(new Blob(['\ufeff',report(state),'\n\n',deviceReport(auto,readCheck(phoneKey))],{type:'text/plain;charset=utf-8'}));
    a.download='VinaKIN-Gop-y-7-moc.txt';a.click();setTimeout(()=>URL.revokeObjectURL(a.href),1500);
  };
  function route(){
    const match=location.hash.match(/^#m([1-7])-([1-9])(?:-([a-z-]+))?$/);
    if(match&&reviewSteps(+match[1]-1)[+match[2]-1])show(+match[1]-1,+match[2]-1,match[3]);
    else show(1,0);
  }
  function syncOpen() {
    const frame = $('crm');
    try {
      const url = new URL(frame.contentWindow.location.href);
      if (url.origin === location.origin && ['https:', 'http:', 'file:'].includes(url.protocol)
        && url.pathname === new URL(frame.src, location.href).pathname) $('open').href = url.href;
    } catch { /* The browser can isolate local files. Keep the original link. */ }
  }
  $('crm').addEventListener('load',()=>{ syncOpen(); $('open').title='Mở riêng nội dung '+reviewSteps(current)[part][0] });
  $('open').addEventListener('click',syncOpen);
  $('open').addEventListener('pointerdown',syncOpen);
  const bar=document.createElement('div');
  bar.id='reviewFiles';
  bar.style.cssText='display:flex;flex-wrap:wrap;gap:8px;padding:8px 12px;background:#f4f8ff;border-bottom:1px solid #dae5f4;font-size:14px;color:#124e9d';
  $('choices').before(bar);
  const picker=document.createElement('input');
  picker.type='file';picker.accept='.txt,.json';picker.hidden=true;
  bar.append(picker);
  function exampleKey(){
    if(current!==1||part!==0)return;
    return examples.find((_,i)=>$('examples').children[i]?.getAttribute('aria-pressed')==='true')?.[0];
  }
  const store=button(bar.id,'Lưu để tiếp tục',()=>{
    const a=document.createElement('a');
    a.href=URL.createObjectURL(new Blob([backupReview(state,current,part,exampleKey())],{type:'application/json'}));
    a.download='VinaKIN-7-moc-M'+(current+1)+'-'+(part+1)+'.json';
    a.click();setTimeout(()=>URL.revokeObjectURL(a.href),1500);
    $('saved').textContent='Ở phiên sau, chọn Mở phiếu rồi chọn tệp JSON đã lưu.';
  });
  store.id='keepReview';
  const openFile=button(bar.id,'Mở phiếu',()=>picker.click());
  openFile.id='restoreReview';
  openFile.title='Đọc phiếu .txt hoặc .json từ máy';
  for(const b of [store,openFile])b.style.cssText='flex:1;padding:6px 8px;min-height:40px';
  function previewReview(data){
    const {next,added,conflicts}=mergeReview(state,data.state);
    const before=JSON.stringify(state);
    const dialog=document.createElement('dialog');
    dialog.setAttribute('aria-labelledby','reviewFileTitle');
    dialog.id='reviewPreview';
    dialog.style.cssText='padding:20px;gap:12px;max-height:96dvh;height:auto;margin:auto;width:min(475px,96vw);border-radius:16px';
    const add=(parent,tag,text)=>{
      const el=document.createElement(tag);el.textContent=text;parent.append(el);return el;
    };
    add(dialog,'h2','Mở phiếu góp ý').id='reviewFileTitle';
    add(dialog,'div',summary(data.state));
    const info=add(dialog,'div',added.length?'Chỉ thêm vào '+added.length+' mốc trống.':'Không có góp ý mới cho mốc trống.');
    if(conflicts.length){
      info.textContent+=' Giữ nội dung hiện tại ở mốc '+conflicts.map(i=>i+1).join(', ')+'.';
    }
    info.style.cssText='background:#eef5ff;padding:10px 12px;border-radius:10px;color:#104789';
    const list=add(dialog,'div','');
    list.style.cssText='overflow:auto;min-height:68px;overflow-wrap:anywhere';
    for(const [i,v] of data.state.entries()){
      if(!v.choice&&!v.note)continue;
      const row=add(list,'div','');
      row.style.cssText='padding:9px 0;border-bottom:1px solid #dee8f4';
      add(row,'strong',(i+1)+'. '+stages[i].title+' · '+labels[v.choice]);
      if(v.note)add(row,'div',v.note).style.whiteSpace='pre-wrap';
      if(conflicts.includes(i))add(row,'small','Giữ góp ý trên máy').style.color='#914506';
    }
    const go=document.createElement('input');
    go.type='checkbox';
    if(data.current!==null&&(data.current!==current||data.part!==part||(data.example&&data.example!==exampleKey()))){
      const title=examples.find(([key])=>key===data.example)?.[1]||reviewSteps(data.current)[data.part][0];
      const label=add(dialog,'label',' Mở mốc '+(data.current+1)+' · '+title+' (rời trang đang xem)');
      label.prepend(go);
    }
    const message=add(dialog,'div','');
    message.setAttribute('role','alert');
    const controls=add(dialog,'div','');
    controls.id='reviewDecisions';
    controls.style.cssText='display:flex;justify-content:flex-end;gap:10px;flex-wrap:wrap';
    document.body.append(dialog);
    dialog.onclose=()=>{dialog.remove();openFile.focus()};
    button(controls.id,'Hủy',()=>dialog.close());
    const apply=button(controls.id,'Tiếp tục',()=>{
      if(!$('sheet').open||before!==JSON.stringify(state)){
        message.textContent='Phiếu đã thay đổi. Hãy mở lại tệp để đối chiếu.';return;
      }
      if(added.length){
        try{
          if(localStorage.getItem(key)!==raw)throw Error();
          const json=JSON.stringify(next);
          localStorage.setItem(key,json);raw=json;
        }catch{
          message.textContent='Chưa nhập. Kiểm tra thẻ đang mở hoặc quyền lưu trên máy. Hãy tải phiếu hiện tại trước khi tải lại trang.';return;
        }
        state.splice(0,state.length,...next);
        [...$('choices').children].forEach((el,i)=>{
          el.querySelector('select').value=state[i].choice;
          el.querySelector('textarea').value=state[i].note;
        });
        refresh();
        $('saved').textContent='Đã thêm '+added.length+' mốc. Giữ nguyên góp ý trước đó.';
        $('choices').scrollTop=$('choices').children[added[0]].offsetTop;
      }
      dialog.close();
      if(go.checked){$('sheet').close();show(data.current,data.part,data.example)}
    });
    const update=()=>{
      apply.disabled=!added.length&&!go.checked;
      apply.textContent=added.length?'Thêm '+added.length+' mốc':'Mở vị trí đã lưu';
    };
    go.onchange=update;update();
    apply.id='confirmReview';
    apply.style.cssText='background:#145bcb;color:#fff;border-color:#145bcb';
    dialog.showModal();
  }
  picker.onchange=async()=>{
    const file=picker.files[0];picker.value='';
    if(!file)return;
    if(file.size>196608){$('saved').textContent='Phiếu vượt 192 KB. Chọn phiếu VinaKIN đã tải.';return}
    try{
      const data=parseReview(await file.text());
      if($('sheet').open)previewReview(data);
    }catch{$('saved').textContent='Không đọc được phiếu 7 mốc. Chọn đúng tệp TXT hoặc JSON đã tải.'}
  };
  window.addEventListener('hashchange',route);refresh();route();
}

// Phiếu di động chỉ giữ góp ý và số thứ tự mục đang xem. Kết quả kiểm tra thuộc thiết bị gốc.
function backupReview(state,current,part,example){
  const items=stages.map(({title},i)=>({title,choice:state[i].choice,note:state[i].note}));
  return JSON.stringify({format:'vinakin.crm77.review',version:1,current,part,example,items},null,2);
}
function parseReview(input){
  function check(ok){if(!ok)throw Error('Phiếu không đúng mẫu 7 mốc hoặc đã bị sửa.')}
  check(typeof input==='string'&&input.length<=196608);
  const text=input.replace(/^\uFEFF/,'').replace(/\r\n?/g,'\n');
  if(text.trimStart().startsWith('{')){
    const {format,version,current,part,example,items}=JSON.parse(text);
    check(format==='vinakin.crm77.review'&&version===1);
    check(Number.isInteger(current)&&Number.isInteger(part)&&reviewSteps(current)?.[part]);
    check(Array.isArray(items)&&items.length===stages.length);
    const state=items.map(({title,choice,note},i)=>{
      check(title===stages[i].title&&Object.hasOwn(labels,choice)&&typeof choice==='string');
      check(typeof note==='string'&&note.length<=3000);
      return {choice,note};
    });
    if(example===undefined)return {state,current,part};
    check(current===1&&part===0&&examples.some(([key])=>key===example));
    return {state,current,part,example};
  }
  // Phiếu .txt đã xuất ở các phiên cũ. Chỉ đọc nếu tất cả tiêu đề và tổng khớp.
  const blocks=text.split('\n\nKIỂM TRA TRÊN TRÌNH DUYỆT NÀY\n');
  check(blocks.length===1||(blocks.length===2&&blocks[1].startsWith('Tự kiểm tra · ')&&blocks[1].includes('\n\nThử chạm · ')));
  const headers=[...blocks[0].matchAll(/\n\n(\d+)\. ([^\n]+) — (Đồng ý|Cần chỉnh|Chưa xem)(?=\n|$)/g)];
  check(headers.length===stages.length);
  const state=headers.map((match,i)=>{
    check(match[1]===String(i+1)&&match[2]===stages[i].title);
    const choice=Object.keys(labels).find(k=>labels[k]===match[3]);
    const note=blocks[0].slice(match.index+match[0].length,headers[i+1]?.index).trim();
    check(note.length<=3000);
    return {choice,note};
  });
  check(report(state).trimEnd()===blocks[0].trimEnd());
  return {state,current:null,part:null};
}
function mergeReview(local,incoming){
  const conflicts=[],added=[];
  const next=local.map((row,i)=>{
    const other=incoming[i];
    if((!other.choice&&!other.note)||(row.choice===other.choice&&row.note===other.note))return row;
    if(row.choice||row.note){conflicts.push(i);return row}
    added.push(i);
    return other;
  });
  return {next,conflicts,added};
}
if(typeof module!=='undefined')Object.assign(module.exports,{backupReview,parseReview,mergeReview});
