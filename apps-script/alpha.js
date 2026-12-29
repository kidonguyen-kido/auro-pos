// ===== v1.0.5 alpha: cổng cho app cài trên điện thoại. Chỉ dùng trong script BẢN THỬ. =====
const REMOTE={
  openCounter:pin=>openCounter(pin),
  api:(token,action,data)=>api(token,action,data),
  closeShift:(token,pin,expected)=>closeShift(token,pin,expected),
  changePin:(token,oldPin,newPin)=>changePin(token,oldPin,newPin),
  logout:token=>logout(token)
};
function reply_(v){return ContentService.createTextOutput(JSON.stringify(v)).setMimeType(ContentService.MimeType.JSON)}
function doGet(){return reply_({ok:true,app:'AURO POS API',version:'1.0.5-alpha'})}
function doPost(e){
  try{
    const {fn,args}=JSON.parse(e.postData.contents);
    check_(Object.prototype.hasOwnProperty.call(REMOTE,fn)&&Array.isArray(args),'Yêu cầu không hợp lệ.');
    return reply_({ok:true,result:REMOTE[fn](...args)});
  }catch(err){return reply_({ok:false,error:String(err&&err.message||err)})}
}
// Chạy một lần trong trình biên tập của bản sao. PIN thử hiện trong Nhật ký thực thi.
function setupAlpha(){
  const db=SpreadsheetApp.getActiveSpreadsheet();
  check_(db&&db.getName().includes('v1.0.5 alpha'),'Chỉ chạy trong bản sao v1.0.5 alpha.');
  locked_(()=>{
    const p=props_();
    check_(!p.getProperty('db')||p.getProperty('db')===db.getId(),'Script đang trỏ tới bảng tính khác. Dừng lại.');
    // releaseV1=done: không để installV1_ đổi tên bản sao thành tên bản thật.
    p.setProperties({db:db.getId(),releaseV1:'done',dailyBillsMigration28:'done',brand:settings_(db).name});
    if(!p.getProperty('hash')){
      const pin=String(parseInt(uid_().replace(/-/g,'').slice(0,12),16)%1000000).padStart(6,'0');
      pin_(pin);console.log('PIN thử: '+pin+' (đổi trong app: Cài đặt > Đổi PIN)');
    }
    console.log('Đã nối với: '+db.getName());
  });
}
