'use strict';
// Các mã, khoảng cách và mốc giờ sau chỉ dùng để thử Q32, Q33. Không nhận thông tin liên hệ.
const transferModel=(()=>{
 const dealers=[
  {id:'DL-01',district:'Quận 7',city:'TP.HCM',brand:'GERTIO',km:2.6,active:true},
  {id:'DL-02',district:'Nhà Bè',city:'TP.HCM',brand:'GERTIO',km:6.8,active:true},
  {id:'DL-03',district:'Quận 4',city:'TP.HCM',brand:'GERTIO',km:1.2,active:false},
  {id:'DL-04',district:'Quận 1',city:'TP.HCM',brand:'ROMADIO',km:2.1,active:true},
  {id:'DL-05',district:'Bến Lức',city:'Tây Ninh',brand:'GERTIO',km:24,active:true}
 ];
 const initial=()=>({web:false,call:false,replied:false,slot:null,elapsed:0,used:[],closed:'',minutes:0,events:[]});
 function reason(s,d){
   if(!d.active)return 'Đã tạm dừng';
   if(d.city!=='TP.HCM')return 'Khác tỉnh, thành';
   if(d.brand!=='GERTIO')return 'Khác thương hiệu';
   if(s.used.includes(d.id))return 'Đã quá hạn';
   if(s.slot===d.id)return s.replied?'Đã phản hồi':'Chờ phản hồi';
   return '';
 }
 const available=s=>dealers.filter(d=>!reason(s,d)).sort((a,b)=>a.km-b.km);
 const next=s=>available(s)[0];
 const labels={
  web:'Ghi nhận đồng ý trên biểu mẫu',call:'Xác nhận lại qua cuộc gọi',reject:'Khách từ chối',
  send:'Chuyển cho đại lý',reply:'Đại lý phản hồi',withdraw:'Khách rút đồng ý',
  plus:'Thêm 1 giờ',late:'Thử quá hạn 24 giờ',won:'Đã chốt',lost:'Không chốt',tick:'Thêm 1 phút'
 };
 function step(s,a){
   if(!Object.hasOwn(labels,a)||s.closed)throw Error('Hồ sơ đã đóng hoặc thao tác không phù hợp.');
   let update={},note=labels[a];
   const waiting=s.slot&&!s.replied;
   switch(a){
     case 'web': if(s.web)throw Error('Đã xác nhận trên biểu mẫu.');update.web=true;break;
     case 'call': if(!s.web||s.call)throw Error('Cần xác nhận trên biểu mẫu trước khi hỏi lại.');update.call=true;break;
     case 'withdraw':
     case 'reject':
       if((a==='withdraw')!==s.call)throw Error('Kiểm tra lại bước đồng ý.');
       update={web:false,call:false,closed:note,slot:null,replied:false};break;
     case 'send':
       if(!s.web||!s.call||s.slot||!next(s))throw Error('Cần đủ hai xác nhận và đại lý phù hợp.');
       update={slot:next(s).id,elapsed:0};note+=' '+update.slot;break;
     case 'reply':
       if(!waiting||s.elapsed>1440)throw Error('Không có lượt chờ phản hồi.');
       update.replied=true;note=s.slot+' đã phản hồi';break;
     case 'plus':case 'late':case 'tick':{
       if(!waiting)throw Error('Chỉ chạy đồng hồ khi đang chờ.');
       const delta=a==='late'?1441-s.elapsed:a==='plus'?60:1;
       update={minutes:s.minutes+delta,elapsed:s.elapsed+delta};
       if(update.elapsed>1440){
         const used=[...s.used,s.slot],replacement=next({...s,used,slot:null});
         update={...update,used,slot:replacement?.id||null,elapsed:0};
         note=s.slot+' quá 24 giờ · '+(replacement?'Chuyển sang '+replacement.id:'Chờ quản lý phân công');
       }
       break;
     }
     case 'won':case 'lost':
       if(!s.slot||!s.replied)throw Error('Chưa có phản hồi từ đại lý.');
       update.closed=note;note=s.slot+' · '+note;break;
   }
   const t={...s,...update};
   return {...t,events:[...s.events,{a,note,time:t.minutes}]};
 }
 function replay(actions){
   if(!Array.isArray(actions)||actions.length>3000)throw Error('Phiên mẫu không hợp lệ.');
   return actions.reduce(step,initial());
 }
 return {dealers,initial,reason,next,step,labels,replay};
})();
if(typeof module!=='undefined')module.exports=transferModel;
