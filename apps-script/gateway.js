// ===== AURO app v1.0.5: cổng cho app cài trên điện thoại, iPad. =====
// Tệp riêng (app-gateway.gs) trong script đang bán hàng. Mã.gs giữ nguyên, không sửa.
// Tối đa APP_DEVICES máy đăng nhập cùng lúc. Máy tiếp theo vẫn vào được, máy lâu không dùng nhất phải nhập lại PIN.
const APP_DEVICES=5;
const APP_REMOTE={
  openCounter:pin=>{
    const session=appUnlock_(pin);
    return {session,data:api(session.token,'init')};
  },
  api:(token,action,data)=>action==='editEntry'?editEntry_(token,data):action==='report'&&data&&data.day?dayReport_(token,data):api(token,action,data),
  closeShift:(token,pin,expected)=>{
    const r=closeShift(token,pin,expected);
    if(r.time)props_().deleteProperty('appSessions');
    return r;
  },
  changePin:(token,oldPin,newPin)=>changePin(token,oldPin,newPin),
  logout:token=>locked_(()=>{session_(token);const s=appSessions_(),h=hash_(token);appSave_(s,s.list.filter(v=>v[0]!==h));return true})
};
// appSessions = {k, list:[[mã băm của phiên, lần dùng gần nhất], ...]}.
// k gắn với ngày, ca và mã PIN hiện tại: sang ngày, chốt ca hay đổi PIN thì mọi máy phải nhập lại PIN.
function appSessions_(){
  const p=props_(),k=hash_('app|'+fmt_(new Date())+'|'+p.getProperty('sessionShift')+'|'+p.getProperty('hash'));
  let s=null;try{s=JSON.parse(p.getProperty('appSessions'))}catch(e){}
  return s&&s.k===k&&Array.isArray(s.list)?s:{k,list:[]};
}
function appSave_(s,list){props_().setProperty('appSessions',JSON.stringify({k:s.k,list}))}
// Giống unlock() trong Mã.gs, chỉ khác chỗ lưu phiên.
function appUnlock_(pin){
  return locked_(()=>{
    verify_(pin);
    const token=uid_()+uid_(),day=fmt_(new Date());
    const db=SpreadsheetApp.openById(props_().getProperty('db'));recover_(db);autoCloseIfDue_(db,new Date());const shift=openShift_(db);
    props_().setProperty('sessionShift',shift);
    const s=appSessions_(),list=[[hash_(token),Date.now()],...s.list].sort((a,b)=>b[1]-a[1]).slice(0,APP_DEVICES);
    appSave_(s,list);
    return {token,day,expires:date_(day).getTime()+86400000,now:Date.now()};
  });
}
function appSessionCheck_(){
  let open=false;
  return token=>{
    const p=props_(),shift=p.getProperty('sessionShift'),s=appSessions_(),me=typeof token==='string'&&token.length===72&&shift?s.list.find(v=>v[0]===hash_(token)):null;
    check_(me,'SESSION: Vui lòng mở khóa lại.');
    if(open)return;
    // Ca có thể đã được chốt tự động: khi đó app phải vào ca lại.
    const t=sheet_(SpreadsheetApp.openById(p.getProperty('db')),SHIFT_TAB),row=t.getRange(t.getLastRow(),1,1,5).getValues()[0];
    check_(row[0]===shift&&row[4]==='Đang mở','SESSION: Ca đã chốt. Vui lòng mở khóa lại.');
    open=true;
    // Ghi lần dùng gần nhất, mỗi máy nhiều nhất một lần mỗi phút.
    if(Date.now()-me[1]>60000){me[1]=Date.now();appSave_(s,s.list)}
  };
}
// Sửa một khoản thu chi đã ghi. Mượn đường 'entry' của api để giữ nguyên các bước kiểm tra phiên, khóa ghi và ca bán hàng.
function editEntry_(token,x){
  entry_=editLine_;
  return api(token,'entry',x);
}
// Nội dung trước khi sửa được nối vào cuối mô tả, giống cách ghi khi hủy. Ngày giờ và loại thu/chi không đổi.
function editLine_(db,x){
  const a=rows_(db,'Thu_chi'),i=a.findIndex(r=>r[0]===key_(x.id)),r=a[i];
  check_(r&&!r[8]&&['INCOME','EXPENSE'].includes(r[3]),'Không sửa được khoản này.');
  check_(r[9]==='VALID','Khoản này đã bị hủy.');
  const text=r[5] instanceof Date?r[5].toISOString():String(r[5]),cut=text.search(/ \[Sửa \d{4}-\d\d-\d\d /),desc=cut<0?text:text.slice(0,cut);
  const now=[r[4],desc,r[6],r[7]],next=[x.category,str_(x.note,300,true),num_(x.amount,1),x.method];
  if(JSON.stringify(now)===JSON.stringify(next))return true;
  check_(JSON.stringify(x.old)===JSON.stringify(now),'Khoản này vừa được sửa trên máy khác. Hãy tải lại rồi thử lại.');
  check_((next[0]===now[0]||CATS[r[3]].includes(next[0]))&&[CASH,BANK].includes(next[3]),'Kiểm tra danh mục và phương thức.');
  if(next[2]!==now[2]||next[3]!==now[3]){
    // Tiền của ca đã chốt đã được đếm và lưu lại, nên không đổi số tiền hay phương thức nữa.
    const s=sheet_(db,SHIFT_TAB),open=s.getRange(s.getLastRow(),3).getValue();
    check_(r[10] instanceof Date&&open instanceof Date&&+r[10]>=+open,'Ca của khoản này đã chốt. Chỉ sửa được danh mục và mô tả.');
  }
  r[4]=next[0];r[6]=next[2];r[7]=next[3];
  r[5]=next[1]+(cut<0?'':text.slice(cut))+' [Sửa '+stamp_(new Date())+' • trước: '+[now[2],now[3],now[0],now[1]].join(' • ')+']';
  check_(r[5].length<20000);
  commit_(db,[['Thu_chi',i+2,[r]]]);return true;
}
// Báo cáo của một ngày đã qua, chỉ đọc. Dùng lại report_ của Mã.gs, chỉ thay ngày trong lần gọi này.
function dayReport_(token,x){
  check_(x.period==='day');date_(x.day);
  const today=saleDay_;
  saleDay_=db=>{check_(x.day<=today(db),'Chưa có báo cáo của ngày này.');return x.day};
  // balances_ gốc tạo dòng mới khi thiếu, nên ngày cũ đọc thẳng từ bảng, không ghi gì.
  balances_=savedBalances_;
  return api(token,'report',{period:'day'});
}
function savedBalances_(db,day){
  const s=sheet_(db,'Bao_cao_ngay'),n=s.getLastRow()-1;if(n<1)return null;
  const i=s.getRange(2,1,n,1).getValues().findIndex(r=>r[0] instanceof Date&&fmt_(r[0])===day);
  return i<0?null:s.getRange(i+2,9,1,10).getValues()[0].map(v=>typeof v==='number'?v:null);
}
function appReply_(v){return ContentService.createTextOutput(JSON.stringify(v)).setMimeType(ContentService.MimeType.JSON)}
function doPost(e){
  try{
    // Chỉ có hiệu lực trong lần gọi này.
    session_=appSessionCheck_();
    const {fn,args}=JSON.parse(e.postData.contents);
    check_(Object.prototype.hasOwnProperty.call(APP_REMOTE,fn)&&Array.isArray(args),'Yêu cầu không hợp lệ.');
    return appReply_({ok:true,result:APP_REMOTE[fn](...args)});
  }catch(err){return appReply_({ok:false,error:String(err&&err.message||err)})}
}
// Bản web cũ đã đóng ngày 29/12/2026: thay doGet trong Mã.gs để link của app không mở ra giao diện web cũ.
doGet=function(){return ContentService.createTextOutput('Bản web AURO đã đóng. Vui lòng dùng app: https://kidonguyen-kido.github.io/auro-pos/')};
