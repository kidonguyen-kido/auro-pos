// ===== AURO app v1.0.5: cổng cho app cài trên điện thoại, iPad. =====
// Tệp riêng (app-gateway.gs) trong script đang bán hàng. Mã.gs và bản web giữ nguyên, không sửa.
// App và bản web có phiên đăng nhập riêng (appSession và session) nên dùng song song không đẩy nhau ra.
const APP_REMOTE={
  openCounter:pin=>{
    const session=appUnlock_(pin);
    return {session,data:api(session.token,'init')};
  },
  api:(token,action,data)=>api(token,action,data),
  closeShift:(token,pin,expected)=>{
    const r=closeShift(token,pin,expected);
    if(r.time)props_().deleteProperty('appSession');
    return r;
  },
  changePin:(token,oldPin,newPin)=>changePin(token,oldPin,newPin),
  logout:token=>locked_(()=>{session_(token);props_().deleteProperty('appSession');return true})
};
// Gắn với ngày, ca và mã PIN hiện tại: sang ngày, chốt ca hay đổi PIN ở bất kỳ máy nào thì phiên của app hết hiệu lực.
function appHash_(day,token,shift){return hash_('app|'+day+'|'+token+'|'+shift+'|'+props_().getProperty('hash'))}
// Giống unlock() của bản web, chỉ khác chỗ lưu phiên.
function appUnlock_(pin){
  return locked_(()=>{
    verify_(pin);
    const token=uid_()+uid_(),day=fmt_(new Date());
    const db=SpreadsheetApp.openById(props_().getProperty('db'));recover_(db);autoCloseIfDue_(db,new Date());const shift=openShift_(db);
    props_().setProperties({appSession:appHash_(day,token,shift),sessionShift:shift});
    return {token,day,expires:date_(day).getTime()+86400000,now:Date.now()};
  });
}
function appSessionCheck_(){
  let open=false;
  return token=>{
    const p=props_(),shift=p.getProperty('sessionShift'),want=p.getProperty('appSession');
    check_(typeof token==='string'&&token.length===72&&shift&&want&&want===appHash_(fmt_(new Date()),token,shift),'SESSION: Vui lòng mở khóa lại.');
    if(open)return;
    // Bản web có thể đã chốt ca này: khi đó app cũng phải vào ca lại.
    const s=sheet_(SpreadsheetApp.openById(p.getProperty('db')),SHIFT_TAB),row=s.getRange(s.getLastRow(),1,1,5).getValues()[0];
    check_(row[0]===shift&&row[4]==='Đang mở','SESSION: Ca đã chốt. Vui lòng mở khóa lại.');
    open=true;
  };
}
function appReply_(v){return ContentService.createTextOutput(JSON.stringify(v)).setMimeType(ContentService.MimeType.JSON)}
function doPost(e){
  try{
    // Chỉ có hiệu lực trong lần gọi này. Bản web chạy ở lần gọi khác nên vẫn dùng session_ gốc.
    session_=appSessionCheck_();
    const {fn,args}=JSON.parse(e.postData.contents);
    check_(Object.prototype.hasOwnProperty.call(APP_REMOTE,fn)&&Array.isArray(args),'Yêu cầu không hợp lệ.');
    return appReply_({ok:true,result:APP_REMOTE[fn](...args)});
  }catch(err){return appReply_({ok:false,error:String(err&&err.message||err)})}
}
