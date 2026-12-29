'use strict';
function fixture(){
  const rows=[['Tên khách hàng','Điện thoại','Email','Nhóm khách']];
  for(let n=1;n<=5000;n++){
    const id=String(n).padStart(4,'0');
    rows.push(['Khách mẫu '+id,'090090'+id,'lo77-'+id+'@example.test','Đại lý']);
  }
  return rows;
}
function check(rows){
  if(!rows?.length||rows.length<2)throw Error('Cần một dòng tiêu đề và ít nhất một khách hàng.');
  if(rows.length>5001)throw Error('Chỉ kiểm tra tối đa 5.000 khách mỗi lần.');
  const head=rows[0].map(x=>x.trim().toLocaleLowerCase('vi'));
  const name=head.indexOf('tên khách hàng'),phone=head.indexOf('điện thoại'),email=head.indexOf('email');
  if(name<0||phone<0)throw Error('Cần cột Tên khách hàng và Điện thoại. Tải tệp mẫu để xem định dạng.');
  if(new Set(head).size!==head.length||head.includes(''))throw Error('Kiểm tra cột trống hoặc trùng tên ở hàng đầu.');
  if(head.includes('số phiếu')||head.includes('số đơn hàng'))throw Error('Chỉ dùng danh sách khách hàng. Không tách dòng chứng từ.');
  const seen=new Map(),mails=new Map(),errors=[],parts=[];
  for(let i=1;i<rows.length;i++){
    const row=rows[i],p=(row[phone]||'').replace(/[ .()-]+/g,'').replace(/^\+84/,'0'),mail=(row[email]||'').trim().toLowerCase();
    const issues=[];
    if(row.length>head.length)issues.push('Thừa cột');
    if(!row[name]?.trim())issues.push('Thiếu tên');
    if(!/^0\d{9,10}$/.test(p))issues.push('Kiểm tra số điện thoại');
    if(mail&&!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(mail))issues.push('Kiểm tra email');
    if(row.some((x,k)=>/^[=+@-]/.test(x.trim())&&!(k===phone&&/^\+84[\d .()-]+$/.test(x.trim()))))issues.push('Ô bắt đầu như công thức');
    if(seen.has(p))issues.push('Trùng điện thoại với dòng '+seen.get(p));
    if(mail&&mails.has(mail))issues.push('Trùng email với dòng '+mails.get(mail));
    if(issues.length){errors.push([...rows[0].map((_,k)=>row[k]||''),String(i+1),issues.join(' · ')]);continue}
    seen.set(p,i+1);if(mail)mails.set(mail,i+1);
    if(!parts.length||parts.at(-1).length>2000)parts.push([rows[0]]);
    parts.at(-1).push(row);
  }
  return {parts,errors};
}
if(typeof module!=='undefined')module.exports={check,fixture};
else{
  const $=id=>document.getElementById(id);
  const count=n=>n.toLocaleString('vi-VN');
  function save(name,rows){
    const data=VKSheet.writeXlsx([{name:'Khách hàng',rows}]);
    if(data.byteLength>VKSheet.maxFile){$('status').textContent='Lô vượt 10 MB. Hãy chia nhỏ tệp gốc.';return;}
    const a=document.createElement('a');a.download=name+'.xlsx';a.href=URL.createObjectURL(new Blob([data],{type:'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet'}));a.click();setTimeout(()=>URL.revokeObjectURL(a.href),3000);
  }
  function render(rows){
    const {parts,errors}=check(rows);
    $('status').textContent=count(rows.length-1)+' dòng · '+count(rows.length-errors.length-1)+' hợp lệ sơ bộ · '+count(errors.length)+' cần kiểm tra';
    $('parts').replaceChildren();
    const make=(text,fn)=>{const b=document.createElement('button');b.textContent=text;b.onclick=fn;$('parts').append(b)};
    parts.forEach((chunk,i)=>make('Tải lô '+(i+1)+' · '+count(chunk.length-1)+' dòng',()=>save('VinaKIN-KH-'+(i+1),chunk)));
    if(errors.length)make('Tải các dòng cần sửa',()=>save('VinaKIN-can-sua',[[...rows[0],'Dòng gốc','Lỗi kiểm tra'],...errors]));
    $('issues').textContent=errors.slice(0,8).map(row=>'Dòng '+row.at(-2)+' · '+row.at(-1)).join('\n');
    $('result').hidden=false;
  }
  function lock(value){for(const button of document.querySelectorAll('input,button'))button.disabled=value}
  $('sample').onclick=()=>{const rows=fixture();$('file').value='';render(rows)};
  $('download').onclick=()=>save('VinaKIN-5000',fixture());
  $('file').onchange=async e=>{
    const f=e.target.files[0];if(!f)return;
    lock(true);$('result').hidden=true;$('status').textContent='Đang đọc tệp trên máy…';
    try{
      if(f.size>VKSheet.maxFile)throw Error('Tệp vượt 10 MB.');
      const sheets=await VKSheet.readSheets(f.name,await f.arrayBuffer());
      if(sheets.length!==1)throw Error('Hãy chọn tệp gồm một trang khách hàng để tránh bỏ sót các trang khác.');
      render(sheets[0].rows);
    }catch(err){$('status').textContent=err.message}
    finally{lock(false);$('file').value=''}
  };
  if(typeof VKSheet !== 'undefined' && typeof VKSheet.readSheets === 'function' && typeof VKSheet.writeXlsx === 'function'){
    $('status').textContent='';
    lock(false);
  }else{
    $('status').textContent='Chưa tải được bộ đọc Excel. Vui lòng tải lại trang.';
  }
}
