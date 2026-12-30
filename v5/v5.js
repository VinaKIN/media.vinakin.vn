// V5 preview only. This is a UI simulator, never an authorization service.
(() => {
  'use strict';
  const key='vinakin.preview.v5', queue=key+'.asks', here=new URL(location.href);
  const filename=url=>url.pathname.split('/').pop()||'index.html';
  const file=filename(here),master='permissions.html#3.2';
  const today=()=>new Intl.DateTimeFormat('sv-SE',{timeZone:'Asia/Ho_Chi_Minh'}).format(new Date());
  function snapshot(){
    try{
      const s=JSON.parse(localStorage.getItem(key)||'null'),p=s?.account;
      // An old admin snapshot must be rebuilt by the permissions page first.
      if(p?.role==='admin'&&(!s.db?.operations||p.policyVersion!==1||
          p.owner!==(s.db.operations.owner===p.id)||p.owner!==p.admin))return null;
      if(s?.schema===5&&s.actor===p.id&&p.active&&s.db.acPeople[p.id]&&!s.db.acPeople[p.id].locked&&
        p.items.length===p.features.length&&(!p.until||p.until>=today()))return s;
    }catch{}
    return null;
  }
  const saved=snapshot(),p=saved?.account;
  const owner=!!p?.owner && p.role==='admin' && saved.db.operations.owner===p.id;
  const technical=p?.role==='admin'&&!owner;
  const can=(i,op)=>!!p?.items[i]?.ops.includes(op);
  const read=i=>can(i,0)||can(i,1);
  const open=a=>p?.routes?.[a]?.native?.some(read)??p?.features.some(([app],i)=>app===a&&read(i)&&!p.routes?.[a]?.tabs?.some(t=>t.i===i));
  const apps={business:0,marketing:1,hr:4,payroll:5,chat:6,settings:7,workflow:8,people:9};
  const paths=['business.html#crm-customers','index.html','business.html#crm-products','business.html#crm-reports','hr.html','payroll.html','chat.html','settings.html','workflow.html','people.html'];
  const staff={AD:'VNK05',AP:'VNK05',GD:'VNK05',QL:'VNK02',NS:'VNK03',NV01:'VNK01',NV05:'NV000006',NV03:'NV000003',KT:'VNK04',KH:'NV000004',MK:'NV000002',QT:'NV000001'};
  const id=technical?undefined:owner?'VNK05':staff[p?.id];
  const role=p?.role,lead=owner||role==='director',nativeRole=lead?'director':role==='manager'?'manager':'sale';
  const salePage={
    'crm-customers':0,'crm-contacts':0,'crm-activities':0,'crm-deals':1,'crm-quotes':1,'crm-orders':2,
    'crm-products':4,'crm-product-categories':4,'crm-pricing-policy':4,'crm-reports':7,'crm-ai-center':1,
    'crm-design':1,'crm-media':3,'crm-chat':11,'crm-workspace':0,'crm-all':0
  };
  function crm(url){
    const [path,query]=url.hash.slice(1).split('?'),[slug,legacy]=path.split('/');
    const params=new URLSearchParams(query),tag=params.get('tag')||legacy,view=params.get('view')||'';
    let row=salePage[slug||'crm-workspace'];
    if(tag==='report-debt'||view==='debt')row=6;
    if(tag==='report-inventory')row=4;
    if(tag==='report-pipeline-pool')row=1;
    if(tag&&Object.hasOwn(salePage,tag))row=salePage[tag];
    if(/supplier|vendor/.test(view))row=5;
    if(/cost|profit|margin/.test(view))row=7;
    const op=({'action-create':2,'action-import':4,'action-convert-lead':2,'action-from-customer':2,'action-from-deal':2})[tag];
    return {row:row??0,op,mixed:row===undefined||['','crm-workspace','crm-all','crm-ai-center','crm-reports'].includes(slug)};
  }
  const staffApps=['people.html','payroll.html','workflow.html'];
  function target(url){
    const name=filename(url),hash=url.hash.split(/[/?]/)[0];
    if(name==='business.html')return crm(url);
    if(name==='settings.html')return {row:hash==='#roles'?13:12};
    if(name==='hr.html')return {row:8,op:hash==='#approval'?6:['#settings','#audit','#devices'].includes(hash)&&!lead?3:undefined};
    if(name==='payroll.html')return {row:read(10)?10:9};
    const row={'index.html':3,'chat.html':11,'workflow.html':14,'people.html':15}[name];
    return {row};
  }
  const page=target(here);
  const blocked=info=>!p||info.row!=null&&(!read(info.row)||info.op!=null&&!can(info.row,info.op));
  // Only map a manager from the active Settings profile and its matching roster entry.
  const member=saved?.db.acPeople[p?.id];
  const verified=file==='business.html'&&!lead&&member?.id===p?.id&&
    member?.team&&member.team===p.team&&member.team.trim()===member.team&&
    saved.db.acRoles[member.role]?.base===role;
  const sales=verified?Object.values(saved.db.acPeople).filter(s=>
    s?.id&&saved.db.acPeople[s.id]===s&&!s.locked&&s.team===p.team&&
    saved.db.acRoles[s.role]?.base==='sale'&&p.crmSales?.includes(s.id)
  ).map(({id,team,name})=>({id,team,name})):[];
  const crmTeam=verified&&role==='manager'?Object.freeze({id:p.id,team:p.team,sales}):undefined;
  const own=sales.find(s=>s.id===p.id);
  const crmSale=verified&&role==='sale'&&own?Object.freeze({id:p.id,team:p.team,sale:true,sales:[own]}):undefined;
  const mixed=()=>{
    if(technical)return true;
    // The native dashboards combine several data sets. Fall back to filtered rows
    // when a tier narrows just one of them, even on a direct sibling link.
    const limited=ids=>p.items.some((row,i)=>row.viewLimited&&ids.includes(p.features[i][0]));
    if(file==='home.html'&&p.items.some(row=>row.viewLimited))return true;
    if(file==='business.html'&&limited([0,2,3]))return true;
    if(page.row!=null&&limited([p.features[page.row][0]]))return true;
    // Keep direct conversations and attendance evidence out of the owner's normal view.
    if(owner&&['chat.html','hr.html'].includes(file))return true;
    if(page.row==null)return file==='home.html'&&!lead;
    const r=p.items[page.row];
    if(!can(page.row,0)||!can(page.row,1)||p.features[page.row].slice(2).some(m=>!r.metrics.includes(m)))return true;
    if(file==='business.html'){
      if(page.mixed&&!lead)return true;
      if(!lead){
        if(role==='manager'){
          if(!crmTeam||!['crm-customers','crm-contacts','crm-deals','crm-quotes','crm-orders','crm-products','crm-product-categories','crm-pricing-policy'].includes(here.hash.slice(1).split(/[/?]/)[0]))return true;
        }else if(!crmSale||(p.id!=='NV01'&&!['crm-customers','crm-contacts'].includes(here.hash.slice(1).split(/[/?]/)[0])))return true;
      }
      if(!lead&&p.items.some((x,i)=>[0,1,2,4,6].includes(i)&&(!x.ops.includes('1')||!x.ops.includes('0')||x.metrics.length!==p.features[i].length-2||x.scope<(role==='manager'?1:0))))return true;
    }
    if(file==='settings.html'&&r.scope!==3)return true;
    if(file==='people.html'&&role==='hr'&&r.scope<3)return true;
    if(file==='payroll.html'&&role==='finance'&&read(10)&&r.scope<3)return true;
    if(file==='index.html'&&!lead&&r.scope<2)return true;
    if(file==='chat.html'&&!lead&&!['NV01','QL'].includes(p.id))return true;
    if(file==='hr.html'&&(!id||p.id==='QT'||role==='manager'||role==='finance'||role==='hr'&&r.scope<2))return true;
    if(staffApps.includes(file)&&(!id||['NV000006','NV000007'].includes(id)))return true;
    return false;
  };
  const permitted=!blocked(page),mount=permitted&&!mixed();
  window.vkV5={mount,can,open,profile:mount?p?.id:undefined,crmTeam:mount?crmTeam:undefined,crmSale:mount?crmSale:undefined,
    admin:!!(mount&&p?.admin),crmRole:mount&&file==="business.html"?nativeRole:undefined,
    current:()=>snapshot()?.stamp===saved?.stamp};
  const html=x=>String(x??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
  const link=(href,label)=>'<a href="'+html(href)+'">'+html(label)+'</a>';
  function routes(){
    return p.apps.map((name,a)=>({name,a,cfg:p.routes?.[a]}))
      .sort((x,y)=>(x.cfg?.order??x.a)-(y.cfg?.order??y.a))
      .map(({name,a,cfg})=>{
        if(cfg&&cfg.state!=='active')return '';
        const native=open(a)&&!!paths[a];
        const tabs=cfg?.tabs?.filter(t=>read(t.i))??[];
        const route=a===3&&!read(7)?'business.html#crm-reports?tag=report-debt':paths[a];
        const extra=tabs.length?link('permissions.html#app.'+encodeURIComponent(cfg.code),name+(native?' · Bảng tùy chỉnh':'')):'';
        return (native?link(route,name):'')+extra;
      }).join('');
  }
  function rowText(i){
    const r=p.items[i],feature=p.features[i];
    const metrics=can(i,0)?r.metrics.map(m=>html(m)+' · <b>'+html(p.samples[p.features.flatMap(f=>f.slice(2)).indexOf(m)])+'</b>').join('<br>'):'';
    return '<article><strong>'+html(feature[1])+'</strong><small>'+html(p.scopes[r.scope])+'</small>'+metrics+
      '<p>'+p.rights.map((s,k)=>can(i,k)?'<span>'+html(s)+'</span>':'<button data-ask="'+i+','+k+'">⊘ '+html(s)+'</button>').join('')+'</p></article>';
  }
  const ownerLink='permissions.html?ops=report#3.6';
  function fallback(){
    let body='';
    if(!p)body='<h1>Chọn tài khoản mẫu</h1><p>Mở Thiết lập V5 trên cùng địa chỉ và trình duyệt để bắt đầu.</p>';
    else if(!permitted)body='<h1>Chưa được cấp quyền</h1><p>Không mở được chức năng này với tài khoản đang chọn.</p><button data-ask="'+page.row+','+(page.op??1)+'">Yêu cầu quyền truy cập</button>';
    else if(owner&&['chat.html','hr.html'].includes(file)){
      const attendance=file==='hr.html';
      body='<h1>'+html(attendance?'Chấm công':'Kênh công việc')+'</h1><p>Quản trị vận hành · Toàn công ty · Dữ liệu mẫu</p>'+
        '<p>'+html(attendance?'Mở từng mốc để đối soát có ghi lý do. Dùng tài khoản nghiệp vụ để chấm hoặc duyệt công.':'Báo cáo kênh chung. Hội thoại riêng và hộp thư cá nhân không thuộc phạm vi này.')+'</p>'+
        '<div class="v5rows">'+rowText(page.row)+'</div><nav>'+
        (attendance?link('permissions.html?ops=evidence#3.6','Đối soát mốc công'):'')+link(ownerLink,'Báo cáo toàn công ty')+'</nav><nav>'+routes()+'</nav>';
    }
    else {
      const home=file==='home.html',a=home?null:p.features[page.row][0];
      body='<h1>'+html(home?'Ứng dụng của tôi':p.apps[a])+'</h1>'+
       '<p>'+(home?'Chọn ứng dụng để bắt đầu. Nút có dấu ⊘ cho phép gửi yêu cầu quyền.':'Chế độ đối chiếu quyền. Màn hình gốc có dữ liệu ngoài phạm vi hoặc chưa ghép được mã nhân viên mẫu. Các chỉ số dưới đây chỉ dùng minh họa.')+'</p>'+
       '<nav>'+routes()+'</nav><div class="v5rows">'+p.features.map(([app],i)=>read(i)&&(home||a===app)?rowText(i):'').join('')+'</div>';
    }
    document.body.innerHTML='<main id="v5scope"><b>VinaKIN · V5</b>　'+html(p?.name)+' '+html(p?.team)+body+'<footer>'+link(master,'Phân quyền V5')+' '+(p&&file!=='home.html'?link('home.html','Về Bàn Làm Việc'):'')+'</footer></main>';
  }
  function ask(i,op){
    if(!p||!p.features[i]||!p.rights[op])return;
    document.querySelector('#v5request')?.remove();
    const d=document.createElement('dialog');d.id='v5request';
    d.innerHTML='<form><strong>Yêu cầu quyền</strong><p>'+html(p.name)+' · '+html(p.features[i][1])+' · '+html(p.rights[op])+'</p>'+
     '<label>Lý do<input type="text" name="note" required maxlength="180" placeholder="Nêu nhu cầu công việc"></label><p role="status"></p><button type="button">Đóng</button> <button type="submit">Gửi Admin</button></form>';
    document.body.append(d);d.showModal();d.querySelector('button').onclick=()=>d.close();
    d.querySelector('form').onsubmit=e=>{
      e.preventDefault();if(snapshot()?.stamp!==saved.stamp)return location.reload();
      const note=e.target.elements.note.value.trim();if(!note)return;
      const all=JSON.parse(localStorage.getItem(queue)||'[]');
      const dup=all.some(x=>!x.done&&x.id===p.id&&x.i===i&&x.op===op);
      if(!dup){all.unshift({key:Date.now(),id:p.id,i,op,note});localStorage.setItem(queue,JSON.stringify(all))}
      d.querySelector('[role=status]').textContent=dup?'Đã có yêu cầu đang chờ.':'Đã gửi tới mục Phê duyệt quyền trong V5.';
      d.querySelector('[type=submit]').disabled=true;
    };
  }
  function follow(url){
    if(filename(url)==='settings.html'&&/^#roles(?:[/?]|$)/.test(url.hash)){
      location.replace('permissions.html'+(url.hash.includes('pending')?'#3.4':url.hash.includes('regional')?'#3.3':'#3.2'));return true;
    }
    return false;
  }
  if(follow(here)){window.vkV5.mount=false;return}
  if(mount){
    sessionStorage.setItem('vk.group.position',nativeRole);
    // The CRM adapter only supports three roles. Preserve the actual V5 identity when returning to Settings.
    const choiceKey='vk.settings.preview.person.v1';
    const choice=JSON.parse(sessionStorage.getItem(choiceKey)||'null');
    if(choice?.id===p.id)sessionStorage.setItem(choiceKey,JSON.stringify({...choice,crm:nativeRole}));
    sessionStorage.setItem('vk.chat.position',nativeRole);
    if(id)sessionStorage.setItem('hr.actor',id);
    if(staffApps.includes(file)){
      const as=file==='people.html'?(lead||role==='hr'?'hr':id):
        file==='payroll.html'?(lead?'director':role==='finance'&&read(10)?'finance':id):
        (lead?'director':id);
      here.searchParams.set('role',as);
      history.replaceState(history.state,'',here.href);
    }
  }
  function refresh(){
    if(snapshot()?.stamp!==saved?.stamp){document.documentElement.style.visibility='hidden';location.reload()}
  }
  addEventListener('pageshow',refresh);
  addEventListener('storage',e=>{if(e.key===key||!e.key)refresh()});
  if(p?.until)setInterval(refresh,30000);
  // Re-check navigation before existing hash routers see a different tab.
  function update(){
    const next=new URL(location.href);
    if(follow(next))return;
    const info=target(next);
    if(((crmTeam||crmSale)&&here.hash.split(/[/?]/)[0]!==next.hash.split(/[/?]/)[0])||
      info.row!==page.row||info.op!==page.op||info.mixed!==page.mixed||(!mount&&here.href!==next.href)||
      staffApps.includes(file)&&next.searchParams.get('role')!==here.searchParams.get('role')){
      document.documentElement.style.visibility='hidden';location.reload();
    }
  }
  addEventListener('hashchange',update,true);addEventListener('popstate',update,true);
  for(const method of ['replaceState','pushState']){
    const change=history[method].bind(history);
    history[method]=(...args)=>{const result=change(...args);update();return result};
  }

  const attr=el=>[el.getAttribute('aria-label'),el.title,el.innerText?.slice(0,100)].filter(Boolean).join(' ').trim();
  // Tách thao tác bị chặn khỏi chú thích hiển thị khi người dùng xin quyền.
  const lockedOps=new WeakMap();
  function opOf(b){
    if(b.hasAttribute('data-ask')||b.closest('#v5request,#v5scope,#v5dock'))return;
    if(lockedOps.has(b))return lockedOps.get(b);
    const s=attr(b);
    if(owner&&/tin nhắn|trò chuyện|hộp thư|mở chat|chat nhanh|mở mail/i.test(s))return 3;
    if(/^(đóng|hủy|quay lại|tìm kiếm|thoát|bỏ qua|xem |mở rộng|thu gọn|bộ lọc|làm mới|về |trình bày)/i.test(s))return;
    if(/tải (tệp )?mẫu|tải file mẫu/i.test(s))return;
    if(/(xuất (ra |file |dữ liệu |bảng |danh sách|excel|công|báo cáo|csv|tệp)|tải (xuống|danh sách|báo cáo)|^xuất$|^in (báo|đơn|phiếu))/i.test(s))return 5;
    if(/nhập (excel|khẩu|file|tệp|dữ liệu)|^excel$|^import/i.test(s)||b.matches('input[type=file]'))return 4;
    if(/^(duyệt|phê duyệt|từ chối|chốt kỳ|khóa kỳ|xác nhận duyệt|chấp thuận|kích hoạt)/i.test(s))return 6;
    if(/^(\+|thêm|tạo|lập |nhân bản|đăng ký|gửi tin|chấm (vào|ra)|check[- ]?(in|out))/i.test(s))return 2;
    if(/^(sửa|chỉnh sửa|đổi |thay |cập nhật|xóa|gỡ |lưu|thu hồi|hủy đơn|chuyển |phân công|giao phụ trách|bàn giao|điều chỉnh|khôi phục|gửi|áp dụng thay đổi|xác nhận|hoàn thành)/i.test(s))return 3;
  }
  function selector(el){
    if(el.matches('select')){
      const label=el.getAttribute('aria-label')||el.parentElement?.querySelector('label')?.textContent||'';
      return /vai trò|đổi người|tài khoản thử/i.test(label)||!!el.querySelector('option[value="director"]')||!!el.querySelector('option[value="VNK01"]');
    }
    return file==='hr.html'&&/đổi vai|chuyển vai|vai trò|đổi người dùng|đổi người xem|chọn tài khoản/i.test(attr(el));
  }
  function lock(el){
    if(el.closest('#v5dock,#v5request,#v5scope'))return;
    if(selector(el)){el.hidden=true;el.setAttribute('data-vhidden','');return}
    const app=apps[el.dataset.app];
    if(app!=null&&!open(app)){el.setAttribute('data-vhidden','');return}
    if(el.matches('a[href]')&&el.getAttribute('href')&&!el.getAttribute('href').startsWith('blob:')){
      const dest=new URL(el.getAttribute('href'),location.href);
      if(dest.origin===here.origin&&blocked(target(dest))&&!(filename(dest)==='settings.html'&&dest.hash.startsWith('#roles'))){
        el.setAttribute('data-vhidden','');return;
      }
    }
    if(page.row==null)return;
    const op=opOf(el);
    if(op!=null&&!can(page.row,op)){
      lockedOps.set(el,op);
      el.dataset.vlock=String(op);el.setAttribute('aria-disabled','true');
      if(!el.title)el.title='Yêu cầu quyền '+p.rights[op];
    }
  }
  const controls='button,[role=button],a[href],select,input[type=file],[data-app]';
  function sweep(node){
    if(node.nodeType!==1)return;
    if(node.matches(controls))lock(node);
    node.querySelectorAll(controls).forEach(lock);
  }
  function onClick(e){
    const req=e.target.closest('[data-ask]');
    if(req){e.preventDefault();e.stopImmediatePropagation();ask(...req.dataset.ask.split(',').map(Number));return}
    if(!mount||e.target.closest('#v5request,#v5dock'))return;
    const b=e.target.closest(controls);
    if(!b)return;
    const op=opOf(b);
    if(owner){
      const url=b.getAttribute('href')||'';
      if(/(?:^|[\/])mail\.html|^mailto:/i.test(url)||op!=null&&[2,3,4,6].includes(op)&&page.row!==12&&page.row!==13){
        e.preventDefault();e.stopImmediatePropagation();
        const info=document.getElementById('v5ownerNote')||document.createElement('div');
        info.id='v5ownerNote';info.setAttribute('role','status');
        info.textContent='Dùng tài khoản nghiệp vụ để thực hiện thao tác này.';
        info.style.cssText='position:fixed;left:50%;bottom:80px;transform:translateX(-50%);background:#102f56;color:white;padding:14px;border-radius:10px;z-index:2147483640';
        document.body.append(info);setTimeout(()=>info.remove(),3300);return;
      }
      if(op===5&&page.row!=null&&can(page.row,5)){
        try{
          const current=snapshot();
          if(!current||current.stamp!==saved.stamp||!current.account.owner)throw Error();
          current.db.acLog.unshift({actor:p.id,at:Date.now(),clock:new Date().toLocaleTimeString('vi-VN',{timeZone:'Asia/Ho_Chi_Minh'}),text:'Yêu cầu xuất dữ liệu · '+p.features[page.row][1]});
          current.stamp=Date.now()+'-'+Math.random();
          localStorage.setItem(key,JSON.stringify(current));saved.stamp=current.stamp;
        }catch{e.preventDefault();e.stopImmediatePropagation();location.reload();return}
      }
    }
    if(selector(b)||b.closest('[data-vhidden]')){e.preventDefault();e.stopImmediatePropagation();return}
    if(page.row!=null&&op!=null&&!can(page.row,op)){
      e.preventDefault();e.stopImmediatePropagation();ask(page.row,op);
    }
  }
  document.addEventListener('click',onClick,true);
  document.addEventListener('submit',e=>{
    if(!mount||page.row==null||e.target.closest('#v5request'))return;
    const op=e.submitter&&opOf(e.submitter);
    if(owner&&![12,13].includes(page.row)&&op!==5){e.preventDefault();e.stopImmediatePropagation();return}
    if(op!=null&&!can(page.row,op)||op==null&&![2,3,4,6].some(j=>can(page.row,j))){
      e.preventDefault();e.stopImmediatePropagation();ask(page.row,op??3);
    }
  },true);
  const style=document.createElement('style');
  style.textContent='[data-vhidden]{display:none!important}[data-vlock]{opacity:.65!important;cursor:help!important}[data-vlock]:after{content:" ⊘";font-size:12px}'+
   '#v5scope,#v5request,#v5dock{font:15px/1.55 Segoe UI,Arial,sans-serif;color:#17355a;box-sizing:border-box}#v5scope{margin:5vh auto;max-width:1080px;background:#f3f7fd;border:1px solid #dbe6f3;padding:clamp(16px,4vw,44px);border-radius:20px;min-height:0;display:block}#v5scope h1{color:#13325b;font-size:clamp(22px,4vw,32px);margin:14px 0}'+
   '#v5scope nav,#v5scope footer,#v5scope article p{display:flex;gap:7px;flex-wrap:wrap;padding-block:14px;position:static;background:transparent}#v5scope footer{margin-top:18px}#v5scope .v5rows{display:grid;grid-template-columns:repeat(auto-fit,minmax(min(100%,275px),1fr));gap:14px}#v5scope article{border-radius:14px;border:1px solid #d8e4f1;background:white;padding:18px}#v5scope article strong{font-size:18px}#v5scope small{display:block;color:#506987;margin:4px 0 12px}'+
   '#v5scope a,#v5scope button,#v5request button,#v5dock a,#v5scope article span{display:inline-block;font:600 14px/1.5 Segoe UI,Arial;border-radius:9px;padding:8px 12px;background:#145dcc;color:white;text-decoration:none;border:0;cursor:pointer}#v5scope article span{cursor:default;background:#e4f6ee;color:#0e6454}#v5scope article button,#v5request button[type=button]{background:#edf2fa;color:#385477}#v5request{max-width:min(420px,95vw);margin:auto;height:auto;border:0;border-radius:16px;padding:24px;background:#fff;box-shadow:0 20px 80px #091c442e}#v5request input{display:block;padding:10px;border:1px solid #b6c9e0;border-radius:8px;min-width:0;width:100%;box-sizing:border-box;color:#153456;background:#fff}#v5request::backdrop{background:#0d234b66}'+
   '#v5dock{position:fixed;z-index:2147483000;bottom:12px;left:12px;background:white;padding:5px;border-radius:12px;border:1px solid #bdd2e9;box-shadow:0 5px 24px #0d2b521c;max-width:calc(100vw - 24px)}#v5dock summary{cursor:pointer;font-size:12px;font-weight:650;padding:3px 8px;color:#1954a7}#v5dock nav{display:flex;flex-wrap:wrap;gap:6px;padding:8px;max-width:320px;background:white;position:static;max-height:65vh;overflow:auto}#v5dock a{font-size:12px}'+
   '@media(max-width:700px){#v5dock{bottom:79px;left:6px}#v5dock:not([open]) summary{max-width:75px;overflow:hidden;white-space:nowrap}}@media print{#v5dock{display:none}}';
  style.textContent+='#v5dock .v5ops{max-width:320px;padding:8px 10px;border-top:1px solid #d6e0f2}#v5dock .v5ops small{display:block;margin-bottom:6px}#v5dock .v5ops button,#v5dock .v5ops span{background:#edf3ff;color:#1b4a8c;border:0;display:inline-block;margin:2px;padding:6px 9px;border-radius:7px;font:500 13px/1.5 Segoe UI,Arial}#v5dock .v5ops button{cursor:pointer;color:#653607;background:#fff1d3}#v5dock .v5ops span{color:#04604f;background:#dff7ef}';
  if(!mount)style.textContent+='html body{background:#f6f9fe!important;display:block!important;height:auto!important;overflow:auto!important}body>:not(#v5scope,#v5request){display:none!important}';
  style.textContent+='#v5request[open]{position:fixed;inset:0;margin:auto;height:fit-content!important;min-height:0!important;width:min(430px,calc(100vw - 32px));max-height:calc(100dvh - 32px);overflow:auto;padding:22px;border:1px solid #cddff3;border-radius:16px}#v5request form{display:grid;grid-template-columns:1fr 1fr;gap:14px 10px;text-align:left}#v5request form>:not(button){grid-column:1/-1;margin:0}#v5request strong{font-size:21px}#v5request p{color:#395a7d;overflow-wrap:anywhere}#v5request p:empty{display:none}#v5request label{font-weight:600}#v5request input{margin-top:6px;font-weight:400}#v5request button{min-height:44px}#v5request button:focus-visible{outline:3px solid #fbbd4a;outline-offset:2px}';
  // The shared messenger also mounts outside Chat. Do not show message previews in the operating account.
  if(owner||technical)style.textContent+='.vh-dock .vh-float,.vh-dock .vh-thread,.vh-dock .vh-compose,.vh-dock .vq-composebar,[href^="mailto:"],[href$="mail.html"]{display:none!important}';
  document.head.append(style);
  addEventListener('DOMContentLoaded',()=>{
    if(!mount){fallback();return}
    const dock=document.createElement('details');dock.id='v5dock';
    dock.innerHTML='<summary>'+html(owner?'Quản trị vận hành':'V5 · '+p.id)+'</summary><nav>'+(owner?link('permissions.html#3.6','Phân quyền phòng ban')+link(ownerLink,'Báo cáo toàn công ty'):'')+link(master,'Phân quyền · '+p.name)+link('home.html','Bàn Làm Việc')+routes()+'</nav>';
    if(page.row!=null){
      const i=page.row;
      const box=document.createElement('div');box.className='v5ops';
      box.innerHTML='<strong>'+html(p.features[i][1])+'</strong><small>'+html(p.scopes[p.items[i].scope])+' · Chọn ⊘ để xin quyền</small>'+
        p.rights.map((r,op)=>can(i,op)?'<span>✓ '+html(r)+'</span>':'<button type="button" data-ask="'+i+','+op+'">⊘ '+html(r)+'</button>').join('');
      dock.append(box);
    }
    document.body.append(dock);sweep(document.body);
    new MutationObserver(records=>{
      for(const r of records)for(const node of r.addedNodes)sweep(node);
    }).observe(document.body,{subtree:true,childList:true});
  });
})();
