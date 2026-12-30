// V5 only. The current owner is a single id, independent of the technical admin role.
const policy=SystemView.operationPolicy;
const operations={owner:'AD',backup:'AP',rev:0,limits:{},order:{},history:[]};
const isTechnical=p=>!!p&&acBase(p)==='admin';
const isOwner=p=>isTechnical(p)&&acAlive(p)&&p.id===operations.owner;
const isBackup=p=>isTechnical(p)&&acAlive(p)&&p.id===operations.backup;
function opTitle(p){
 return isOwner(p)?'Quản trị vận hành':isBackup(p)?'Quản trị dự phòng':isTechnical(p)?'Quản trị kỹ thuật':acRoles[p.role].name;
}
const opTeams=()=>[...new Set(Object.values(acPeople).filter(p=>!isTechnical(p)).map(p=>p.team))].sort();
const opTeamLabel=t=>({B1:'Kinh doanh Bắc · B1',T1:'Kinh doanh Trung · T1'})[t]||t;
const opTeamPeople=t=>Object.values(acPeople).filter(p=>!isTechnical(p)&&p.team===t);
const opTeamCap=(p,i)=>operations.limits[p.team]?.rows?.[i];
const opRoleTier=r=>policy.roleTier(r.base,r.tier);
const opTierOf=p=>isOwner(p)?'operator':opRoleTier(acRoles[p.role]);
const opTierName=r=>policy.levels[opRoleTier(r)]||'Quản trị kỹ thuật';
const opTierMembers=t=>Object.values(acPeople).filter(p=>opTierOf(p)===t);
const opTierLimit=(p,i)=>operations.tiers?.[opTierOf(p)]?.rows?.[i];
const opTierRev=t=>JSON.stringify([operations.tiers?.[t]?.rev||0,acRows.length,
 opTierMembers(t).map(p=>[p.id,p.rev,p.role,acRoles[p.role].rev])]);
export function opAccess(p,i,row,preview){
 if(!acAlive(p)||!dEnabled(i))return dEmpty();
 if(isTechnical(p))return policy.privilegedRow(i,isOwner(p),acRows[i].slice(2));
 const base=policy.restrictRow(row,opTeamCap(p,i));
 const next=policy.tierView(base,opTierOf(p),preview?preview[i]:opTierLimit(p,i));
 if(next.ops!==base.ops||next.metrics.length!==base.metrics.length||next.scope<base.scope&&base.ops)next.viewLimited=true;
 return next;
}
function opOrder(kind,list){
 const order=operations.order[kind]||[];
 const rank=x=>order.includes(x.id)?order.indexOf(x.id):order.length;
 return list.slice().sort((a,b)=>rank(a)-rank(b));
}
const opDepartmentVersion=t=>JSON.stringify([operations.limits[t]?.rev||0,opTeamPeople(t).map(p=>[p.id,p.role,p.rev,acRoles[p.role].rev]),acRows.length]);
const opTypes=['person','role','binding','group','member','department','tier','delegate','root','zone','mandate','owner'];
function opTargets(req){
 const p=acPeople[req.id],d=req.payload;
 if(req.type==='tier')return opTierMembers(d.tier);
 if(req.type==='department')return opTeamPeople(d.team);
 if(req.type==='member')return d.rows.map(x=>acPeople[x.id]).filter(Boolean);
 if(req.type==='group')return Object.values(acPeople).filter(x=>Object.values(vBind[x.id]||{}).some(b=>vChain(b.group).some(g=>g.id===req.id)));
 if(req.type==='role')return Object.values(acPeople).filter(x=>x.role===req.id);
 return p?[p]:[];
}
function opHigh(r){
 if(r.type==='tier')return true;
 const bases=opTargets(r).map(acBase);
 if(r.payload.base)bases.push(r.payload.base);
 return r.high||policy.sensitive(r.type,bases);
}
function opCanPropose(r,p){
 if(r.type==='tier'){
  const {tier,rows}=r.payload;
  return isOwner(p)&&Object.hasOwn(policy.maxViewScope,tier)&&r.id==='tier-'+tier&&
   r.version===opTierRev(tier)&&Object.entries(rows).every(([i,x])=>acRows[i]&&
    policy.validView(x,tier,acRows[i].slice(2)));
 }
 if(r.type==='role'){
  const next=opRoleTier(r.payload);
  if(!next||acRoles[r.id]&&opRoleTier(acRoles[r.id])!==next)return false;
  if(!isOwner(p)&&r.source&&opRoleTier(acRoles[r.source])!==next)return false;
 }
 if(!acAlive(p))return false;
 if(r.type==='owner')return (isOwner(p)||isBackup(p)&&p.id===r.id)&&r.payload.rev===operations.rev&&
  r.id!==operations.owner&&isTechnical(acPeople[r.id])&&acAlive(acPeople[r.id]);
 if(r.type==='department')return isOwner(p)&&r.version===opDepartmentVersion(r.payload.team);
 if(isOwner(p))return true;
 if(isTechnical(p))return false;
 if(r.type==='member')return vValidate(r,p);
 const grant=acAccess[p.id];
 if(r.type==='person'&&acBase(p)==='manager'&&!acActive(grant))return p.team===acPeople[r.id]?.team&&p.id!==r.id&&!acHigh.includes(acBase(acPeople[r.id]));
 if(!acActive(grant)||grant.rev!==r.mandateRev||grant.team!==p.team)return false;
 if(r.type==='group')return !r.payload.revoked&&grant.tasks.includes('group')&&r.payload.team===p.team&&r.payload.rev===1&&
  !acHigh.includes(r.payload.base)&&Object.entries(r.payload.apps).every(([a,ops])=>grant.apps.includes(+a)&&vMask(ops,vLimit(p,+a))===ops);
 if(r.type==='binding')return opCanBind(p,acPeople[r.id],r.payload.role,r.payload.apps);
 if(!grant.tasks.includes(r.type))return false;
 if(r.type==='account')return r.payload.team===p.team&&r.payload.apps.every(a=>grant.apps.includes(a))&&!r.high;
 if(!['person','role'].includes(r.type)||opHigh(r))return false;
 if(r.type==='role'&&r.payload.team!==p.team)return false;
 if(r.type==='person'&&(!acPeople[r.id]||r.payload.mode!=='limit'))return false;
 const mine=acEffective(p),target=acPeople[r.id]||{id:'',team:r.payload.team};
 const fits=(i,ops)=>policy.assignable(p,target,grant,acRows[i][0],mine[i].ops,ops,todayVN());
 if(r.type==='person'){
  if(!opTargets(r).every(t=>t.id!==p.id&&t.team===p.team))return false;
  const old=acV4Effective(target),role=acRoles[target.role];
  return old.every((x,i)=>{
   const next=r.payload.rows[i]||role.items[i];
   return acExplain(x)===acExplain(next)||fits(i,next.ops)&&next.scope<=mine[i].scope&&next.metrics.every(m=>mine[i].metrics.includes(m));
  });
 }
 return !opTargets(r).some(t=>t.id===p.id||t.team!==p.team)&&r.payload.items.every((x,i)=>!x.ops||
  fits(i,x.ops)&&x.scope<=mine[i].scope&&x.metrics.every(m=>mine[i].metrics.includes(m)));
}
function opCanBind(actor,p,role,apps){
 const d=acAccess[actor.id],r=acRoles[role];
 if(!acAlive(p)||!r||r.base!==acBase(p)||!acActive(d)||!d.tasks.includes('binding')||acHigh.includes(r.base)||isTechnical(p)||r.team!==p.team)return false;
 if(opRoleTier(r)!==opTierOf(p))return false;
 const mine=acEffective(actor);
 return apps.length>0&&apps.every(a=>policy.assignable(actor,p,d,a,vLimit(actor,a),vRowsOps(r,a),todayVN())&&
  vRows(a).every(i=>!r.items[i].ops||r.items[i].scope<=mine[i].scope&&vMask(r.items[i].ops,mine[i].ops)===r.items[i].ops&&r.items[i].metrics.every(m=>mine[i].metrics.includes(m))));
}
export function opReview(req){
 req.author=acWho;
 req.mandateRev=acMandate()?.rev;
 req.ownerRev=operations.rev;
 const targets=opTargets(req);
 const viewOnly=req.type==='tier',secure=opHigh(req),immediate=acAdmin()&&(!secure||viewOnly)&&opTypes.includes(req.type);
 acCheck(opCanPropose(req,acMe()),'Chỉ trong phòng, ứng dụng, thời hạn và quyền được giao. Không tự cấp quyền.');
 if(!viewOnly&&targets.some(t=>acBase(t)==='director')&&opHigh(req))acCheck(Object.values(acPeople).some(u=>acAlive(u)&&acBase(u)==='director'&&!targets.includes(u)),'Cần một Giám đốc khác không bị ảnh hưởng để duyệt thay đổi này.');
 const people=targets.filter(acVisible).filter(p=>{
  if(!viewOnly)return true;
  const next=acEffective(p,req.payload.rows);
  return acEffective(p).some((row,i)=>acExplain(row)!==acExplain(next[i]));
 }).map(x=>x.name+' · '+x.id);
 const note=viewOnly?'Vận hành xác nhận bằng mã mẫu. Chỉ thay đổi giới hạn xem của cấp này.':immediate?'Quyền thông thường có hiệu lực ngay khi xác nhận.':'Cần Giám đốc duyệt độc lập.'+(secure?' Xác thực hai bước trên dữ liệu mẫu.':'');
 const form=acForm('Xác nhận thay đổi','<h3>'+esc(req.label)+'</h3><p class="note">'+note+'</p>'+
  (people.length?'<p><b>Ảnh hưởng '+people.length+' tài khoản</b> · '+esc(people.join(', '))+'</p>':viewOnly?'<p>Chưa làm đổi quyền thực tế của tài khoản hiện tại. Giới hạn này cũng áp dụng cho người được gán sau.</p>':'')+
  req.diff.map(([n,b,a])=>'<div class="to"><strong>'+esc(n)+'</strong><span>Trước · '+esc(b||'Chưa có')+'</span><b>Sau · '+esc(a||'Không cấp')+'</b></div>').join('')+
  (secure?vChallenge():''),v=>{
    acCheck(req.author===acWho&&req.ownerRev===operations.rev&&opCanPropose(req,acMe()));
    if(secure)vVerify();
    req.note=v.note;req.protected=secure;req.reviewed=true;
    if(!immediate)return acSubmit(req);
    acCheck(acValid(req),'Dữ liệu đã đổi. Mở lại phiếu.');
    commitRequest(()=>{
      const record={...req,ref:++acSeq,at:Date.now(),stage:'done',steps:[],direct:true};
      opApply(record);acInbox.unshift(record);acNote('Áp dụng trực tiếp #'+record.ref+' · '+record.label+' · '+record.note);
    });
    $('drawer').close();acMessage='Đã áp dụng · '+req.label;render();
  },immediate?'Xác nhận và áp dụng':'Gửi Giám đốc duyệt');
 form.elements.note.value=req.note;
}
function opApplySpecial(r){
 if(r.type==='tier'){
  const {tier,rows}=r.payload;
  const prev=(operations.tiers??={})[tier];
  (operations.tierHistory??=[]).unshift({ref:r.ref,tier,actor:r.author,rows:structuredClone(prev?.rows||{})});
  operations.tiers[tier]={rows:structuredClone(rows),rev:(prev?.rev||0)+1};
  opTierMembers(tier).forEach(p=>p.rev++);
 }
 if(r.type==='owner'){
  const old=operations.owner;
  Object.assign(operations,policy.handover(operations,r.author,r.id,acWho,r.payload.rev));
  acPeople[old].rev++;acPeople[r.id].rev++;
  for(const other of acInbox)if(other!==r&&acPending(other)&&other.ownerRev!=null){other.stage='closed';other.reason='Đổi người giữ quyền vận hành. Cần trình lại.'}
  acNote('Bàn giao quyền vận hành · '+old+' → '+r.id);
 }
 if(r.type==='department'){
  const {team,rows}=r.payload;
  operations.history.unshift({ref:r.ref,team,at:Date.now(),actor:r.author,rows:structuredClone(operations.limits[team]?.rows||{})});
  operations.limits[team]={rows:structuredClone(rows),rev:(operations.limits[team]?.rev||0)+1};
  opTeamPeople(team).forEach(p=>p.rev++);
 }
}

function opApply(r){
 opApplySpecial(r);
    r.stage='done';
    const p=acPeople[r.id];vApply(r);
    if(r.type==='account'){acPeople[r.id]=acPerson(r.id,r.payload.name,r.payload.role,r.payload.team,r.boss,r.payload.apps);acPeople[r.id].online=false;acPeople[r.id].device='';acPeople[r.id].first=firstState();acNote('Gửi thư mời mẫu · '+r.id);vDefaults(acPeople[r.id])}
    if(r.type==='role'){
     const next=structuredClone(r.payload);
     while(next.items.length<acRows.length)next.items.push(dEmpty());
     acRoles[r.id]=next;
     // Chỉ đưa ứng dụng mới vào nhóm mặc định của cấp vừa được duyệt.
     const group=vGroups[vDefault(next.base)];
     if(group&&!group.parent){
      for(const a of acAppList(next)){
       if(a<builtNames.length||group.apps[a]||group.initialized?.includes(a))continue;
       group.apps[a]='0123';(group.initialized??=[]).push(a);group.rev++;
      }
     }
    }
    if(r.type==='person'){acExceptions[r.id]=structuredClone(r.payload);p.rev++}
    if(r.type==='binding'){p.role=r.payload.role;p.apps=r.payload.apps;p.rev++;if(acExceptions[p.id]?.mode==='extra')acExceptions[p.id]=acExceptions[p.id].fallback}
    if(r.type==='zone'){acExtraByZone[r.id]=r.payload;p.rev++}
    if(r.type==='mandate'){acAccess[r.id]=structuredClone(r.payload);p.rev++}
}

export function opMigrate(){
 if(!isOwner(acPeople[operations.owner])){
  const remaining=vAdmins();
  acCheck(remaining.length,'Không còn tài khoản quản trị mẫu.');
  operations.owner=remaining.find(p=>p.id==='AD')?.id||remaining[0].id;
 }
 if(operations.backup===operations.owner||!isBackup(acPeople[operations.backup])){
  operations.backup=vAdmins().find(p=>p.id!==operations.owner)?.id||'';
 }
 for(const [id,d] of Object.entries(acAccess))if(!d.team)d.team=acPeople[id]?.team;
 for(const r of acInbox)if(acPending(r)&&!r.reviewed&&opHigh(r)){r.stage='closed';r.reason='Quyền cao cần xác thực lại.'}
}
export function opEditBound(row,i,p){
 const caps=[p?opTeamCap(p,i):undefined];
 if(!acAdmin()&&acMandate())caps.push(acEffective(acMe())[i]);
 const bound=policy.restrictRow(row,...caps);
 return p&&!isTechnical(p)?policy.tierView(bound,opTierOf(p),opTierLimit(p,i)):bound;
}
export function opTeamHint(p){
 if(isTechnical(p))return '<p class="note">'+esc(opTitle(p))+(isOwner(p)?' · Xem và xuất toàn công ty. Dùng tài khoản nghiệp vụ để lập và duyệt chứng từ.':' · Không có quyền xem số liệu nghiệp vụ.')+'</p>';
 const rows=operations.limits[p.team]?.rows||{};
 return '<div class="op-inline"><span>'+esc(opTierName(acRoles[p.role]))+' · '+esc(opTeamLabel(p.team))+' · '+Object.keys(rows).length+' giới hạn phòng</span>'+
 (acAdmin()?acTool('Quyền phòng ban','opTeam:'+opTeams().indexOf(p.team)):'')+'</div>';
}
export function opCenter(){
 if(!acAdmin()&&!acDir()&&!isTechnical(acMe()))return '';
 const home=acAdmin(),owner=acPeople[operations.owner];
 const actions=home?acTool('Chuyển quyền chủ','opTransfer')+acTool('Phòng ban','opTeam',true):
 isBackup(acMe())?acTool('Đề nghị tiếp quản','opBackup',true):'';
 const summary='<section class="op-center"><div><div class="op-kicker">Quản trị vận hành</div><h2>'+esc(owner.name)+' · '+esc(owner.id)+'</h2><p>Toàn công ty · Dự phòng '+esc(operations.backup||'chưa chỉ định')+'</p></div><div class="op-row">'+actions+'</div></section>';
 if(!home)return summary;
 return summary+opTierPanel()+'<div class="op-row op-short">'+
 acTool('Nhân viên','go:3:9')+acTool('Vai trò và cấp bậc','go:3:0')+acTool('Nhóm quyền','go:3:7')+
 acTool('Báo cáo toàn công ty','opReport')+acTool('Lịch sử phòng ban','opHistory')+'</div>'+
 acCard('Phân quyền phòng ban','Giới hạn được áp dụng cho cả nhân viên mới. Quyền cá nhân vẫn theo vai trò và nhóm.','',
 acTable(['Phòng ban / đội','Nhân viên','Giới hạn',''],opTeams().map((team,i)=>[
 btn(esc(opTeamLabel(team)),'opTeam:'+i,'name'),opTeamPeople(team).length,
 Object.keys(operations.limits[team]?.rows||{}).length+' chức năng',acTool('Thiết lập','opTeam:'+i)])));
}
function opTierPanel(){
 const actions=acTool('Lịch sử cấp','opTierHistory')+acTool('+ Tạo vai trò','acNewRole',true);
 const cards=Object.entries(policy.levels).map(([tier,name],j)=>{
  const owner=tier==='operator',count=opTierMembers(tier).filter(acAlive).length;
  const limited=Object.keys(operations.tiers?.[tier]?.rows||{}).length;
  const tag=owner?'Toàn công ty':limited?limited+' giới hạn':acScopes[policy.maxViewScope[tier]];
  return '<button type="button" class="op-tier" data-act="opTier:'+tier+'"><span class="op-num">0'+(j+1)+'</span>'+
   '<span class="op-legend"><b>'+esc(name)+'</b><small>'+count+' tài khoản · '+esc(tag)+'</small></span><span aria-hidden="true">›</span></button>';
 });
 return acCard('Quyền xem theo cấp','Chọn cấp để đặt giới hạn. Phòng, vai trò và từng người có thể được xem ít hơn.',actions,
  '<div class="op-tiers">'+cards.join('')+'</div>');
}
function opTierIndexes(tier){
 const profiles=Object.values(acCeiling).filter(r=>policy.tierOptions(r.base).includes(tier));
 return acRows.flatMap((_,i)=>dEnabled(i)&&profiles.some(r=>/[01]/.test(r.items[i]?.ops||''))?[i]:[]);
}
function opTierEditor(tier){
 acCheck(acAdmin()&&Object.hasOwn(policy.levels,tier));
 if(tier==='operator'){
  const p=acMe();
  return modal('Vận hành · '+esc(p.name),'<div class="access"><p class="note">Một chủ vận hành xem và xuất số liệu toàn công ty. Tài khoản dự phòng chưa được xem. Chuyển quyền chủ cần duyệt độc lập.</p>'+
   '<p>Tạo vai trò cho ba cấp còn lại, đặt phạm vi và chọn chỉ số. Mở từng mốc chấm công cần lý do. Tin nhắn riêng và hộp thư cá nhân được giữ riêng.</p></div>',
   acTool('Báo cáo toàn công ty','opReport')+acTool('+ Tạo vai trò','acNewRole',true));
 }
 const max=policy.maxViewScope[tier],people=opTierMembers(tier).filter(acAlive);
 const prev=operations.tiers?.[tier]?.rows||{},indexes=opTierIndexes(tier);
 const apps=[...new Set(indexes.map(i=>acRows[i][0]))];
 const controls='<p class="note">'+people.length+' tài khoản đang hoạt động · Tối đa '+esc(acScopes[max])+
  (tier==='department'?' · Quản lý kinh doanh chỉ xem đội mình.':'')+'</p>'+
  '<div class="op-row op-summary">'+people.map(p=>acSmall(p.name,p.id)).join('')+'</div>'+
  '<p class="sub">Bỏ Xem chi tiết để chỉ xem số tổng hợp. Bỏ cả hai để ẩn chức năng. Việc chọn lại chỉ khôi phục quyền đã được cấp.</p>'+
  acField('Ứng dụng','application',[['all','Tất cả ứng dụng'],...apps.map(a=>[a,acApps[a]])],'all')+
  '<div id="opViews">'+indexes.map(i=>{
    const [a,title,...metrics]=acRows[i],x=prev[i]||{ops:'01',scope:max,metrics};
    return '<section class="perm-field op-cap" data-idx="'+i+'" data-app="'+a+'"><div class="one"><h3>'+esc(acApps[a])+' · '+esc(title)+'</h3>'+
     '<select name="range'+i+'" aria-label="Phạm vi '+esc(title)+'">'+acOptions(acScopes.slice(0,max+1).map((s,j)=>[j,s]),x.scope)+'</select></div>'+
     '<div class="checkline">'+acPick('summary'+i,0,'Xem tổng hợp',x.ops.includes('0'))+
     acPick('detail'+i,1,'Xem chi tiết',x.ops.includes('1'))+'</div>'+
     '<div class="checkline op-metrics">'+metrics.map(m=>acPick('metric'+i,m,m,x.metrics.includes(m))).join('')+'</div>'+
     '<div class="op-row"><button type="button" data-limit="off">Ẩn chức năng</button><button type="button" data-limit="default">Theo vai trò</button></div></section>';
  }).join('')+'</div>';
 const form=acForm('Quyền xem · '+policy.levels[tier],controls,(v,fd)=>{
  const rows=structuredClone(prev);
  for(const i of indexes){
   const ops=(fd.has('summary'+i)?'0':'')+(fd.has('detail'+i)?'1':'');
   const metrics=ops.includes('0')?fd.getAll('metric'+i):[];
   const scope=ops?Number(v['range'+i]):0;
   acCheck(policy.validView({ops,scope,metrics},tier,acRows[i].slice(2)),'Kiểm tra phạm vi và chỉ số của '+acRows[i][1]+'.');
   if(ops==='01'&&scope===max&&metrics.length===acRows[i].length-2)delete rows[i];
   else rows[i]={ops,scope,metrics};
  }
  opSubmitTier(tier,rows,v.note);
 });
 const filter=form.elements.application;
 const blocks=[...form.querySelectorAll('#opViews section')];
 filter.onchange=()=>blocks.forEach(s=>s.hidden=filter.value!=='all'&&filter.value!==s.dataset.app);
 for(const s of blocks){
  const i=s.dataset.idx,summary=form.elements['summary'+i],detail=form.elements['detail'+i];
  const fields=[...s.querySelectorAll('.op-metrics input')];
  const scope=form.elements['range'+i];
  const sync=()=>{scope.disabled=!summary.checked&&!detail.checked};
  sync();
  summary.onchange=()=>{fields.forEach(el=>el.checked=summary.checked);sync()};
  detail.onchange=sync;
  fields.forEach(x=>x.onchange=()=>{summary.checked=fields.some(el=>el.checked);sync()});
  s.onclick=e=>{
   const action=e.target.dataset.limit;if(!action)return;
   s.querySelectorAll('input').forEach(el=>el.checked=action==='default');
   scope.value=String(max);sync();
  };
 }
}
function opSubmitTier(tier,rows,note){
 acCheck(acAdmin()&&Object.hasOwn(policy.maxViewScope,tier));
 const prev=operations.tiers?.[tier]?.rows||{},diff=[];
 const explain=x=>x?acExplain(x):'Theo vai trò · tối đa '+acScopes[policy.maxViewScope[tier]];
 for(const [i,[a,title]] of acRows.entries()){
  if(explain(prev[i])!==explain(rows[i]))diff.push([acApps[a]+' · '+title,explain(prev[i]),explain(rows[i])]);
 }
 acCheck(diff.length,'Chưa có thay đổi.');
 acSubmit({type:'tier',id:'tier-'+tier,label:'Quyền xem · '+policy.levels[tier],version:opTierRev(tier),note,payload:{tier,rows},diff});
}
function opTierHistory(){
 acCheck(acAdmin());
 modal('Lịch sử quyền theo cấp','<div class="access">'+acTable(['Phiếu','Cấp','Người lập',''],(operations.tierHistory||[]).map(x=>[
  '#'+x.ref,esc(policy.levels[x.tier]),esc(acName(x.actor)),acTool('Khôi phục bản trước','opRestoreTier:'+x.ref)]))+'</div>');
}
function opTransfer(backup){
 acCheck(backup?isBackup(acMe()):acAdmin());
 const list=vAdmins().filter(p=>!isOwner(p)&&(!backup||p.id===acWho));
 acCheck(list.length,'Cần thêm một quản trị kỹ thuật trước khi bàn giao.');
 const opts=list.map(p=>[p.id,p.name+' · '+p.id]);
 acForm(backup?'Kích hoạt dự phòng':'Chuyển quyền vận hành','<p class="note">Chỉ có một chủ vận hành. Sau khi duyệt, chủ cũ chuyển sang dự phòng, các phiếu quyền đang chờ phải trình lại.</p>'+
 acField('Người tiếp nhận','target',opts,operations.backup),(v)=>{
  acCheck(list.some(p=>p.id===v.target));
  acSubmit({type:'owner',id:v.target,label:'Bàn giao quyền vận hành',note:v.note,payload:{rev:operations.rev},diff:[
   ['Chủ vận hành',acName(operations.owner),acName(v.target)],['Dự phòng',operations.backup?acName(operations.backup):'—',acName(operations.owner)]
  ]});
 });
}
function opTeam(index=0){
 acCheck(acAdmin());
 const teams=opTeams();
 let team=teams[index]||teams[0];
 const f=acForm('Quyền theo phòng ban','<div class="fields">'+acField('Phòng ban / đội','unit',teams.map((t,i)=>[i,opTeamLabel(t)]),teams.indexOf(team))+
 acField('Ứng dụng','filter',[['','Tất cả'],...vIds().map(a=>[a,acApps[a]])],'')+'</div><div id="opCaps"></div>',(v,fd)=>{
  const next={};
  for(const i of indexes()){
    const ops=fd.getAll('op'+i).join(''),metrics=ops.includes('0')?fd.getAll('mt'+i):[];
    const scope=Number(v['sc'+i]);
    acCheck(!ops||/[01]/.test(ops),'Chọn ít nhất một quyền xem ở '+acRows[i][1]+' hoặc bỏ cả dòng.');
    acCheck(vMask(ops,vAll)===ops&&[0,1,2,3].includes(scope)&&metrics.every(m=>acRows[i].slice(2).includes(m)));
    if(ops!==vAll||scope!==3||metrics.length!==acRows[i].length-2)next[i]={ops,scope,metrics};
  }
  for(const [i,x] of Object.entries(operations.limits[team]?.rows||{}))if(!indexes().includes(+i))next[i]=x;
  opSubmitTeam(team,next,v.note);
 });
 const indexes=()=>acRows.map((_,i)=>i).filter(i=>dEnabled(i)&&![12,13].includes(i));
 const panel=$('opCaps');
 const draw=()=>{
  team=teams[+f.elements.unit.value];
  const limits=operations.limits[team]?.rows||{};
  panel.innerHTML='<p class="note">'+opTeamPeople(team).map(p=>esc(p.name)).join(' · ')+'</p><p class="sub">Mỗi dòng giới hạn quyền đã cấp. Mặc định theo vai trò. Bỏ chọn để chặn. Chọn lại để cho phép trong giới hạn vai trò.</p>'+
  indexes().map(i=>{
   const [a,name,...metrics]=acRows[i],current=limits[i];
   return '<section class="perm-field op-cap" data-app-index="'+a+'"><div class="one"><h3>'+esc(acApps[a])+' · '+esc(name)+'</h3>'+
   '<select aria-label="Phạm vi '+esc(name)+'" name="sc'+i+'">'+acOptions(acScopes.map((s,j)=>[j,j===3?'Theo vai trò':'Tối đa · '+s]),current?.scope??3)+'</select></div><div class="checkline">'+
   SystemView.operationTitles.map((t,j)=>acPick('op'+i,j,t,current?current.ops.includes(j):true)).join('')+'</div><div class="op-row">'+
   metrics.map(m=>acPick('mt'+i,m,m,current?current.metrics.includes(m):true)).join('')+
   '<button type="button" data-mode="clear">Chặn dòng</button><button type="button" data-mode="reset">Theo vai trò</button></div></section>';
  }).join('');
  filter();
 };
 const filter=()=>panel.querySelectorAll('[data-app-index]').forEach(row=>row.hidden=f.elements.filter.value!==''&&row.dataset.appIndex!==f.elements.filter.value);
 const dirty=()=>[...panel.querySelectorAll('input,select')].some(el=>el.tagName==='INPUT'?el.checked!==el.defaultChecked:!el.selectedOptions[0]?.defaultSelected);
 f.elements.unit.onchange=()=>{
  if(dirty()&&!confirm('Bỏ thay đổi chưa lưu để chọn phòng ban khác?')){f.elements.unit.value=teams.indexOf(team);return}
  draw();
 };
 f.elements.filter.onchange=filter;
 panel.onclick=e=>{
  const mode=e.target.dataset.mode;if(!mode)return;
  const row=e.target.closest('section');
  row.querySelectorAll('input').forEach(el=>el.checked=mode==='reset');row.querySelector('select').value='3';
 };
 draw();
}
function opSubmitTeam(team,rows,note){
 acCheck(acAdmin()&&opTeams().includes(team));
 const prev=operations.limits[team]?.rows||{},diff=[];
 for(let i=0;i<acRows.length;i++){
  const explain=x=>x?acExplain(x):'Theo vai trò';
  if(explain(prev[i])!==explain(rows[i]))diff.push([acRows[i][1],explain(prev[i]),explain(rows[i])]);
 }
 acCheck(diff.length,'Chưa có thay đổi.');
 acSubmit({type:'department',id:'unit-'+team,label:'Phòng ban · '+opTeamLabel(team),version:opDepartmentVersion(team),note,payload:{team,rows},diff});
}
function opHistory(){
 acCheck(acAdmin());
 modal('Lịch sử quyền phòng ban','<div class="access">'+acTable(['Phiếu','Phòng','Người lập',''],operations.history.map(x=>[
  '#'+x.ref,esc(opTeamLabel(x.team)),esc(acName(x.actor)),acTool('Khôi phục bản trước','opRestore:'+x.ref)]))+'</div>');
}
function opSort(kind){
 acCheck(acAdmin()&&['roles','groups'].includes(kind));
 let rows=opOrder(kind,Object.values(kind==='roles'?acRoles:vGroups));
 const f=acForm(kind==='roles'?'Sắp xếp cấp quyền':'Sắp xếp nhóm','<p class="note">Kéo từng dòng hoặc dùng ↑ ↓. Thứ tự hiển thị không thay đổi quyền hoặc cấp cha.</p><input type="hidden" name="order"><div id="opOrder"></div>',v=>{
  acCheck(acAdmin());
  commitRequest(()=>{operations.order[kind]=rows.map(r=>r.id);acNote('Sắp xếp '+(kind==='roles'?'vai trò':'nhóm')+' · '+v.note)});
  $('drawer').close();render();
 },'Lưu thứ tự');
 const holder=$('opOrder');
 const draw=()=>{
  f.elements.order.value=rows.map(r=>r.id).join(',');
  holder.innerHTML=rows.map((r,i)=>'<div class="op-sort" draggable="true" data-pos="'+i+'"><span>⠿</span><b>'+esc(r.name)+'</b>'+
  ['↑','↓'].map((label,k)=>'<button type="button" data-step="'+(k?1:-1)+'" '+((k?i===rows.length-1:i===0)?'disabled':'')+' aria-label="'+(k?'Hạ ':'Nâng ')+esc(r.name)+'">'+label+'</button>').join('')+'</div>').join('');
 };
 const move=(from,to)=>{rows=policy.moveItem(rows,from,to);draw();holder.children[to].querySelector('button:not(:disabled)')?.focus()};
 holder.onclick=e=>{if(e.target.dataset.step){const i=+e.target.parentNode.dataset.pos;move(i,i+Number(e.target.dataset.step))}};
 let picked;
 holder.ondragstart=e=>{picked=+e.target.closest('[data-pos]').dataset.pos;e.dataTransfer.setData('text/plain',String(picked))};
 holder.ondragover=e=>e.preventDefault();
 holder.ondrop=e=>{e.preventDefault();const dest=e.target.closest('[data-pos]');if(dest&&picked!=null)move(picked,+dest.dataset.pos);picked=null};
 holder.ondragend=()=>{picked=null};
 draw();
}

function opReport(){
 acCheck(acAdmin());
 const p=acMe(),items=acEffective(p);
 dSamples(p);
 let pos=0;
 const list=acRows.flatMap(([a,title,...metrics],i)=>metrics.map(m=>[a,title,m,acSample[pos++],i]))
   .filter(([,,, ,i])=>items[i]?.ops.includes('5'));
 const links=vIds().filter(a=>vHas(p,a)).map(a=>'<a class="vgo" href="'+esc(vRoutes[a]||dRoute(a))+'">'+esc(acApps[a])+'</a>').join('');
 modal('Báo cáo toàn công ty','<div class="access"><p class="note">Dữ liệu V5 mô phỏng · Toàn bộ phòng ban. Không bao gồm tin nhắn riêng, thư riêng, ảnh và GPS.</p><div class="op-row">'+links+'</div>'+
 acTable(['Ứng dụng','Chức năng','Chỉ số','Giá trị'],list.map(([a,t,m,v])=>[esc(acApps[a]),esc(t),esc(m),esc(v)]))+'</div>',
 acTool('Đối soát chấm công','opEvidence')+acTool('Xuất CSV','opDownload',true));
 $('detail').querySelector('[data-act="opDownload"]').onclick=()=>{
  acCheck(acAdmin());
  const output=[['Ứng dụng','Chức năng','Chỉ số','Giá trị'],...list.map(([a,t,m,v])=>[acApps[a],t,m,v])];
  const csv=output.map(r=>r.map(value=>'"'+String(value??'').replace(/^\s*[=+\-@]/,"'$&").replaceAll('"','""')+'"').join(',')).join('\r\n');
  commitRequest(()=>acNote('Xuất báo cáo mẫu toàn công ty · '+list.length+' chỉ số'));
  const a=document.createElement('a');a.href=URL.createObjectURL(new Blob(['\ufeff',csv],{type:'text/csv;charset=utf-8'}));
  a.download='VinaKIN-van-hanh-'+todayVN()+'.csv';a.click();setTimeout(()=>URL.revokeObjectURL(a.href),2000);
 };
}
export function opOpenReport(){
 const action=new URLSearchParams(location.search).get('ops');
 if(action&&acAdmin()&&location.hash==='#3.6'){
  history.replaceState(null,'',location.pathname+'#3.6');
  if(action==='report')opReport();else if(action==='evidence'&&vHas(acMe(),4))opEvidence();
 }
}
document.addEventListener('click',event=>{
 const button=event.target.closest('button[data-act]');
 if(!button||!button.dataset.act.startsWith('op'))return;
 const [action,id]=button.dataset.act.split(':');
 try{
  if(action==='opBackup')return opTransfer(true);
  acCheck(acAdmin());
  if(action==='opTransfer')opTransfer(false);
  if(action==='opTier')return opTierEditor(id);
  if(action==='opTierHistory')return opTierHistory();
  if(action==='opRestoreTier'){
   const entry=operations.tierHistory?.find(h=>h.ref===+id);acCheck(entry);
   return opSubmitTier(entry.tier,entry.rows,'Khôi phục giới hạn trước phiếu #'+entry.ref);
  }
  if(action==='opTeam')opTeam(+id||0);
  if(action==='opSort')opSort(id);
  if(action==='opReport')opReport();
  if(action==='opEvidence')opEvidence();
  if(action==='opHistory')opHistory();
  if(action==='opRestore'){
    const x=operations.history.find(h=>h.ref===+id);acCheck(x);
    opSubmitTeam(x.team,x.rows,'Khôi phục giới hạn trước phiếu #'+x.ref);
  }
 }catch(error){acError(error)}
});

function opEvidence(){
 acCheck(acAdmin()&&vHas(acMe(),4));
 const data=/* PROOF_SAMPLE */[];
 acForm('Đối soát mốc công','<p class="note">Mốc mẫu ngày 18/12/2026. Cần ghi lý do trước khi mở trạng thái ảnh và khoảng cách GPS.</p>'+
 acField('Mốc cần xem','record',data.map(p=>[p.id,p.employee+' · '+p.time+' · '+(p.kind==='in'?'Vào':'Ra')+' · '+p.id]),''),v=>{
  const p=data.find(x=>x.id===v.record);acCheck(p&&acAdmin()&&vHas(acMe(),4));
  commitRequest(()=>acNote('Đối soát '+p.id+' · '+v.note));
  modal('Đối soát · '+esc(p.employee),'<div class="access"><p class="note">Đã ghi nhật ký · '+esc(v.note)+'</p>'+
   acTable(['Mốc','Thông tin mẫu'],[['Ngày và giờ',viDay(p.day)+' · '+esc(p.time)],['Điểm',esc(p.site)],['Khoảng cách GPS',p.distance+' m · sai số '+p.accuracy+' m'],['Ảnh tại chỗ',p.photo?'Đã chụp (mô phỏng, không lưu ảnh thật)':'Thiếu ảnh'],['Cảnh báo',esc(p.issues.join(', ')||'Không có')]])+'</div>');
 },'Ghi nhật ký và xem');
}

export function opCanBindHere(p){
 return !acAdmin()&&acCan('binding')&&p.id!==acWho&&p.team===acMe().team&&acAlive(p)&&
 !isTechnical(p)&&!acHigh.includes(acBase(p))&&Object.values(acRoles).some(r=>r.base===acBase(p)&&r.team===p.team);
}
