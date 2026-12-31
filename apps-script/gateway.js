// ===== AURO app v1.0.5: cổng cho app cài trên điện thoại, iPad. =====
// Tệp riêng (app-gateway.gs) trong script đang bán hàng.
// Tối đa APP_DEVICES máy đăng nhập cùng lúc. Máy tiếp theo vẫn vào được, máy lâu không dùng nhất phải nhập lại PIN.
const APP_DEVICES=5;
const G={open:'Đang mở',auto:'Đã chốt tự động',closed:'Đã chốt',orders:'Don_hang',items:'Chi_tiet_don',daily:'Bao_cao_ngay',customer:false,color:'#99292c',
  slip:'Phiếu chốt ca',slipNote:'App tự ghi lúc chốt ca và đọc lại để hiện phiếu. Không sửa bằng tay.',
  viewOnly:'Quầy đã đóng, chỉ xem được. Muốn bán tiếp, hãy cập nhật app rồi bấm Mở lại ca.',newShift:'SESSION: Ca đã thay đổi. Vui lòng nhập PIN để vào lại.',
  money:n=>(n<0?'−':'')+String(Math.abs(Math.round(n))).replace(/\B(?=(\d{3})+$)/g,'.')+' ₫',
  t:{day:'Ngày bán hàng',open:'Mở ca',close:'Chốt ca',again:'Đã mở lại',before:'Lần chốt trước',count:'Số bill đã thu',gross:'Doanh số đơn',pos:'Doanh thu POS',outside:'Doanh thu ngoài POS',sales:'Tổng doanh thu',income:'Thu khác',refund:'Hoàn tiền',expense:'Khoản chi',netCash:'Tiền mặt ròng',netBank:'Chuyển khoản ròng',unpaid:'Còn chưa thu'}};
const APP_REMOTE={
  openCounter:pin=>{
    const session=appUnlock_(pin);
    return {session,data:init_(session.token)};
  },
  api:(token,action,data)=>{
    if(viewing_())viewPatch_(action);
    if(action==='init')return init_(token);
    if(action==='report'&&data&&data.day)return dayReport_(token,data);
    if(action==='orderPage'&&data&&(data.f||data.q))return findOrders_(token,data);
    if(action==='slip')return through_(token,db=>slip_(db,data||{}));
    // Bản app cũ còn hỏi lịch lệch tiền. AURO không đếm tiền nữa nên luôn trống.
    if(action==='gaps'){session_(token);return {}}
    if(action==='closeInfo')return closeInfo_(token);
    if(action==='making')return making_(token);
    if(action==='made')return made_(token,data);
    if(action==='editEntry')return editEntry_(token,data);
    if(!ORDER_WRITES.includes(action))return api(token,action,data);
    try{return api(token,action,data)}finally{pulse_()}
  },
  pulse:rev=>typeof rev==='string'&&CacheService.getScriptCache().get('pulse')===rev,
  closeShift:(token,pin,expected)=>closeCounter_(token,pin,expected),
  startShift:(token,pin)=>startShift_(token,pin),
  changePin:(token,oldPin,newPin)=>changePin(token,oldPin,newPin),
  logout:token=>locked_(()=>{session_(token);forget_(token);return true})
};
// appSessions = {k, list:[[mã băm của phiên, lần dùng gần nhất], ...]}.
// k gắn với ngày, ca và mã PIN hiện tại: sang ngày, chốt ca hay đổi PIN thì mọi máy phải nhập lại PIN.
function appSessions_(){
  const p=props_(),k=hash_('app|'+fmt_(new Date())+'|'+p.getProperty('sessionShift')+'|'+p.getProperty('hash'));
  let s=null;try{s=JSON.parse(p.getProperty('appSessions'))}catch(e){}
  return s&&s.k===k&&Array.isArray(s.list)?s:{k,list:[]};
}
function appSave_(s,list){props_().setProperty('appSessions',JSON.stringify({k:s.k,list}))}
// Giống unlock() trong Mã.gs, chỉ khác chỗ lưu phiên, và ca của ngày bán hàng này đã chốt thì chỉ vào xem.
function appUnlock_(pin){
  return locked_(()=>{
    verify_(pin);
    const db=SpreadsheetApp.openById(props_().getProperty('db'));recover_(db);autoCloseIfDue_(db,new Date());
    return login_(db);
  });
}
function login_(db){
  const p=props_(),token=uid_()+uid_(),day=fmt_(new Date()),shut=closedShift_(db),shift=shut||openShift_(db);
  if(shut)p.setProperty('viewShift',shut);else p.deleteProperty('viewShift');
  p.setProperty('sessionShift',shift);
  const s=appSessions_(),list=[[hash_(token),Date.now()],...s.list].sort((a,b)=>b[1]-a[1]).slice(0,APP_DEVICES);
  appSave_(s,list);
  // Ca đang mở luôn kết thúc lúc 02:00: tới giờ đó app tự về màn hình khóa, không hiện quầy đang mở nữa.
  const end=shut?Infinity:+date_(fmt_(lastShift_(db).row[2]))+26*3600000;
  return {token,day,expires:Math.min(date_(day).getTime()+86400000,end),now:Date.now()};
}
function forget_(token){const s=appSessions_(),h=hash_(token);appSave_(s,s.list.filter(v=>v[0]!==h))}
function appSessionCheck_(){
  let open=false;
  return token=>{
    const p=props_(),shift=p.getProperty('sessionShift'),s=appSessions_(),me=typeof token==='string'&&token.length===72&&shift?s.list.find(v=>v[0]===hash_(token)):null;
    check_(me,'SESSION: Vui lòng mở khóa lại.');
    if(open)return;
    // Ca có thể đã được chốt tự động: khi đó app phải vào ca lại.
    const t=sheet_(SpreadsheetApp.openById(p.getProperty('db')),SHIFT_TAB),row=t.getRange(t.getLastRow(),1,1,5).getValues()[0];
    check_(row[0]===shift&&(row[4]===G.open||viewing_()),'SESSION: Ca đã chốt. Vui lòng mở khóa lại.');
    open=true;
    // Ghi lần dùng gần nhất, mỗi máy nhiều nhất một lần mỗi phút.
    if(Date.now()-me[1]>60000){me[1]=Date.now();appSave_(s,s.list)}
  };
}
// ----- Đơn đang làm -----
// Chỉ đọc bảng đơn. Dấu tích nằm trong thuộc tính `made` của script, theo ca, không ghi vào sheet.
// Đơn tạo trước MAKING_FROM (lúc đưa tính năng này lên) không hiện, vì khi đó chưa ai tích.
const MAKING_FROM=new Date('2026-12-30T17:10:00+07:00').getTime();
const ORDER_WRITES=['save','pay','propose','cancel','refund','settle','deleteInvoice'];
// Mỗi lần đơn hay dấu tích đổi thì đổi `pulse`. Máy khác hỏi `pulse` thường xuyên, chỉ tải lại khi khác.
function pulse_(){
  try{const v=uid_();CacheService.getScriptCache().put('pulse',v,21600);return v}catch(e){return ''}
}
// Đổi món sau khi đã tích thì dấu này khác đi và đơn hiện lại. App tính cùng một cách.
function itemSign_(items){
  let h=0;
  for(const c of items.map(v=>v.id+'|'+(v.pref||'Đá')+'|'+Number(v.qty)).sort().join())h=(h*31+c.charCodeAt(0))%4294967296;
  return h.toString(36).padStart(7,'0').slice(-4);
}
// Mỗi dấu tích 12 ký tự: 8 ký tự đầu của mã đơn và 4 ký tự dấu của món.
function madeList_(p,shift){
  let m=null;try{m=JSON.parse(p.getProperty('made'))}catch(e){}
  return m&&m.s===shift?m.v.match(/.{12}/g)||[]:[];
}
function made_(token,x){
  key_(x.id);check_(/^[a-z0-9]{4}$/.test(x.sign));
  return through_(token,()=>{
    const p=props_(),shift=p.getProperty('sessionShift'),id=x.id.slice(0,8).toLowerCase(),list=madeList_(p,shift).filter(v=>v.slice(0,8)!==id);
    if(x.done===true)list.push(id+x.sign);
    p.setProperty('made',JSON.stringify({s:shift,v:list.slice(-700).join('')}));
    pulse_();return true;
  });
}
// Đọc không cần khóa để không chen ngang lúc bán hàng. Nếu đúng lúc có máy đang ghi, hoặc máy này lâu không dùng, thì đọc lại theo đường có khóa.
function making_(token){
  const p=props_(),cache=CacheService.getScriptCache(),me=typeof token==='string'&&appSessions_().list.find(v=>v[0]===hash_(token));
  if(!viewRow_&&me&&Date.now()-me[1]<600000&&!p.getProperty('redo')){
    const rev=cache.get('pulse'),r=rev&&readMaking_(SpreadsheetApp.openById(p.getProperty('db')));
    if(r&&!p.getProperty('redo')&&cache.get('pulse')===rev)return r;
  }
  return through_(token,readMaking_);
}
function readMaking_(db){
  const p=props_(),rev=CacheService.getScriptCache().get('pulse')||pulse_(),day=saleDay_(db),days=new Map(),dayOf=d=>{const k=+d;if(!days.has(k))days.set(k,fmt_(d));return days.get(k)};
  const today=rows_(db,'Don_hang').filter(r=>r[14]==='COMMITTED'&&r[13]!=='CANCELLED'&&r[2] instanceof Date&&dayOf(r[2])===day);
  const live=today.filter(r=>r[13]!=='REFUNDED'&&+r[17]>=MAKING_FROM),marks=new Map(madeList_(p,p.getProperty('sessionShift')).map((v,i)=>[v.slice(0,8),[v.slice(8),i]]));
  const items=new Map(live.map(r=>[r[0],[]]));
  if(live.length){
    for(const a of rows_(db,'Chi_tiet_don'))if(items.has(a[1]))items.get(a[1]).push({id:a[3],name:a[4],qty:a[6],pref:a[9]||''});
    // Bill đã thu tiền rồi sửa thì món nằm trong bản sửa đã xác nhận.
    for(const v of revisions_(db))if(v[6]==='DONE'&&items.has(v[1]))items.set(v[1],JSON.parse(v[5]).items.map(a=>({id:a.id,name:a.name,qty:a.qty,pref:a.pref||''})));
  }
  const open=[],done=[];
  for(const r of live){
    const list=items.get(r[0]);if(!list.length)continue;
    const mark=marks.get(r[0].slice(0,8).toLowerCase()),sign=itemSign_(list),o={id:r[0],no:r[1],type:r[5],at:+r[17],items:list,sign};
    if(mark&&mark[0]===sign)done.push([mark[1],o]);else open.push(mark?{...o,changed:true}:o);
  }
  done.sort((a,b)=>b[0]-a[0]);
  return {rev,day,total:today.length,open:open.slice(-80),done:done.slice(0,12).map(v=>v[1]),doneCount:done.length};
}
// ----- Quầy đã đóng, phiếu chốt ca -----
// Chốt ca xong, đăng nhập lại chỉ để xem: thuộc tính viewShift giữ mã ca đã chốt đang được xem. Mọi thao tác ghi bị chặn.
// Phiếu chốt nằm ở cột G.slip của trang ngày bán hàng, mỗi dòng là "Nhãn: giá trị".
const VIEW_ACTIONS=['init','menu','categoryList','request','priorDue','orderPage','preview','detail','ledger','report','balances','making','slip','gaps'];
let viewRow_=null;
function viewing_(){const p=props_(),v=p.getProperty('viewShift');return !!v&&v===p.getProperty('sessionShift')}
// Trước 02:00 vẫn là ngày bán hàng hôm trước.
function bizDay_(){return fmt_(new Date(Date.now()-2*3600000))}
function lastShift_(db){const s=sheet_(db,SHIFT_TAB),last=s.getLastRow();return {s,last,row:last>1?s.getRange(last,1,1,5).getValues()[0]:null}}
// Giờ mở ngày bán hàng. Từ 02:00 tới giờ này quầy luôn đóng, dù ca trước chốt tay hay tự chốt. Hẹn giờ trong Mã.gs cũng dùng giá trị này.
const OPEN_AT='10:30';
function early_(){const now=fmt_(new Date(),'HH:mm');return now>='02:00'&&now<OPEN_AT}
// Mã ca đã chốt nếu lần đăng nhập này chỉ để xem. Tới giờ mở của ngày bán hàng mới thì đăng nhập mở ca.
function closedShift_(db){
  const {row}=lastShift_(db);
  return row&&row[4]!==G.open&&row[2] instanceof Date&&(early_()||fmt_(row[2])>=bizDay_())?row[0]:'';
}
// Cho các hàm đọc của Mã.gs chạy trên ca đã chốt, chỉ có hiệu lực trong lần gọi này.
function viewPatch_(action){
  check_(VIEW_ACTIONS.includes(action),G.viewOnly);
  const p=props_(),db=SpreadsheetApp.openById(p.getProperty('db')),{row}=lastShift_(db);
  check_(row&&row[0]===p.getProperty('sessionShift')&&row[4]!==G.open,G.newShift);
  viewRow_=row;const day=fmt_(row[2]),open=[row[0],row[1],row[2],'',G.open];
  saleDay_=()=>day;autoCloseIfDue_=(d,now,info)=>{if(info)info.row=open;return false};
  viewApi_(db,open);
}
function closedInfo_(){
  if(!viewRow_)return null;
  const [,,open,end,status]=viewRow_,same=fmt_(open)>=bizDay_(),[h,m]=OPEN_AT.split(':');
  return {day:fmt_(open),time:end instanceof Date?fmt_(end,'HH:mm'):'',auto:status===G.auto,same,openAt:OPEN_AT,opens:!same&&early_()?+date_(fmt_(new Date()))+(h*60+ +m)*60000:0};
}
function init_(token){if(!viewRow_&&viewing_())viewPatch_('init');return {...api(token,'init'),closed:closedInfo_()}}
// Mở ca từ màn hình quầy đã đóng. Cùng ngày bán hàng thì mở lại đúng ca vừa chốt và phải nhập PIN.
function startShift_(token,pin){
  const session=locked_(()=>{
    session_(token);
    const p=props_(),db=SpreadsheetApp.openById(p.getProperty('db')),{s,last,row}=lastShift_(db);
    check_(viewing_()&&row&&row[0]===p.getProperty('sessionShift')&&row[4]!==G.open,G.newShift);
    const same=fmt_(row[2])>=bizDay_();check_(same||!early_(),'Quầy mở lúc '+OPEN_AT+'.');
    recover_(db);
    if(same){verify_(pin);reopen_(db,s,last,row)}
    forget_(token);
    return login_(db);
  });
  return {session,data:init_(session.token)};
}
function reopen_(db,s,last,row){
  const now=fmt_(new Date(),'HH:mm dd/MM/yyyy'),cell=s.getRange(last,4),c=slipColumn_(s),old=String(s.getRange(last,c).getValue());
  cell.setNote([cell.getNote(),G.t.close+' '+(row[3] instanceof Date?fmt_(row[3],'HH:mm dd/MM'):'')+', '+G.t.again+' '+now].filter(Boolean).join('\n'));
  putSlip_(s,last,c,G.t.again+': '+now+(old?'\n'+old:''));
  s.getRange(last,4,1,20).setValues([['',G.open,...shiftLine_(last)]]);SpreadsheetApp.flush();
}
// Đọc mỗi bảng một lần trong lần gọi này. Chỉ dùng khi không còn ghi vào đơn và thu chi nữa.
function memo_(){const read=rows_,m={};rows_=(db,n)=>m[n]||(m[n]=read(db,n))}
// Mượn đường 'void' của api để giữ nguyên các bước kiểm tra phiên, khóa ghi và ca bán hàng.
function through_(token,fn){void_=db=>fn(db);return api(token,'void')}
function closeInfo_(token){return through_(token,db=>{memo_();return shiftInfo_(db,currentShift_(db))})}
// Bản app cũ (v1.2.0) còn đọc balances lúc chốt ca: trả ô trống kèm dòng tiền trong ca, số đếm gửi về không lưu.
function shiftInfo_(db,c){const n=null,t=c.preview.totals;return {...c.preview,balances:[n,n,n,n,t[5],t[6],n,n,n,n],review:review_(db,saleDay_(db))}}
// Bill cần xem lại trước khi chốt: chưa thu, đã hoàn, giảm từ 20% trở lên.
function review_(db,day){
  const out={unpaid:[],refunded:[],cut:[],prior:{count:0,amount:0}},revs=revisions_(db),days=new Map();
  const dayOf=d=>{const k=+d;if(!days.has(k))days.set(k,fmt_(d));return days.get(k)};
  for(const r of rows_(db,G.orders)){
    if(r[14]!=='COMMITTED'||r[13]==='CANCELLED'||!(r[2] instanceof Date))continue;
    const d=dayOf(r[2]);if(r[13]==='UNPAID'&&d<day){out.prior.count++;out.prior.amount+=r[9]}
    if(d!==day)continue;
    const o=latest_(summary_(r),revs),v={id:o.id,no:o.no,time:o.time,total:o.total,discount:o.discount,customer:o.customer||''};
    if(r[13]==='UNPAID')out.unpaid.push(v);else if(r[13]==='REFUNDED')out.refunded.push(v);
    if(r[13]!=='REFUNDED'&&o.subtotal>0&&o.discount/o.subtotal>=0.2)out.cut.push(v);
  }
  out.prior.amount=cents_(out.prior.amount);return out;
}
function cents_(v){return Math.round(v*100)/100}
function closeCounter_(token,pin,expected){return locked_(()=>{
  session_(token);check_(!viewing_(),G.viewOnly);verify_(pin);
  const p=props_(),db=SpreadsheetApp.openById(p.getProperty('db'));
  recover_(db);check_(!autoCloseIfDue_(db,new Date()),G.newShift);memo_();
  const c=currentShift_(db),{sheet,last,now,totals,preview}=c;
  if(JSON.stringify(expected)!==JSON.stringify(totals))return {changed:shiftInfo_(db,c)};
  const day=saleDay_(db),row=sheet.getRange(last,1,1,5).getValues()[0];
  const col=slipColumn_(sheet),old=String(sheet.getRange(last,col).getValue());
  const text=slipText_(row,now,preview,old);putSlip_(sheet,last,col,text);
  p.deleteProperty('session');p.deleteProperty('appSessions');
  sheet.getRange(last,4,1,20).setValues([[now,G.closed,...shiftLine_(last,totals)]]);SpreadsheetApp.flush();
  return {time:fmt_(now,'HH:mm'),count:totals[0],net:totals[7],day,lines:slipLines_(text)};
})}
// Cột phiếu chốt nằm sau cột cuối đang dùng, tạo tiêu đề ở lần dùng đầu.
function slipColumn_(s){
  const n=s.getLastColumn(),i=s.getRange(1,1,1,n).getValues()[0].indexOf(G.slip);if(i>=0)return i+1;
  const col=Math.max(23,n)+1,have=s.getMaxColumns();if(have<col)s.insertColumnsAfter(have,col-have);
  s.getRange(1,col).setValue(G.slip).setBackground(G.color).setFontColor('#ffffff').setFontWeight('bold').setNote(G.slipNote);
  s.setColumnWidth(col,340);return col;
}
// Phiếu dài hơn chục dòng: giữ hàng thấp như các hàng khác, bấm vào ô là đọc được cả phiếu.
function putSlip_(s,row,col,text){s.getRange(row,col).setValue(text);s.setRowHeightsForced(row,1,21)}
function slipLines_(text){return text.split('\n').filter(Boolean).map(v=>{const i=v.indexOf(': ');return i<0?[v,'']:[v.slice(0,i),v.slice(i+2)]})}
function slipText_(row,now,p,old){
  const t=G.t,m=G.money,[,,income,refund,expense,cash,bank,,unpaid]=p.totals,a=[
    [t.day,fmt_(row[2],'dd/MM/yyyy')],[t.open,fmt_(row[2],'HH:mm dd/MM/yyyy')],[t.close,fmt_(now,'HH:mm dd/MM/yyyy')],
    [t.count,String(p.dayCount)],[t.pos,m(p.posRevenue)],[t.outside,m(p.dayOutside)],[t.sales,m(cents_(p.posRevenue+p.dayOutside))],
    [t.income,m(cents_(income-p.outsideRevenue-p.extraRevenue))],[t.refund,m(refund)],[t.expense,m(expense)],[t.netCash,m(cash)],[t.netBank,m(bank)],[t.unpaid,m(unpaid)]];
  // Ca được mở lại rồi chốt lần nữa: giữ giờ của lần chốt trước.
  const was=slipLines_(old),last=was.find(v=>v[0]===t.close);
  if(last)a.push([t.before,[last[1],...was.filter(v=>v[0]===t.before).map(v=>v[1])].join(' | ')]);
  return a.map(v=>v.join(': ')).join('\n');
}
// Phiếu của một ngày. Không gửi ngày thì lấy ngày đã chốt gần nhất. Ca cũ hoặc ca tự đóng chưa có phiếu thì lập từ số liệu trong bảng.
function slip_(db,x){
  if(x.day)date_(x.day);
  const s=sheet_(db,SHIFT_TAB),n=s.getLastRow()-1,none={day:x.day||'',prev:'',next:'',slips:[]};if(n<1)return none;
  const width=s.getLastColumn(),rows=s.getRange(2,1,n,width).getValues(),at=s.getRange(1,1,1,width).getValues()[0].indexOf(G.slip);
  const shut=rows.filter(r=>r[4]!==G.open&&r[2] instanceof Date&&r[3] instanceof Date).map(r=>[fmt_(r[2]),r]),days=[...new Set(shut.map(v=>v[0]))].sort();
  const day=x.day||days[days.length-1]||'',t=G.t,m=G.money,num=v=>typeof v==='number'?m(v):'—';
  const list=shut.filter(v=>v[0]===day).map(v=>v[1]);
  return {day,prev:days.filter(d=>d<day).pop()||'',next:days.find(d=>d>day)||'',slips:list.map(r=>{
    const text=at<0?'':String(r[at]),auto=r[4]===G.auto;if(text)return {auto,made:false,lines:slipLines_(text)};
    return {auto,made:true,lines:[[t.day,fmt_(r[2],'dd/MM/yyyy')],[t.open,fmt_(r[2],'HH:mm dd/MM/yyyy')],[t.close,fmt_(r[3],'HH:mm dd/MM/yyyy')],[t.count,String(r[14])],[t.gross,num(r[15])],[t.income,num(r[16])],[t.refund,num(r[17])],[t.expense,num(r[18])],[t.netCash,num(r[19])],[t.netBank,num(r[20])],[t.unpaid,num(r[22])]]};
  })};
}
// Tìm và lọc hóa đơn trên máy chủ, vì danh sách chỉ tải từng trang 30 bill.
function plain_(v){return String(v).toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g,'').replace(/đ/g,'d')}
function findOrders_(token,x){
  const base=orderPage_;
  orderPage_=(db,x,shift)=>{
    const f=x.f||'',q=plain_(str_(x.q||'',60)).trim();if(!f&&!q)return base(db,x,shift);
    check_(['','UNPAID','REFUNDED','cash','bank'].includes(f));if(x.day)date_(x.day);
    memo_();const read=rows_,today=shiftDate_(shift),day=x.day||today,all=read(db,G.orders),days=new Map(),prior={count:0,amount:0};
    const dayOf=d=>{const k=+d;if(!days.has(k))days.set(k,fmt_(d));return days.get(k)};
    const near=all.filter(r=>{
      if(r[14]!=='COMMITTED'||r[13]==='CANCELLED')return false;
      const old=r[13]==='UNPAID'&&dayOf(r[2])<today;if(old){prior.count++;prior.amount+=r[9]}
      return x.prior?old:dayOf(r[2])===day;
    });
    const edited=new Map(revisions_(db).filter(r=>r[6]==='DONE').map(r=>[r[1],JSON.parse(r[5])])),names=new Map();
    if(/[a-z]/.test(q)){
      const ids=new Set(near.map(r=>r[0]));
      for(const r of read(db,G.items))if(ids.has(r[1]))names.set(r[1],(names.get(r[1])||'')+'\n'+plain_(r[4]));
      for(const [id,o] of edited)if(ids.has(id)&&o.items)names.set(id,o.items.map(v=>plain_(v.name)).join('\n'));
    }
    const has=r=>!q||plain_(r[1]).includes(q)||(names.get(r[0])||'').includes(q)||G.customer&&plain_((edited.get(r[0])||{}).customer??r[20]??'').includes(q);
    const keep=near.filter(r=>(!f||(f==='cash'||f==='bank'?r[13]==='PAID'&&r[10]===(f==='cash'?CASH:BANK):r[13]===f))&&has(r));
    rows_=(d,n)=>n===G.orders?keep:read(d,n);
    const total=r=>{const o=edited.get(r[0]);return o&&typeof o.total==='number'?o.total:r[9]};
    return {...base(db,{...x,q:''},shift),count:0,amount:0,prior:{count:prior.count,amount:cents_(prior.amount)},found:{n:keep.length,sum:cents_(keep.reduce((s,r)=>s+total(r),0))}};
  };
  return api(token,'orderPage',x);
}
function viewApi_(){}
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
    // Ca đã chốt thì phiếu đã lưu, nên không đổi số tiền hay phương thức nữa.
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
  return api(token,'report',{period:'day'});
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
