'use strict';
const VERSION='v1.0.5';
const $=id=>document.getElementById(id);
const esc=v=>String(v??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const nf=new Intl.NumberFormat('vi-VN');
const money=v=>nf.format(Number(v))+'\u00a0₫';
const vn=s=>s.split('-').reverse().join('/');
const uuid=()=>crypto.randomUUID();
const cash='Tiền mặt',bank='Chuyển khoản',methods=[cash,bank],types=['Tại quán','Mang đi'];
const labels=['Bán hàng','Hóa đơn','Menu','Thu chi','Báo cáo'];
const paths=[
'M3 9l2-6h14l2 6a3 3 0 0 1-6 0 3 3 0 0 1-6 0 3 3 0 0 1-6 0M5 12v9h14v-9M10 21v-6h4v6',
'M5 3h14v18l-3-2-4 2-4-2-3 2zM9 8h6M9 12h6',
'M4 4h6v6H4zM14 4h6v6h-6zM4 14h6v6H4zM14 14h6v6h-6z',
'M3 7h16v13H3zM3 7V5l14-2v4M20 12h-6v4h6z',
'M4 20V10h3v10zM11 20V4h3v16zM18 20v-7h3v7z',
'M4 6h5m4 0h7M4 18h10m4 0h2M4 12h1m4 0h11M9 4v4h4V4zM5 10v4h4v-4zM14 16v4h4v-4z',
'M10 3a7 7 0 1 0 .01 0M15 15l6 6',
'M3 6h17l-2 10H6L3 3H1M8 20h1m7 0h1',
'M5 3h14v18l-3-2-4 2-4-2-3 2zM9 10h6M12 7v6',
'M14 5H5v15h15v-9M11 12l7-7 2 2-7 7-3 1z'];
const icon=i=>'<svg viewBox="0 0 24 24" width="23" height="23" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="'+paths[i]+'"/></svg>';
const btn=(action,text,cls='',value='')=>`<button type="button" class="${cls}" data-act="${action}" data-val="${esc(value)}">${text}</button>`;
const field=(id,label,v='',attrs='')=>`<label>${label}<input id="${id}" value="${esc(v)}" ${attrs}></label>`;
const select=(id,label,values,v)=>`<label>${label}<select id="${id}">${values.map(a=>`<option ${v===a?'selected':''}>${esc(a)}</option>`).join('')}</select></label>`;
const amountField=(id,l,v='')=>field(id,l,v,'inputmode="numeric" pattern="[0-9]+" maxlength="12" autocomplete="off" required');
const tick=(id,label,on=false)=>`<label class="tick"><input type="checkbox" id="${id}" ${on?'checked':''}>${label}</label>`;
const val=id=>$(id).value.trim();
const number=id=>/^\d+$/.test(val(id))?Number(val(id)):NaN;
const pair=(a,b,cls='')=>`<div class="pair ${cls}"><span>${a}</span><b>${b}</b></div>`;
const empty=t=>'<p class="empty">'+t+'</p>';
const search=label=>`<div class="search">${icon(6)}<input id="search" type="search" placeholder="${label}" aria-label="${label}" autocomplete="off"></div>`;
const sheetLink=()=>`<a class="button" href="${esc(state.url)}" target="_blank" rel="noopener">Mở Google Sheets ↗</a>`;
const skeleton=n=>'<div class="sk"><i></i><i></i><i></i><i></i></div>'.repeat(n);
const norm=s=>s.toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g,'').replace(/đ/g,'d');

/* ---------- Lưu trên máy ---------- */
// Khác tiền tố 'auro105.' của bản alpha: đơn thử và phiên cũ trên máy không bao giờ được gửi vào sổ thật.
const PRE='auro.';
function load(k){try{return JSON.parse(localStorage.getItem(PRE+k))}catch{return null}}
function store(k,v){try{if(v==null)localStorage.removeItem(PRE+k);else localStorage.setItem(PRE+k,JSON.stringify(v));return true}catch{return false}}
const blank=()=>({id:uuid(),items:[],type:types[0],discount:0,table:'',note:''});
let auth=load('auth'),state=null,cart=blank(),attempt=null,draftKey='draft';
let tab=0,selling=false,category='',pin='',busy=false,orders=[],period='day',report=null,receipt=null;
let nav=0,cache={},timer,expire,offline=false,loading=0;
function persist(){if(!store(draftKey,{cart,attempt}))notice('Máy không lưu được giỏ. Giữ app mở cho đến khi xong đơn.')}

/* ---------- Máy chủ ---------- */
async function rpc(fn,...args){
  if(!API_URL)throw Error('App chưa được nối với máy chủ.');
  const stop=new AbortController(),wait=setTimeout(()=>stop.abort(),50000);
  let answer;
  try{
    // text/plain để trình duyệt không gửi yêu cầu OPTIONS mà Apps Script không trả lời.
    const res=await fetch(API_URL,{method:'POST',headers:{'Content-Type':'text/plain;charset=utf-8'},body:JSON.stringify({fn,args}),credentials:'omit',cache:'no-store',signal:stop.signal});
    answer=JSON.parse(await res.text());
  }catch(e){
    offline=!navigator.onLine;
    const err=Error(offline?'Máy đang mất mạng.':stop.signal.aborted?'Máy chủ chưa phản hồi. Hãy thử lại.':'Không kết nối được máy chủ. Hãy thử lại.');err.network=true;throw err;
  }finally{clearTimeout(wait)}
  offline=false;
  if(!answer.ok)throw Error(answer.error);
  return answer.result;
}
const api=(action,data={})=>auth?rpc('api',auth.token,action,data):Promise.reject(Error('SESSION: Vui lòng mở khóa lại.'));
const plain=e=>(e.message||String(e)).replace(/^.*?Error: /,'');
const expired=e=>plain(e).includes('SESSION:');
function fail(e){
  const msg=plain(e);
  if(expired(e)){lockLocal(msg.replace(/^.*SESSION: */,''));return}
  if($('lock').hidden||$('modal').open)notice(msg);else{$('pinError').textContent=msg;pin='';dots()}
}
function run(fn,b){
  if(busy)return;
  let r;try{r=fn()}catch(e){fail(e);return}
  if(!r||!r.then)return;
  setBusy(true,b);$('toast').hidden=true;
  return r.catch(fail).finally(()=>setBusy(false,b));
}
function setBusy(on,b){
  busy=on;$('shell').inert=on;$('content').inert=on;
  if(b&&b.dataset.act!=='key')b.classList.toggle('working',on);
}
function track(on){loading+=on?1:-1;$('progress').hidden=!loading}

/* ---------- Thông báo và hộp thoại ---------- */
// Dấu đầu dòng: tích khi xong việc, vòng xoay khi đang chờ (câu kết thúc bằng …), chấm than cho phần còn lại.
const marks={ok:'<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M5 12.5l4.6 4.6L19 7.4"/></svg>',info:'<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 5.5v8M12 18.4v.1"/></svg>'};
function notice(msg,action,ok){
  const box=$('toast'),top=$('confirm').open?$('confirm'):$('modal').open?$('modal'):document.body;
  top.append(box);box.hidden=true;
  const wait=/…$/.test(msg),text=document.createElement('span');text.textContent=msg;box.innerHTML='<span class="mk '+(wait?'go':'')+'">'+(wait?'':marks[ok?'ok':'info'])+'</span>';box.append(text);
  if(action){const b=document.createElement('button');b.type='button';b.textContent=action.text;b.onclick=action.run;box.append(b)}
  void box.offsetWidth;box.hidden=false;clearTimeout(timer);if(!action)timer=setTimeout(()=>box.hidden=true,5000);
  dropIn(box,text,top);
}
// Ở trang chính, thông báo rơi ra từ viền đầu trang rồi mở rộng. Trong hộp thoại thì hiện ở mép trên như trước.
function dropIn(box,text,top){
  const edge=top===document.body&&!$('shell').hidden?document.querySelector('header').getBoundingClientRect().bottom:0;
  box.classList.toggle('drop',edge>0);if(!(edge>0))return;
  box.style.setProperty('--drop',Math.round(edge+14)+'px');if(calm.matches)return;
  const dot='inset(0 calc(50% - 23px) round 24px)';
  box.animate([{transform:'translate(-50%,-58px)',clipPath:dot},{transform:'translate(-50%,6px)',clipPath:dot,offset:.45},{transform:'translate(-50%,0)',clipPath:'inset(0 0% round 24px)'}],{duration:520,easing:'cubic-bezier(.3,1.2,.4,1)'});
  text.animate([{opacity:0},{opacity:0,offset:.55},{opacity:1}],{duration:560});
}
function dialog(title,body,save,submit){
  receipt=null;
  if($('modal').contains($('toast')))document.body.append($('toast'));
  $('content').innerHTML=`<div class="row"><h2 class="grow">${title}</h2>${btn('close','×','close plain')}</div>`+
    (submit?`<form>${body}<button class="primary full">${save}</button></form>`:body);
  if(submit)$('content').querySelector('form').onsubmit=e=>{e.preventDefault();run(submit,$('content').querySelector('form>.primary'))};
  $('content').querySelector('.close').setAttribute('aria-label','Đóng');
  if(!$('modal').open)$('modal').showModal();
  $('modal').scrollTop=0;
}
function closeBox(){
  delete spots.modal;delete spots.theme;
  receipt=null;if($('modal').contains($('toast')))document.body.append($('toast'));
  if($('modal').open)$('modal').close();$('content').innerHTML='';
}
function ask(text,yes='Đồng ý',danger=false){
  const spinning=document.querySelector('.working');spinning?.classList.remove('working');
  return new Promise(done=>{
    const d=$('confirm');
    $('confirmBody').innerHTML='<p>'+esc(text).replace(/\n/g,'<br>')+'</p><div class="row"><button type="button" class="grow">Không</button><button type="button" class="primary grow">'+esc(yes)+'</button></div>';
    const [no,ok]=d.querySelectorAll('button');
    const end=v=>{d.oncancel=null;if(d.open)d.close();if(v)spinning?.classList.add('working');done(v)};
    no.onclick=()=>end(false);ok.onclick=()=>end(true);d.oncancel=e=>{e.preventDefault();end(false)};
    d.showModal();(danger?no:ok).focus();
  });
}

/* ---------- Mở lại app là thấy ngay ---------- */
// Lúc app xuống nền thì cất danh sách đang có, chỉ trong phiên này. Khóa quầy là xóa. Số liệu luôn được tải lại ngay sau khi hiện.
function saveViews(){
  if(!state||!auth)return;
  const v={day:state.today};for(const k of ['orders','ledger','report.day'])if(cache[k])v[k]=cache[k];
  const text=JSON.stringify(v);store('views',text.length<400000?v:null);
}
function loadViews(){
  const v=load('views');if(!v||v.day!==state.today)return {};
  delete v.day;if(v.orders)Object.defineProperty(v.orders,'loaded',{value:0,configurable:true});return v;
}
addEventListener('pagehide',saveViews);document.addEventListener('visibilitychange',()=>{if(document.hidden)saveViews()});

/* ---------- Khóa và ca ---------- */
function dots(){$('dots').innerHTML=Array.from({length:6},(_,i)=>'<i class="'+(i<pin.length?'on':'')+'"></i>').join('')}
function lockHint(){const n=queue().length;$('lockHint').textContent=n?'Còn '+n+' đơn chờ gửi. Vào ca để gửi tiếp.':'Nhập 6 số PIN để vào ca'}
function lockLocal(message=''){
  clearTimeout(expire);clearTimeout(retryTimer);nav++;closeBox();if($('confirm').open)$('confirm').close();
  auth=null;store('auth',null);state=null;report=null;cache={};orders=[];todayOrders=null;peek='';reportDay='';store('views',null);selling=false;pin='';
  $('page').innerHTML=$('printer').innerHTML='';$('pinError').textContent=message;
  dots();lockHint();$('lock').classList.remove('leaving');$('lock').hidden=false;$('shell').hidden=true;$('toast').hidden=true;
}
function press(k){
  $('pinError').textContent='';$('dots').classList.remove('wrong');
  pin=k==='del'?pin.slice(0,-1):(pin+k).slice(0,6);dots();
  if(pin.length===6)return enterShift();
}
async function enterShift(){
  const code=pin;$('dots').classList.add('wait');
  try{
    const opened=await rpc('openCounter',code);
    auth=opened.session;auth.offset=auth.now-Date.now();store('auth',auth);
    await start(opened.data,false);
  }catch(e){$('dots').classList.add('wrong');navigator.vibrate?.(80);throw e}
  finally{pin='';$('dots').classList.remove('wait');dots()}
}
function start(data,cached){
  state=data;state.prior=null;state.priorTime=0;
  if(cached)cache=loadViews();else{store('state',data);store('views',null)}
  draftKey='draft.'+state.url;
  const saved=load(draftKey);cart=saved?.cart||blank();attempt=saved?.attempt||null;
  $('shop').textContent=state.settings.name;$('shell').hidden=false;
  if(cached)$('lock').hidden=true;
  else{$('lock').classList.add('leaving');setTimeout(()=>{if(state)$('lock').hidden=true},500)}
  clearTimeout(expire);expire=setTimeout(checkExpiry,Math.max(0,auth.expires-Date.now()-auth.offset));
  syncPill();go(0);
  if(cached)refreshState();else warm();
  flush();
}
// Mở app là thấy ngay dữ liệu đã lưu, rồi kiểm tra lại với máy chủ ở nền.
async function refreshState(){
  const active=state;track(true);
  try{
    const fresh=await api('init');if(state!==active)return;
    Object.assign(state,fresh);store('state',fresh);$('shop').textContent=state.settings.name;
    if(selling||tab===2){filters();products();if(selling)drawCart()}
    warm();
  }catch(e){if(state===active&&expired(e))fail(e);else if(state===active)notice('Đang dùng menu đã lưu trên máy. '+plain(e))}
  finally{track(false);syncPill()}
}
async function warm(){
  const active=state;
  try{const v=await api('orderPage',{prior:false,q:'',day:'',page:0});if(state===active){cache.orders=stamp(v);notePrior(v.prior);state.today=v.today;today()}}
  catch(e){if(state===active&&expired(e))fail(e)}
}
function checkExpiry(){if(auth&&Date.now()+auth.offset>=auth.expires){if(busy)expire=setTimeout(checkExpiry,250);else lockLocal('Đã sang ngày mới. Vui lòng nhập lại PIN.')}}
async function closing(){
  if(queue().length){await flush();if(queue().length)throw Error('Còn '+queue().length+' đơn chưa lưu lên máy chủ. Xử lý xong rồi mới chốt ca.')}
  if(attempt)throw Error('Có giao dịch chưa rõ kết quả trong giỏ. Kiểm tra trước khi chốt ca.');
  showShift(await api('shiftPreview'),false);
}
function showShift(p,changed){
  const [,,income,refund,expense,cashNet,bankNet,net]=p.totals;
  const summary=(changed?'<p class="bad">Số liệu đã thay đổi. Vui lòng kiểm tra lại.</p>':'')+'<small>'+esc(p.period)+'</small><article>'+
    pair('Số đơn đã thanh toán trong ngày bán hàng',String(p.dayCount))+pair('Doanh thu POS sau điều chỉnh và hoàn tiền',money(p.posRevenue))+pair('Doanh thu ngoài POS',money(p.dayOutside))+pair('Tổng doanh thu ngày bán hàng',money(p.posRevenue+p.dayOutside),'total')+
    '</article><article><h3>Dòng tiền trong ca</h3>'+pair('Thu khác',money(income-p.outsideRevenue-p.extraRevenue))+pair('Hoàn tiền',money(refund))+pair('Chi khác',money(expense))+
    pair('Tiền mặt ròng',money(cashNet))+pair('Chuyển khoản ròng',money(bankNet))+pair('Tổng ròng',money(net),'total')+pair('Chưa thanh toán (tất cả đơn)',money(p.totals[8]))+'</article>';
  dialog('Tổng kết ca',summary,'Tiếp tục nhập PIN',()=>confirmShift(p,summary));
}
function confirmShift(p,summary){
  dialog('Chốt ca',summary+field('shiftPin','Nhập lại PIN để chốt ca và khóa quầy','','type="password" inputmode="numeric" pattern="[0-9]{6}" maxlength="6" autocomplete="off" required'),'Chốt ca và khóa',async()=>{
    const code=val('shiftPin');$('shiftPin').value='';
    const r=await rpc('closeShift',auth.token,code,p.totals);
    if(r.changed)return showShift(r.changed,true);
    lockLocal('Đã chốt ca lúc '+r.time+' · '+r.count+' hóa đơn · Ròng '+money(r.net));
  });$('shiftPin').focus();
}

/* ---------- Hàng đợi đơn: đơn mới nằm trên máy cho tới khi máy chủ xác nhận ---------- */
let flushing=null,retryTimer,tries=0;
const queue=()=>load('queue')||[];
function forgetReports(){for(const k in cache)if(k.startsWith('report'))delete cache[k]}
function patchJob(key,change){return store('queue',queue().flatMap(j=>j.data.key!==key?[j]:change?[{...j,...change}]:[]))}
function flush(){
  if(!flushing)flushing=drain().finally(()=>{flushing=null;syncPill()});
  return flushing;
}
async function drain(){
  clearTimeout(retryTimer);
  while(auth&&state){
    const job=queue().find(j=>!j.error);if(!job)return;
    syncPill();
    let o;
    try{o=await api(job.action,job.data)}
    catch(e){
      if(expired(e)){fail(e);return}
      tries++;retryTimer=setTimeout(flush,[3000,8000,20000,60000][Math.min(tries-1,3)]);return;
    }
    tries=0;
    if(o.rejected){
      patchJob(job.data.key,{error:o.rejected});notice('Một đơn chưa lưu được: '+o.rejected);
      if(state)try{state.menu=await api('menu');if(selling){filters();products()}}catch{}
    }else{patchJob(job.data.key,null);synced(job,o)}
  }
}
function synced(job,o){
  delete cache.orders;forgetReports();
  if(!state)return;
  if(job.action==='save')notice('Đã lưu đơn #'+o.no,null,true);
  if(receipt===o.id&&$('modal').open)showReceipt(o,true);
  if(tab===1&&!selling&&!$('modal').open&&!busy)loadOrders();else warm();
}
function syncPill(){
  const el=$('sync'),q=queue(),bad=q.filter(j=>j.error).length,wait=q.length-bad;
  el.className='sync '+(bad||tries>2&&wait?'error':wait||offline?'wait':'');
  el.textContent=bad?bad+' đơn cần kiểm tra':wait?(tries?'Chưa gửi được '+wait+' đơn, đang thử lại':'Đang lưu '+wait+' đơn…'):offline?'Đang mất mạng':'Quầy đang mở · v1.0.5';
}
function showQueue(){
  const q=queue();
  dialog('Đơn chờ lưu',q.length?'<p>Các đơn này đang nằm trên máy. Đừng xóa app trước khi gửi xong.</p>'+q.map(j=>'<article>'+pair(j.action==='pay'?'Đã thu tiền · '+esc(j.data.method):'Đơn lưu, chưa thu tiền',money(j.data.total))+
    '<small>'+j.data.items.map(v=>v.qty+' × '+esc(v.name)).join(', ')+'</small>'+(j.error?'<p class="bad">'+esc(j.error)+'</p><div class="row">'+btn('dropJob','Bỏ đơn','plain bad',j.data.key)+btn('fixJob','Sửa lại trong giỏ','primary grow',j.data.key)+'</div>':'')+'</article>').join('')+(q.some(j=>!j.error)?btn('sendNow','Gửi ngay','primary full'):''):
    empty('Mọi đơn đã được lưu lên Google Sheets.'));
}

/* ---------- Điều hướng ---------- */
function show(html){$('page').innerHTML=html;$('page').classList.remove('in');void $('page').offsetWidth;$('page').classList.add('in')}
/* ---------- Trượt liền mạch ---------- */
// Ô đang chọn nằm trên một nền riêng, trượt từ chỗ cũ sang chỗ mới sau mỗi lần vẽ lại.
const calm=matchMedia('(prefers-reduced-motion:reduce)');
let spots={};
function pills(){
  for(const s of document.querySelectorAll('.segment,#filters')){
    const on=s.querySelector('.active');if(!on||s.querySelector('.pill'))continue;
    const key=s.id||(s.closest('#cart')?'cart':s.closest('#themeRow')?'theme':'modal'),n=on.dataset.val,same=spots[key]?.n===n,old=spots[key],x=same?old.x:on.offsetLeft,w=same?old.w:on.offsetWidth,y=same?old.y:on.offsetTop,h=same?old.h:on.offsetHeight;if(!w)continue;
    const p=document.createElement('i');p.className='pill';p.style.cssText=`left:${x}px;top:${y}px;width:${w}px;height:${h}px`;s.prepend(p);s.classList.add('slid');spots[key]={n,x,w,y,h};
    if(old&&old.x!==x&&!calm.matches)p.animate([{transform:`translateX(${old.x+old.w/2-x-w/2}px) scaleX(${old.w/w})`},{transform:'none'}],{duration:320,easing:'cubic-bezier(.22,1.2,.36,1)'});
  }
}
addEventListener('resize',()=>{spots={};document.querySelectorAll('.pill').forEach(p=>p.remove());pills()});
function go(i,editing=false,prior=false){
  $('page').dataset.dir=i<tab||(i===tab&&selling&&!editing)?'back':'on';delete spots.filters;delete spots.periods;reportDay='';
  const hop=i!==tab&&!calm.matches;
  nav++;peek='';dropPull();closeBox();tab=i;selling=i===0&&editing;category='';window.scrollTo(0,0);
  if(!$('tabs').children.length)$('tabs').innerHTML=labels.map((l,j)=>btn('tab',icon(j)+l,'',j)).join('');
  $('tabs').style.setProperty('--i',i);
  [...$('tabs').children].forEach((b,j)=>{b.classList.toggle('active',i===j);if(i===j)b.setAttribute('aria-current','page');else b.removeAttribute('aria-current')});
  if(hop)$('tabs').children[i].querySelector('svg').animate([{transform:'none'},{transform:'translateY(-5px) scale(1.12)'},{transform:'translateY(1px) scale(.96)'},{transform:'none'}],{duration:380,easing:'ease-out'});
  if((i||editing)&&!history.state?.auro)history.pushState({auro:1},'');
  if(selling){
    show(`<div class="sale"><section><div class="row"><h1 class="grow">${cart.table?'Bàn '+esc(cart.table):cart.no?'Sửa đơn #'+esc(cart.no):'Chọn món'}</h1><span class="muted" id="count"></span></div>${search('Tìm tên món…')}<div id="filters"></div><div id="products"></div></section><aside id="cart" aria-label="Giỏ hàng"></aside><div id="scrim" data-act="back"></div><div id="dock"></div></div>`);
    // Animation tạo transform trên .sale sẽ làm lệch thanh giỏ cố định, nên bỏ ở màn này.
    $('page').classList.remove('in');
    $('search').oninput=()=>products();filters();products(true);drawCart();
  }else if(i===0)home();
  else if(i===1)invoices(prior);
  else if(i===2){
    show(`<div class="row"><h1 class="grow">Menu</h1>${btn('manageCats','Danh mục')}${btn('edit','＋ Thêm món','primary')}</div>${search('Tìm tên món…')}<div id="filters"></div><div id="products"></div>`);
    $('search').oninput=()=>products();filters();products(true);
  }else if(i===3)ledger();
  else drawReport();
}
function home(){
  const n=cart.items.reduce((s,v)=>s+v.qty,0);
  show('<h1>Bán hàng</h1><div class="launch">'+btn('newOrder','<span class="art" aria-hidden="true"><i></i><i></i><i></i></span>'+icon(8)+'Tạo đơn mới','primary')+btn('chooseOrder',icon(9)+'Sửa đơn')+'</div><div class="lines">'+
    (n||attempt||cart.version?btn('resume','<span><b>Tiếp tục đơn đang mở</b><small>'+n+' món · '+money(sub()-Math.max(0,cart.discount))+'</small></span>'+'<span aria-hidden="true">›</span>'):'')+'<div id="priorBox"></div></div><div id="today"></div>');
  priorBanner();today();
}
function notePrior(p){if(state&&p){state.prior=p;state.priorTime=Date.now();priorBanner()}}
function priorBanner(){
  const el=$('priorBox');if(!el||!state)return;
  const p=state.prior;
  el.innerHTML=p&&p.count?btn('priorOrders','<span><b>Có hóa đơn chưa thanh toán</b><small>'+p.count+' đơn ngày trước · '+money(p.amount)+'</small></span><span aria-hidden="true">›</span>','full'):'';
  if(!state.priorTime||Date.now()-state.priorTime<45000||state.checking)return;
  const active=state;active.checking=true;
  api('priorDue').then(v=>{if(state===active)notePrior(v)}).catch(e=>{if(state===active&&expired(e))fail(e)}).finally(()=>{active.checking=false});
}
// Hiện bản đã có ngay lập tức, tải bản mới ở nền, chỉ vẽ lại khi số liệu khác.
let reportAt=0;
async function view(key,fetcher,render,target){
  const id=nav,old=key&&cache[key];
  if(old)render(old);else $(target).innerHTML=skeleton(4);
  track(true);
  try{
    const v=await fetcher();if(!state)return;
    if(key)cache[key]=v;if(key==='report.day')reportAt=Date.now();
    if(id===nav&&(!old||JSON.stringify(old)!==JSON.stringify(v)))render(v);
    return true;
  }catch(e){
    if(id!==nav||!state)return;
    if(expired(e))return fail(e);
    if(old)notice('Đang xem số liệu cũ. '+plain(e));else $(target).innerHTML='<p class="empty oops">'+esc(plain(e))+'</p>'+btn('reload','Thử lại','full');
  }finally{track(false)}
}

/* ---------- Bán hàng ---------- */
function filters(){
  const cats=[...new Set(state.menu.filter(p=>tab||p.available).map(p=>p.category))];
  if(category&&!cats.includes(category))category='';
  $('filters').innerHTML=['',...cats].map(c=>btn('category',esc(c||'Tất cả'),c===category?'active':'',c)).join('');
  if(!tab){const m=hues();for(const b of $('filters').children){const c=m.get(b.dataset.val);if(c)b.style.setProperty('--c',c)}}
  pills();
}
let tiles=new Map();
// Mỗi nhóm món một màu, theo thứ tự nhóm xuất hiện trong menu.
const HUES=['#e3bf98','#bcd79a','#ffc978','#f2b8a0','#dfb3dc','#f0d870','#a9cfe0'];
function hues(){const m=new Map();for(const p of state.menu)if(!m.has(p.category))m.set(p.category,HUES[m.size%HUES.length]);return m}
function products(enter){
  if(!$('products'))return;
  const inCart=new Set(cart.items.map(v=>v.id));
  const a=state.menu.filter(p=>(tab||p.available||inCart.has(p.id))&&(!category||p.category===category)&&norm(p.name).includes(norm(val('search'))));
  const box=$('products');
  if(tab){
    box.className='list two';box.innerHTML=a.map(p=>`<article class="row"><span class="emoji">${esc(p.icon||'☕')}</span><span class="grow"><b>${esc(p.name)}</b><small>${esc(p.category)}</small></span><div class="right"><b>${money(p.price)}</b><small class="${p.available?'good':'bad'}">${p.available?'Đang bán':'Đã ẩn'}</small></div>${btn('edit','Sửa','',p.id)}</article>`).join('')||empty('Chưa có món phù hợp.');
    return;
  }
  $('count').textContent=a.length+' món';
  const groups=new Map();
  for(const p of a){const m=p.category==='Wine'&&p.name.match(/^(.+) · (Glass|Bottle)$/),k=m?'wine:'+m[1]:p.id;if(!groups.has(k))groups.set(k,[]);groups.get(k).push(p)}
  tiles=new Map();const num=counts(),hue=hues();
  box.className='grid';
  box.innerHTML=[...groups].map(([k,g],i)=>{const html=tileHTML(g,num);tiles.set(k,{g,sig:sigOf(g,num),el:null});return `<div class="tile ${g.some(p=>inCart.has(p.id))?'chosen':''}" data-tile="${esc(k)}" style="--n:${i};--c:${hue.get(g[0].category)}">${html}</div>`}).join('')||empty('Chưa có món phù hợp.');
  for(const el of box.children){const t=tiles.get(el.dataset.tile);if(t)t.el=el}
  if(enter){void box.offsetWidth;box.classList.add('in')}
}
// Đếm số lượng một lần cho cả menu thay vì dò lại giỏ ở từng ô.
function counts(){const m=new Map();for(const v of cart.items)m.set(v.id,(m.get(v.id)||0)+v.qty);return m}
function tileHTML(g,num=counts()){
  const qty=id=>num.get(id)||0,p=g[0];
  if(p.category==='Wine'&&/ · (Glass|Bottle)$/.test(p.name))return '<div class="wine"><span class="emoji">'+esc(p.icon||'🍷')+'</span><b>'+esc(p.name.replace(/ · (Glass|Bottle)$/,''))+'</b>'+g.map(v=>btn('add','<span>'+esc(v.name.split(' · ').pop())+' '+(qty(v.id)?'<em>'+qty(v.id)+'</em>':'')+'</span>'+money(v.price),'',v.id)).join('')+'</div>';
  const n=qty(p.id);
  return btn('add',`<span class="emoji">${esc(p.icon||'☕')}</span><b>${esc(p.name)}</b><strong>${money(p.price)}</strong>${n?'<em>'+n+'</em>':''}`,'product',p.id)+
    (n?`<div class="tools2"><button type="button" data-act="cupOf" data-val="${esc(p.id)}" aria-label="Chỉnh 1 ly ${esc(p.name)}">${icon(9)}</button><button type="button" data-act="minusOf" data-val="${esc(p.id)}" aria-label="Bớt ${esc(p.name)}">−</button></div>`:'');
}
// Nút nhanh trên ô món tác động vào dòng tiêu chuẩn, nếu không có thì dòng thêm sau cùng.
function lineOf(id){const i=cart.items.findIndex(v=>v.id===id&&(!v.pref||v.pref==='Đá'));return i>=0?i:cart.items.findLastIndex(v=>v.id===id)}
const stepper=(v,i)=>`<div class="step"><button type="button" data-act="lineMinus" data-val="${i}" aria-label="Bớt ${esc(v.name)}">−</button><b>${v.qty}</b><button type="button" data-act="linePlus" data-val="${i}" aria-label="Thêm ${esc(v.name)}">＋</button></div>`;
// Chỉ thay đúng ô món vừa đổi, không vẽ lại cả menu.
const sigOf=(g,num)=>g.map(p=>num.get(p.id)||0).join();
function refreshTiles(){
  const num=counts();
  for(const t of tiles.values()){
    const sig=sigOf(t.g,num),el=t.el;if(sig===t.sig||!el)continue;
    t.sig=sig;el.innerHTML=tileHTML(t.g,num);el.classList.toggle('chosen',t.g.some(p=>num.has(p.id)));
    el.classList.remove('bump');requestAnimationFrame(()=>el.classList.add('bump'));
  }
}
const sub=()=>cart.items.reduce((s,p)=>s+p.qty*p.price,0);
function stale(v){if(cart.status==='PAID'&&cart.originalIds?.includes(v.id))return false;return !state.menu.some(p=>p.id===v.id&&p.available&&p.price===v.price&&p.name===v.name)}
let drawn=new Set();
function drawCart(){
  const el=$('cart');if(!el||!selling)return;
  const n=cart.items.reduce((s,v)=>s+v.qty,0),locked=!!attempt,keys=new Set(cart.items.map(v=>v.id+'|'+v.pref)),scroll=el.querySelector('.list')?.scrollTop||0;
  el.innerHTML=`<div class="row"><h2 class="grow">${esc(cart.no?'#'+cart.no:'Giỏ hàng')} · ${n} món</h2>${locked||!n?'':btn('clear','Xóa','plain bad')}${btn('back','×','plain close mobile')}</div>
  <div class="list">${cart.items.map((v,i)=>`<div class="item ${drawn.has(v.id+'|'+v.pref)?'':'new'}">${locked?`<span class="info"><b>${esc(v.name)}</b></span>× ${v.qty}`:btn('cup',`<b>${esc(v.name)}</b><small>${esc(v.pref||'Đá')}${stale(v)?' · <span class="bad">Đã đổi giá</span>':''}</small>`,'info',i)+stepper(v,i)}<strong>${money(v.price*v.qty)}</strong></div>`).join('')||empty('Chạm vào món để thêm vào giỏ.')}</div>
  ${locked?'<p>Chưa rõ kết quả. Giữ nguyên đơn để kiểm tra lại.</p>'+btn('retry','Thử lại giao dịch','primary full'):
  `<div class="segment">${types.map(t=>btn('type',t,cart.type===t?'active':'',t)).join('')}</div>
  <div class="row"><div class="grow muted">Tạm tính<b class="block" style="color:var(--ink)">${money(sub())}</b></div><div class="grow">${field('discount','Giảm giá (₫)',cart.discount>0?cart.discount:'','inputmode="numeric" maxlength="12" placeholder="0" autocomplete="off"')}</div></div><div id="totals"></div>`}`;
  const list=el.querySelector('.list');if(scroll)list.scrollTop=scroll;if(cart.items.some(v=>!drawn.has(v.id+'|'+v.pref)))list.querySelector('.new:last-child')?.scrollIntoView({block:'nearest'});
  drawn=keys;
  if(!locked)$('discount').oninput=()=>{cart.discount=val('discount')===''?0:number('discount');if(isNaN(cart.discount))cart.discount=-1;persist();totals()};
  totals();pills();
}
function totals(){
  const total=sub()-cart.discount,err=total<0||cart.discount<0,n=cart.items.reduce((s,v)=>s+v.qty,0),paid=cart.status==='PAID',off=err||(!n&&!paid);
  if(!attempt){
    $('totals').innerHTML=pair('Tổng cộng',err?'Sai giảm giá':money(total),'total')+
      (cart.items.some(stale)?btn('refresh','Cập nhật món và giá','full'):paid?btn('propose','Lưu thay đổi','primary full'):
      '<div class="row">'+btn('save',cart.no?'Cập nhật':'Lưu đơn','grow')+btn('checkout','Thanh toán','primary grow')+'</div>');
    $('totals').querySelectorAll('button').forEach(b=>{if(b.dataset.act!=='refresh')b.disabled=off});
  }
  const dock=$('dock');
  dock.classList.toggle('off',!n&&!paid&&!attempt);
  dock.innerHTML='<div class="row">'+(attempt?btn('retry','Thử lại giao dịch','primary full'):btn('cart',icon(7)+'<b class="bump">'+n+'</b>')+
    btn(paid?'propose':'checkout','<span>'+(paid?'Lưu sửa':'Thanh toán')+'</span><b class="grow right">'+(err?'Kiểm tra giảm giá':money(total))+'</b>','primary grow'))+'</div>';
  if(!attempt)dock.querySelector('.primary').disabled=off;
}
function changed(){persist();refreshTiles();drawCart()}
function lineQty(i,delta){
  if(attempt)return;const v=cart.items[i];if(!v)return;
  if(!v.pref)v.pref='Đá';v.qty=Math.min(999,v.qty+delta);cart.items=cart.items.filter(k=>k.qty>0);changed();
}
function add(id){
  if(attempt)return notice('Hãy kiểm tra giao dịch đang chờ.');
  let v=cart.items.find(p=>p.id===id&&(!p.pref||p.pref==='Đá'));
  if(!v){const p=state.menu.find(p=>p.id===id&&p.available);if(!p)return;v={id,name:p.name,price:p.price,qty:0};cart.items.push(v)}
  if(!v.pref)v.pref='Đá';v.qty=Math.min(999,v.qty+1);navigator.vibrate?.(8);changed();
}
const prefGroups=[['Tiêu chuẩn','Ít đường','Nhiều đường'],['Đá','Nóng','Nhiều đá','Ít đá']];
function editCup(i){
  if(attempt)return;
  const v=cart.items[i],parts=(v.pref||'Đá').split(' · ');
  dialog('Chỉnh 1 ly · '+esc(v.name),prefGroups.map((g,j)=>'<b>'+['Đường','Cách pha'][j]+'</b><div class="chips">'+g.map((k,m)=>`<label><input type="radio" name="pref${j}" value="${k}" ${(g.find(x=>parts.includes(x))||g[0])===k?'checked':''}><span>${k}</span></label>`).join('')+'</div>').join(''),'Áp dụng cho ly này',()=>{
    const pref=[0,1].map(j=>$('content').querySelector('[name=pref'+j+']:checked').value).filter(k=>k!=='Tiêu chuẩn').join(' · ');
    if(pref!==(v.pref||'')){
      const dest=cart.items.find(k=>k.id===v.id&&(k.pref||'')===pref);
      if(dest&&dest.qty>=999)throw Error('Đã đạt giới hạn số lượng.');
      v.qty--;if(dest)dest.qty++;else cart.items.push({...v,qty:1,pref});
      cart.items=cart.items.filter(k=>k.qty>0);
    }
    closeBox();changed();
  });
}
function checkout(method=cash){
  if(!cart.items.length||cart.discount<0||cart.discount>sub()||cart.items.some(stale))throw Error('Kiểm tra món và giảm giá.');
  const due=sub()-cart.discount;
  dialog('Thanh toán',pair('Cần thu',money(due),'total')+'<div class="segment">'+methods.map(m=>btn('method',m,m===method?'active':'',m)).join('')+'</div>'+
    (method===cash?amountField('received','Tiền khách đưa (₫)')+'<div class="quick">'+btn('denom','Vừa đủ','',due)+[50000,100000,200000,500000].map(n=>btn('denom',n/1000+'k','',n)).join('')+'</div><div id="change"></div>'+select('changeMethod','Trả tiền thừa qua',methods,cash):tick('verified','Đã nhận đủ tiền chuyển khoản'))+
    '<button type="button" id="pay" data-act="pay" class="primary full" disabled>Xác nhận thanh toán</button>');
  if(method===cash){$('received').oninput=calc;calc()}
  else $('verified').onchange=()=>{$('pay').disabled=!$('verified').checked};
  pills();
}
function calc(){
  const diff=number('received')-(sub()-cart.discount);
  $('pay').disabled=!(diff>=0);
  $('change').innerHTML=pair(diff<0?'Còn thiếu':'Tiền trả lại',isNaN(diff)?'—':money(Math.abs(diff)),diff<0?'bad':'good');
}
const clock=new Intl.DateTimeFormat('sv-SE',{timeZone:'Asia/Ho_Chi_Minh',dateStyle:'short',timeStyle:'medium'});
function localReceipt(d){
  const [day,time]=clock.format(new Date(Date.now()+(auth.offset||0))).split(' ');
  return {...d,no:'',day:state.today,actualDay:day,time,subtotal:d.items.reduce((s,v)=>s+v.qty*v.price,0),status:'PAID',change:d.method===cash?d.cash-d.total:''};
}
function submitOrder(action){
  if(!attempt){
    const data={...cart,key:uuid(),total:sub()-cart.discount};
    if(action==='pay'){
      data.method=$('received')?cash:bank;
      if(data.method===cash){data.cash=number('received');data.changeMethod=val('changeMethod')}else data.confirmed=$('verified').checked;
    }
    // Đơn mới: ghi vào hàng đợi trên máy rồi trả màn hình ngay. Mã giao dịch chống ghi trùng khi gửi lại.
    if(!cart.version&&store('queue',[...queue(),{action,data,at:Date.now()}])){
      cart=blank();persist();closeBox();
      if(action==='pay')showReceipt(localReceipt(data));else notice('Đã nhận đơn, đang lưu…');
      products();drawCart();$('cart')?.classList.remove('open');flush();return;
    }
    attempt={action,data};persist();
  }
  return sendAttempt();
}
async function sendAttempt(){
  const req=attempt;let o;
  try{o=await api(req.action,req.data)}
  catch(e){closeBox();if(state)drawCart();throw e}
  if(o.rejected){
    attempt=null;persist();closeBox();drawCart();
    try{state.menu=await api('menu');filters();products();drawCart()}catch{}
    throw Error(o.rejected);
  }
  delete cache.orders;forgetReports();
  if(o.day!==state.today){state.prior=null;state.priorTime=1}
  cart=blank();attempt=null;persist();$('cart')?.classList.remove('open');
  if(selling){products();drawCart()}
  if(req.action==='pay')showReceipt(o);else{closeBox();notice('Đã lưu đơn #'+o.no,null,true)}
  warm();
}

/* ---------- Hóa đơn ---------- */
const statuses={UNPAID:'Chưa trả',PAID:'Đã trả',REFUNDED:'Đã hoàn'};
const stamp=v=>{Object.defineProperty(v,'loaded',{value:Date.now(),configurable:true});return v};
let priorMode=false,pageNo=0,ordersAt=0;
function invoices(prior){
  priorMode=prior;pageNo=0;
  show(prior?'<h1>Chưa thanh toán · Ngày trước</h1><div class="tools">'+search('Tìm số hóa đơn')+btn('chooseOrder','Về hôm nay')+'</div><div id="results"></div>':
    '<h1>Hóa đơn</h1><div class="tools">'+search('Tìm số hóa đơn')+field('day','Ngày bán',state.today,'type="date"')+'</div><div id="queued"></div><div id="results"></div>');
  let wait;$('search').oninput=()=>{clearTimeout(wait);wait=setTimeout(()=>{if($('results'))loadOrders()},450)};
  if(!prior)$('day').onchange=()=>loadOrders();
  loadOrders();
}
function loadOrders(page=0){
  if(!$('results'))return;
  nav++;pageNo=page;
  const q=val('search'),day=priorMode?'':val('day'),plainView=!priorMode&&!q&&!page&&(!day||day===state.today);
  if($('queued')){const j=queue().filter(j=>!j.error);$('queued').innerHTML=j.length?'<article><b>Đang lưu '+j.length+' đơn · '+money(j.reduce((s,v)=>s+v.data.total,0))+'</b></article>':''}
  return view(plainView?'orders':'',async()=>stamp(await api('orderPage',{prior:priorMode,q,day:plainView?'':day,page})),drawOrders,'results');
}
function drawOrders(r){
  state.today=r.today;if($('day')&&!$('day').value)$('day').value=r.day;
  orders=r.list;ordersAt=r.loaded;notePrior(r.prior);
  const {count,amount,pages,page}=r;pageNo=page;
  const pager=pages>1?'<div class="row">'+(page?btn('orderPage','‹ Trước','',page-1):'')+'<b class="grow" style="text-align:center">Trang '+(page+1)+' / '+pages+'</b>'+(page+1<pages?btn('orderPage','Sau ›','',page+1):'')+'</div>':'';
  $('results').innerHTML=(count?'<article><b>Còn '+count+' hóa đơn chưa thanh toán · '+money(amount)+'</b></article>':'')+(orders.map(invoiceCard).join('')||empty('Chưa có hóa đơn.'))+pager;
}
function invoiceCard(o){
  const current=o.day===state.today;
  const head=`<div class="row"><b class="grow">#${esc(o.no)}${o.table?' · Bàn '+esc(o.table):''}</b><span class="badge ${o.status==='PAID'?'good':o.status==='REFUNDED'?'bad':''}">${statuses[o.status]}</span></div>
    <small>${vn(o.day)} · ${o.time} · ${esc(o.method||o.type)}</small><div class="row"><strong class="grow">${money(o.total)}</strong>${current?'<span class="hint"></span>':''}</div>`;
  return `<article class="bill">${current?`<details data-bill="${esc(o.id)}"><summary>${head}</summary><div class="items" aria-live="polite"></div></details>`:head}<div class="row acts">
    ${btn('deleteInvoice','Xóa','plain bad',o.id)}${o.status==='UNPAID'?btn('cancel','Hủy','plain bad',o.id)+btn('reopen','Mở đơn','',o.id):
      (o.pending?btn('settlement','Xử lý chênh lệch','primary',o.pending):o.status==='PAID'?btn('reopen','Sửa đơn','',o.id):'')+(o.status==='PAID'&&!o.pending&&o.total?btn('refund','Hoàn tiền','plain bad',o.id):'')+btn('view','Xem / In','',o.id)}</div></article>`;
}
document.addEventListener('toggle',async e=>{
  const box=e.target;
  if(!box.matches?.('details[data-bill]')||!box.open||box.dataset.loading)return;
  const card=orders.find(v=>v.id===box.dataset.bill);if(!card||!state)return;
  if(box.dataset.ready&&Date.now()-Number(box.dataset.ready)<30000)return;
  const panel=box.querySelector('.items');box.dataset.loading='1';if(!panel.innerHTML)panel.textContent='Đang tải món…';
  try{
    const bill=card.quick&&Date.now()-ordersAt<30000?card.quick:await api('preview',{id:card.id});
    if(!box.isConnected)return;box.dataset.ready=Date.now();
    panel.innerHTML='<b>'+bill.items.reduce((n,i)=>n+Number(i.qty),0)+' món · '+esc(bill.type)+'</b>'+(bill.pending?'<p>Đang chờ xử lý chênh lệch. Đây là đơn đã xác nhận.</p>':'')+
      bill.items.map(i=>'<div class="pair"><b>'+Number(i.qty)+' ×</b><span>'+esc(i.name)+(i.pref?'<small>'+esc(i.pref)+'</small>':'')+'</span></div>').join('')+(bill.note?'<div>'+esc(bill.note)+'</div>':'');
  }catch(err){if(expired(err))return fail(err);panel.textContent='Không tải được món. Thu gọn rồi mở lại để thử lại.'}
  finally{delete box.dataset.loading}
},true);
async function reopen(id){
  if(attempt)return notice('Kiểm tra giao dịch chờ trong giỏ trước.');
  if((cart.items.length||cart.version||cart.table||cart.note||cart.discount)&&!await ask('Thay giỏ hiện tại bằng đơn này? Thay đổi chưa lưu sẽ mất.','Thay giỏ'))return;
  const o=await api('detail',{id});
  if(!['PAID','UNPAID'].includes(o.status)||o.pending)throw Error('Đơn không còn chờ thanh toán.');
  cart={...o,originalIds:o.items.map(v=>v.id)};persist();go(0,true);
}
function showReceipt(o,update){
  const c=state.settings,scroll=$('modal').scrollTop;
  const logo=/^https:\/\//i.test(c.logo)?'<img referrerpolicy="no-referrer" src="'+esc(c.logo)+'" alt="">':'<img alt="AURO" src="icons/receipt-logo.png">';
  const html=`<section class="paper w${c.width==='58'?58:80}">${logo}<h2>${esc(c.name)}</h2>
  ${[c.address,c.phone].filter(Boolean).map(v=>'<div>'+esc(v)+'</div>').join('')}
  <hr><b>HÓA ĐƠN BÁN HÀNG</b><div>${o.no?'#'+esc(o.no):'Đang cấp số…'}</div><div>${vn(o.actualDay||o.day)} · ${o.time}</div>${o.actualDay&&o.actualDay!==o.day?'<div>Ngày bán hàng · '+vn(o.day)+'</div>':''}
  <div>${esc(o.type)}${o.table?' · Bàn '+esc(o.table):''}</div>${o.status==='REFUNDED'?'<b>ĐÃ HOÀN TIỀN</b>':o.status==='UNPAID'?'<b>CHƯA THANH TOÁN</b>':''}<hr>
  ${o.items.map(v=>'<div class="left">'+esc(v.name)+(v.pref?' · '+esc(v.pref):'')+'</div>'+pair(v.qty+' × '+money(v.price),money(v.qty*v.price))).join('')}<hr>
  ${pair('Tạm tính',money(o.subtotal))}${pair('Giảm giá',money(o.discount))}${pair('<b>Tổng cộng</b>',money(o.total),'grand')}
  ${o.adjusted?'<b>Đơn đã điều chỉnh</b>':''}${pair(o.adjusted?'Thanh toán ban đầu':'Thanh toán',esc(o.method))}${!o.adjusted&&o.method===cash?pair('Khách đưa',money(o.cash))+pair('Tiền thừa',money(o.change)):''}
  ${o.note?'<p>Ghi chú · '+esc(o.note)+'</p>':''}<hr>${esc(c.footer)}</section>`;
  $('printer').innerHTML=o.no?html:'';
  const fresh=!o.no,mark=fresh||update?'<div class="done"><svg viewBox="0 0 52 52" aria-hidden="true"><circle cx="26" cy="26" r="25"/><path d="M15 27l8 8 15-17" '+(update?'style="animation:none"':'')+'/></svg><b>'+(update?'Đã lưu đơn #'+esc(o.no):'Đã thu tiền'+(o.change?' · Trả lại '+money(o.change):''))+'</b></div>':'';
  dialog('Hóa đơn',mark+html+'<div class="row">'+btn('close','Xong','grow')+btn('print',o.no?'In / Lưu PDF':'Chờ số hóa đơn…','primary grow')+'</div>');
  $('content').querySelector('[data-act=print]').disabled=!o.no;
  receipt=o.id;if(update)$('modal').scrollTop=scroll;
}
function reason(action,id){
  const o=orders.find(v=>v.id===id);
  dialog(action==='refund'?'Hoàn toàn bộ '+money(o.total):'Hủy ghi nhận',(action==='refund'?select('refundMethod','Trả lại qua',methods,o.method):'')+field('reason','Lý do','','required maxlength="150"'),'Xác nhận',async()=>{
    await api(action,{id,reason:val('reason'),method:action==='refund'?val('refundMethod'):undefined});
    cache={};closeBox();if(action==='refund')loadOrders(pageNo);else ledger();
  });
}
async function settlement(key){
  const r=await api('request',{key}),d=r.total-r.old;
  dialog('Điều chỉnh hóa đơn',pair('Tổng cũ',money(r.old))+pair('Tổng mới',money(r.total))+pair(d<0?'Cần hoàn':'Cần thu thêm',money(Math.abs(d)),'total')+(d?select('settleMethod','Phương thức',methods):''),
    d<0?'Xác nhận đã hoàn':d>0?'Xác nhận đã thu':'Xác nhận cập nhật',async()=>{
      const o=await api('settle',{...r,confirmed:true,method:d?val('settleMethod'):''});
      cache={};go(1);showReceipt(o);
    });
}

/* ---------- Menu ---------- */
function edit(id){
  const p=state.menu.find(v=>v.id===id)||{id:uuid(),available:true};
  dialog(id?'Sửa món':'Thêm món',field('name','Tên món',p.name,'required maxlength="80"')+field('cat','Danh mục',p.category,'required maxlength="50" list="catChoices"')+'<datalist id="catChoices">'+[...new Set([...(state.menuCats||[]),...state.menu.map(p=>p.category)])].sort().map(n=>'<option value="'+esc(n)+'"></option>').join('')+'</datalist>'+
    amountField('price','Giá (₫)',p.price)+field('emoji','Biểu tượng',p.icon,'maxlength="12"')+tick('available','Đang bán',p.available),'Lưu món',async()=>{
    state.menu=await api('product',{...p,name:val('name'),price:number('price'),category:val('cat'),icon:val('emoji'),available:$('available').checked});
    saveState();closeBox();filters();products();notice('Đã lưu món.',null,true);
  });
}
const saveState=()=>{const {prior,priorTime,checking,...rest}=state;store('state',rest)};
async function manageCats(){
  const data=await api('categoryList');state.menu=data.menu;state.menuCats=data.names;saveState();category='';filters();products();
  dialog('Quản lý danh mục',btn('newCat','＋ Thêm danh mục','primary full')+data.names.map(n=>'<article class="row"><div class="grow"><b>'+esc(n)+'</b><small>'+state.menu.filter(v=>v.category===n).length+' món</small></div>'+btn('renameCat','Đổi tên','',n)+btn('removeCat','Xóa','plain bad',n)+'</article>').join(''));
}
function catForm(name){dialog(name?'Đổi tên danh mục':'Thêm danh mục',field('catName','Tên danh mục',name,'required maxlength="50"'),'Lưu',()=>changeCat(name?'rename':'add',name,val('catName')))}
async function changeCat(op,name,target){await api('changeCategory',{op,name,target,items:state.menu.filter(v=>v.category===name).map(p=>[p.id,p.version])});await manageCats()}

/* ---------- Thu chi ---------- */
function ledger(){
  nav++;show('<h1>Thu chi</h1><div class="row">'+btn('entry','＋ Khoản thu','grow','INCOME')+btn('entry','＋ Khoản chi','primary grow','EXPENSE')+'</div><h2>Lịch sử giao dịch</h2><div id="results"></div>');
  return view('ledger',()=>api('ledger'),a=>{$('results').innerHTML=a.map(v=>`<article class="bill ${v.status==='VOID'?'void':''}">
    ${pair('<b>'+esc(v.category)+'</b>',(v.type==='INCOME'?'+':'−')+money(v.amount),v.type==='INCOME'?'good':'bad')}${entryNote(v)}
    <div class="row"><small class="grow">${vn(v.day)} · ${v.time} · ${esc(v.method)}</small>${v.status==='VOID'?'Đã hủy':v.order&&v.type==='INCOME'?'Thu thêm':v.type==='REFUND'?'Hoàn tiền':btn('editEntry','Sửa','plain',v.id)+btn('void','Hủy ghi nhận','plain bad',v.id)}</div></article>`).join('')||empty('Chưa có khoản thu chi.')},'results');
}
// Máy chủ nối các lần sửa vào cuối mô tả: " [Sửa ngày giờ • trước: số tiền • phương thức • danh mục • mô tả]".
function entryParts(note){
  const [desc,...log]=String(note).split(/ (?=\[Sửa \d{4}-\d\d-\d\d )/);
  return {desc,log};
}
function entryNote(v){
  const {desc,log}=entryParts(v.note);
  return '<p>'+esc(desc)+'</p>'+log.map(s=>{
    const m=s.match(/^\[Sửa (\d{4}-\d\d-\d\d) (\d\d:\d\d)\S* • trước: ([\d.]+) • ([\s\S]*?)\](?: (\[[^\d]+\d{4}-[\s\S]*\]))?$/);
    return '<small class="was-entry">'+(m?'Đã sửa '+vn(m[1])+' '+m[2]+' · trước đó: '+money(+m[3])+' · '+esc(m[4].replace(/ • /g,' · '))+(m[5]?'<br>'+esc(m[5]):''):esc(s))+'</small>';
  }).join('');
}
function editEntry(id){
  const v=cache.ledger?.find(v=>v.id===id);if(!v)return notice('Hãy tải lại danh sách rồi thử lại.');
  const {desc}=entryParts(v.note),open=v.day===state.today,cats=state.categories[v.type];
  dialog(v.type==='INCOME'?'Sửa khoản thu':'Sửa khoản chi',field('date','Ngày bán hàng',v.day,'type="date" readonly')+select('cat','Danh mục',cats.includes(v.category)?cats:[v.category,...cats],v.category)+
    amountField('amount','Số tiền (₫)',v.amount)+field('desc','Mô tả',desc,'maxlength="300" required')+select('via','Phương thức',methods,v.method)+(open?'':'<p>Ca này đã chốt và đã đếm tiền, nên chỉ sửa được danh mục và mô tả.</p>'),'Lưu thay đổi',async()=>{
    await api('editEntry',{id,category:val('cat'),amount:number('amount'),note:val('desc'),method:val('via'),old:[v.category,desc,v.amount,v.method]});
    delete cache.ledger;forgetReports();peek='';closeBox();ledger();notice('Đã sửa khoản này.',null,true);
  });
  if(!open)$('amount').disabled=$('via').disabled=true;
}
function entry(type){
  const id=uuid();
  dialog(type==='INCOME'?'Khoản thu':'Khoản chi',field('date','Ngày bán hàng',state.today,'type="date" readonly')+select('cat','Danh mục',state.categories[type])+
    amountField('amount','Số tiền (₫)')+field('desc','Mô tả','','maxlength="300" required')+select('via','Phương thức',methods),'Ghi nhận',async()=>{
    await api('entry',{id,type,day:val('date'),category:val('cat'),amount:number('amount'),note:val('desc'),method:val('via')});
    delete cache.ledger;forgetReports();closeBox();ledger();
  });
}

/* ---------- Báo cáo ---------- */
const periods={day:'Ngày',month:'Tháng',quarter:'Quý',year:'Năm'};
// Ngày đang xem ở mục Ngày. Rỗng nghĩa là ngày bán hàng hiện tại.
let reportDay='';
const shiftDay=(d,n)=>{const v=new Date(d+'T00:00:00Z');v.setUTCDate(v.getUTCDate()+n);return v.toISOString().slice(0,10)};
function dayPicker(){
  const d=reportDay||state.today;
  $('dayPick').innerHTML=period!=='day'?'':`<div class="row daypick"><button type="button" data-act="reportDay" data-val="${shiftDay(d,-1)}" aria-label="Ngày trước">‹</button><input type="date" id="reportDate" aria-label="Chọn ngày xem báo cáo" value="${d}" max="${state.today}" min="2000-01-01"><button type="button" data-act="reportDay" data-val="${shiftDay(d,1)}" aria-label="Ngày sau" ${reportDay?'':'disabled'}>›</button>${reportDay?btn('reportDay','Hôm nay'):''}</div>`;
  // iOS báo change ngay khi lăn bánh xe ngày, nên đợi dừng tay rồi mới tải.
  let wait;if($('reportDate'))$('reportDate').onchange=()=>{clearTimeout(wait);const el=$('reportDate');wait=setTimeout(()=>{if(!el.isConnected)return;if(!el.value)el.value=reportDay||state.today;else if(el.value!==(reportDay||state.today))openDay(el.value)},350)};
}
function openDay(d){
  if(d>state.today){notice('Chỉ xem được đến ngày bán hàng hiện tại.');d=''}
  reportDay=d===state.today?'':d;drawReport();
}
function drawReport(){
  nav++;
  if(!$('reportBody'))show('<h1>Báo cáo</h1><div class="segment" id="periods"></div><div id="dayPick"></div><div id="reportBody"></div>');
  $('periods').innerHTML=Object.entries(periods).map(([k,v])=>btn('period',v,period===k?'active':'',k)).join('');
  pills();dayPicker();
  report=null;const key=period,day=key==='day'?reportDay:'';
  return view('report.'+key+(day&&'.'+day),()=>loadReport(key,day),reportHTML,'reportBody');
}
async function pastReport(day){
  const r=await api('report',{period:'day',day});
  if(r.label!==day)throw Error('Máy chủ chưa xem được ngày cũ. Hãy thử lại sau ít phút.');
  return {...r,past:true};
}
const loadReport=(key,day)=>day?pastReport(day):api('report',{period:key});
/* ---------- Biểu đồ trong báo cáo ---------- */
// Tính từ các dòng bán hàng có sẵn trong báo cáo, tổng các cột bằng doanh số POS gốc. Không gọi thêm máy chủ.
const pad=n=>String(n).padStart(2,'0'),graphText={hour:h=>h+'h',span:h=>h+'h–'+(h+1)%24+'h',mo:i=>'T'+(i+1),month:i=>'Tháng '+(i+1)};
function salesBars(r){
  const sold=r.rows.filter(v=>v[2]==='Bán hàng'&&Number.isFinite(v[5])),sum=new Map();if(!sold.length||!sold.some(v=>v[5]>0))return null;
  const day=s=>Number(s.slice(8,10)),utc=s=>Date.UTC(+s.slice(0,4),s.slice(5,7)-1,day(s)),dm=t=>{const d=new Date(t);return pad(d.getUTCDate())+'/'+pad(d.getUTCMonth()+1)};
  // Ngày bán hàng kéo qua nửa đêm, nên giờ sau 0h xếp sau 23h.
  let at,name,full,title,from=0,to;
  if(period==='day'){at=v=>(Number(v[1].slice(0,2))+19)%24;name=i=>graphText.hour((i+5)%24);full=i=>graphText.span((i+5)%24);title='Đơn bán theo giờ'}
  else if(period==='month'){at=v=>day(v[0])-1;name=i=>String(i+1);full=i=>pad(i+1)+'/'+r.label.slice(5,7);title='Đơn bán theo ngày';to=(r.label===state.today.slice(0,7)?day(state.today):new Date(Date.UTC(+r.label.slice(0,4),+r.label.slice(5,7),0)).getUTCDate())-1}
  else if(period==='quarter'){const start=Date.UTC(+r.label.slice(0,4),(r.label.slice(-1)-1)*3,1);at=v=>Math.floor((utc(v[0])-start)/6048e5);name=i=>dm(start+i*6048e5);full=i=>'Tuần từ '+dm(start+i*6048e5);title='Đơn bán theo tuần'}
  else{at=v=>Number(v[0].slice(5,7))-1;name=graphText.mo;full=graphText.month;title='Đơn bán theo tháng'}
  for(const v of sold){const i=at(v);if(!(i>=0))return null;const s=sum.get(i)||[0,0];s[0]+=v[5];s[1]++;sum.set(i,s)}
  if(period==='day')from=Math.min(...sum.keys());to=Math.max(to||0,...sum.keys());
  return {title,bars:Array.from({length:to-from+1},(_,k)=>{const i=k+from,[amount,n]=sum.get(i)||[0,0];return {name:name(i),full:full(i),amount,n}})};
}
let bars=null;
function graph(r){
  bars=salesBars(r);if(!bars)return '<article class="graph"><h3>Biểu đồ</h3><small>Kỳ này chưa có đơn bán đã thanh toán.</small></article>';
  const a=bars.bars,max=Math.max(...a.map(v=>v.amount)),step=Math.ceil(a.length/7),paid=r.cash+r.bank,cash=Math.round(r.cash/paid*100),old=$('reportBody').querySelector('.graph');
  return '<article class="graph '+(old?'still':'')+'"><h3>'+bars.title+'</h3><p class="say"></p><div class="plot">'+a.map((v,i)=>'<button type="button" aria-label="'+v.full+': '+money(v.amount)+'"><i style="height:'+(v.amount>0?Math.max(2,v.amount/max*100):0)+'%;--n:'+i+'"></i></button>').join('')+'</div><div class="axis" aria-hidden="true">'+a.map((v,i)=>'<span>'+(i%step?'':v.name)+'</span>').join('')+'</div>'+
    (r.cash>=0&&r.bank>=0&&paid>0?'<div class="split" aria-hidden="true">'+(r.cash?'<i class="cash" style="flex:'+r.cash/paid+'"></i>':'')+(r.bank?'<i class="bank" style="flex:'+r.bank/paid+'"></i>':'')+'</div><div class="keys"><span class="cash">Tiền mặt '+cash+'%</span><span class="bank">Chuyển khoản '+(100-cash)+'%</span></div>':'')+'</article>';
}
// Chạm hoặc rê ngang qua các cột để xem từng mốc. Buông chuột ra thì về mốc cao nhất.
function watchGraph(){
  const plot=$('reportBody').querySelector('.plot');if(!plot)return;
  const a=bars.bars,top=a.reduce((m,v,i)=>v.amount>a[m].amount?i:m,0);
  const say=i=>{const v=a[i],n=v.n;[...plot.children].forEach((b,j)=>b.classList.toggle('on',i===j));plot.parentNode.querySelector('.say').innerHTML='<small>'+(i===top?'Cao nhất: ':'')+v.full+'</small><b>'+money(v.amount)+'</b> · '+n+' đơn'};
  const point=e=>{const r=plot.getBoundingClientRect();say(Math.max(0,Math.min(a.length-1,Math.floor((e.clientX-r.left)/r.width*a.length))))};
  plot.onpointerdown=plot.onpointermove=point;plot.onpointerleave=e=>{if(e.pointerType==='mouse')say(top)};
  [...plot.children].forEach((b,i)=>b.onfocus=()=>{if(b.matches(':focus-visible'))say(i)});say(top);
}
function reportHTML(r){
  report=r;const max=Math.max(Math.abs(r.income),r.expense,1),n=r.past?0:queue().length;
  const title=period==='day'?vn(r.label):period==='quarter'?r.label.replace(/(\d+) Q(\d)/,'Quý $2 / $1'):period==='month'?r.label.split('-').reverse().join('/'):r.label;
  $('reportBody').innerHTML=(n?'<article class="bad"><b>Chưa gồm '+n+' đơn đang chờ lưu.</b></article>':'')+'<h2>'+title+'</h2><div class="metrics"><article class="lead"><small>Tổng doanh thu</small><strong>'+money(r.sales)+'</strong></article>'+
    [['Tổng thu',money(r.income)],['Tổng chi',money(r.expense)],['Chênh lệch thu chi',money(r.net)],['Số bill đã bán',r.count],['Chưa thanh toán trong kỳ',money(r.unpaid)],['Tổng còn phải thu',money(r.allUnpaid)]].map(([a,b])=>'<article><small>'+a+'</small><strong>'+b+'</strong></article>').join('')+
    '</div>'+graph(r)+'<article>'+[['Tổng thu',r.income],['Tổng chi',r.expense]].map(([a,b],i)=>pair(a,money(b))+'<div class="meter"><i style="width:'+Math.abs(b)/max*100+'%;background:'+(i||b<0?'#c98350':'var(--red)')+'"></i></div>').join('')+
    '</article><article>'+[['Doanh số POS gốc',r.gross],['Thu thêm trên bill',r.extra],['Doanh thu ngoài POS',r.outside],['Thu khác',r.other-r.extra-r.outside],['Hoàn tiền',r.refund],['Bán tiền mặt',r.cash],['Bán chuyển khoản',r.bank]].map(([a,b])=>pair(a,money(b))).join('')+
    '</article>'+balancePanel(r)+'<div class="row">'+sheetLink()+btn('csv','Xuất CSV','primary grow')+'</div>';
  watchGraph();
}
function balancePanel(r){
  if(r.past&&(!r.balances||r.balances.every(v=>v===null)))return '<h2>Đối chiếu số dư</h2><article><small>Ngày này không có số dư đã lưu.</small></article>';
  if(!r.balances)return '';
  const a=r.balances,show=v=>v===null?'—':money(v);
  return '<h2>Đối chiếu số dư</h2><small>Mỗi ô chỉ lưu một lần. Lệch = cuối ngày thực tế − dự kiến.</small>'+methods.map((name,k)=>{
    const entry=(i,label)=>a[i]===null&&r.past?pair(label,'—'):a[i]===null?'<div class="row"><span class="grow">'+label+'</span>'+btn('enterBalance','Nhập số dư','',i)+'</div>':pair(label,money(a[i]));
    return '<article><h3>'+name+'</h3>'+entry(k,'Đầu ngày')+pair('Thu − chi trong ca',show(a[k+4]))+pair('Cuối ngày dự kiến',show(a[k+6]))+entry(k+2,'Cuối ngày thực tế')+pair('Chênh lệch',(a[k+8]>0?'+':'')+show(a[k+8]))+'</article>';
  }).join('');
}
function enterBalance(v){
  const index=Number(v),day=report.label,label=['Tiền mặt đầu ngày','Chuyển khoản đầu ngày','Tiền mặt cuối ngày','Chuyển khoản cuối ngày'][index];
  dialog(label,amountField('saldo','Số dư (₫) · '+vn(day))+'<p>Sau khi lưu bạn sẽ không thể sửa ô này.</p>','Kiểm tra và lưu',async()=>{
    const amount=number('saldo');
    if(!Number.isSafeInteger(amount)||amount<0||amount>=1e12)throw Error('Nhập số nguyên từ 0 đến 999.999.999.999 ₫.');
    if(!await ask(label+' · '+vn(day)+'\n'+money(amount)+'\nLưu một lần và khóa ô này?','Lưu'))return;
    await api('balance',{day,index,amount});forgetReports();closeBox();drawReport();
  });
}
async function csv(){
  if(!report)throw Error('Chờ báo cáo tải xong.');
  const rows=[['Ngày','Giờ','Loại','Nội dung','Phương thức','Số tiền (VND)','Ghi chú','Mã liên kết'],...report.rows];
  const text='\uFEFF'+rows.map(row=>row.map(v=>{const safe=typeof v==='string'&&/^[\s\x00-\x1f]*[=+@\-]/.test(v)?"'"+v:v;return '"'+String(safe).replace(/"/g,'""')+'"'}).join(',')).join('\r\n');
  const name='Auro-'+report.label+'.csv',file=new File([text],name,{type:'text/csv'});
  if(ios&&navigator.canShare?.({files:[file]})){try{await navigator.share({files:[file]})}catch(e){if(e.name!=='AbortError')throw e}return}
  const link=document.createElement('a');link.download=name;link.href=URL.createObjectURL(file);document.body.append(link);link.click();link.remove();setTimeout(()=>URL.revokeObjectURL(link.href),30000);
}

/* ---------- Cài đặt ---------- */
function settings(){
  const c=state.settings;
  dialog('Cài đặt',field('name','Tên quán',c.name,'maxlength="60" required')+field('logo','Logo (URL HTTPS)',c.logo,'type="url" maxlength="400"')+field('address','Địa chỉ',c.address,'maxlength="160"')+field('phone','Điện thoại',c.phone,'maxlength="30"')+
    field('footer','Lời cảm ơn',c.footer,'maxlength="160" required')+select('width','Khổ giấy (mm)',['58','80'],c.width),'Lưu cài đặt',async()=>{
      state.settings=await api('settings',Object.fromEntries(['name','logo','address','phone','footer','width'].map(k=>[k,val(k)])));
      saveState();$('shop').textContent=state.settings.name;closeBox();notice('Đã lưu cài đặt.',null,true);
    });
  $('content').insertAdjacentHTML('beforeend',themeRow()+'<div class="quick">'+btn('pin','Đổi PIN')+btn('hide','Khóa màn hình')+(canInstall()?btn('install','Cài app'):'')+'</div>'+sheetLink()+'<p><small>Auro POS '+VERSION+'</small></p>');
  pills();
}
function newPin(){
  const attrs='type="password" inputmode="numeric" autocomplete="off" pattern="[0-9]{6}" maxlength="6" required';
  dialog('Đổi PIN',field('old','PIN hiện tại','',attrs)+field('next','PIN mới (6 số)','',attrs)+field('again','Nhập lại PIN mới','',attrs),'Đổi và khóa',async()=>{
    if(val('next')!==val('again'))throw Error('PIN mới chưa khớp.');
    await rpc('changePin',auth.token,val('old'),val('next'));lockLocal('Đã đổi PIN.');
  });
}

/* ---------- Hôm nay ---------- */
// Dùng lại danh sách hóa đơn đã tải sẵn. Doanh thu được che, chỉ hỏi máy chủ khi có người chạm vào.
let todayOrders=null,peek='';
function today(){
  const box=$('today');if(!box||!state)return;
  todayOrders=cache.orders||todayOrders;const r=todayOrders;
  if(!r||r.day!==state.today){box.innerHTML='';return}
  const n=r.pages>1?r.list.length*(r.pages-1)+'+':r.list.length;
  box.innerHTML=`<section class="today"><h2>Hôm nay</h2><div class="two"><article><small>Số đơn</small><strong>${n}</strong></article>${btn('peek','<small>Doanh thu</small><strong>'+(peek&&peek!=='wait'?peek:'<span class="hush '+(peek?'wait':'')+'"><i></i><i></i><i></i><i></i></span>')+'</strong>')}</div>${r.list.length?'<ul>'+r.list.slice(0,3).map(o=>`<li><span><b>#${esc(o.no)}</b><small>${esc(o.time)} · ${esc(o.type)}${o.status==='PAID'?'':' · '+statuses[o.status]}</small></span><b>${money(o.total)}</b></li>`).join('')+'</ul>':''}</section>`;
  box.querySelector('[data-act=peek]').setAttribute('aria-label',peek&&peek!=='wait'?'Doanh thu '+peek+'. Chạm để che':'Doanh thu. Chạm để xem');
}
function showSales(){
  if(peek){if(peek!=='wait'){peek='';today()}return}
  const active=state,id=nav;peek='wait';today();
  // Không trả promise về run(): màn hình bán hàng không bị khóa trong lúc chờ.
  (cache['report.day']&&Date.now()-reportAt<60000?Promise.resolve(cache['report.day']):api('report',{period:'day'})).then(r=>{if(state!==active)return;cache['report.day']=r;reportAt=Date.now();if(id===nav)peek=money(r.sales)})
    .catch(e=>{if(state!==active)return;if(id===nav)peek='';if(expired(e))fail(e);else notice(plain(e))}).finally(()=>{if(state===active)today()});
}

/* ---------- Vuốt: bỏ món khỏi giỏ, kéo xuống để đóng ---------- */
let drag=null,swiped=-1e9;
const sheetCart=matchMedia('(max-width:739px),(max-height:559px)'),sheetBox=matchMedia('(max-width:600px)');
document.addEventListener('pointerdown',e=>{
  if(drag||busy||!e.isPrimary||e.button)return;
  const t=e.target,item=t.closest('#cart .item');let el=null,kind='item';
  if(item&&!attempt&&!t.closest('.step'))el=item;
  else if(!t.closest('button,input,select,a')){
    kind='sheet';
    if(sheetCart.matches&&(t.closest('#cart>.row:first-child')||t.id==='cart')&&$('cart').classList.contains('open'))el=$('cart');
    else if(sheetBox.matches&&(t.closest('#content>.row:first-child')||t.id==='modal')&&$('modal').open)el=$('modal');
    if(el&&e.clientY-el.getBoundingClientRect().top>80)el=null;
    if(el&&e.clientY<el.getBoundingClientRect().top)el=null;
  }
  if(el)drag={el,kind,id:e.pointerId,x:e.clientX,y:e.clientY,t:e.timeStamp,d:0,live:false};
});
document.addEventListener('pointermove',e=>{
  if(!drag||e.pointerId!==drag.id)return;
  const {el,kind}=drag,dx=e.clientX-drag.x,dy=e.clientY-drag.y,item=kind==='item';
  if(!drag.live){
    if(!(item?dx<-8&&-dx>Math.abs(dy):dy>6&&dy>Math.abs(dx)))return;
    drag.live=true;try{el.setPointerCapture(e.pointerId)}catch{}el.classList.add('drag');if(item)el.classList.add('swipes');
  }
  drag.d=item?Math.min(0,dx):Math.max(0,dy);el.style.transform=item?`translateX(${drag.d}px)`:`translateY(${drag.d}px)`;
});
function endDrag(e){
  if(!drag||e.pointerId!==drag.id)return;
  const {el,kind,d,t,live}=drag;drag=null;if(!live)return;
  swiped=e.timeStamp;el.classList.remove('drag');
  const far=Math.abs(d),gone=e.type==='pointerup'&&!busy&&el.isConnected&&(far>95||far>30&&far/(e.timeStamp-t)>.6);
  if(kind==='item'){
    if(!gone){el.style.transform='';return}
    const owner=cart,v=cart.items[[...el.parentNode.children].indexOf(el)];if(!v||attempt){el.style.transform='';return}
    el.style.transform='translateX(calc(-100% - 40px))';setTimeout(()=>dropLine(owner,v,el.offsetHeight),180);
  }else if(!gone){el.style.transform='';el.animate([{transform:`translateY(${d}px)`},{transform:'none'}],{duration:240,easing:'cubic-bezier(.22,1,.36,1)'})}
  else if(el.id==='cart'){void el.offsetWidth;el.style.transform='';el.classList.remove('open')}
  else{const done=()=>{el.style.transform='';if(!busy)closeBox()};el.animate([{transform:`translateY(${d}px)`},{transform:'translateY(100%)'}],{duration:180,easing:'ease-in'}).onfinish=done}
}
document.addEventListener('pointerup',endDrag);document.addEventListener('pointercancel',endDrag);
// Nhả tay sau khi vuốt không được tính là một lần chạm.
document.addEventListener('click',e=>{if(e.timeStamp-swiped<60){e.stopPropagation();e.preventDefault()}},true);
function dropLine(owner,v,h){
  const i=cart.items.indexOf(v);if(cart!==owner||attempt||busy||i<0){if(selling)drawCart();return}
  cart.items.splice(i,1);changed();
  [...$('cart').querySelectorAll('.item')].slice(i).forEach(el=>el.animate([{transform:`translateY(${h}px)`},{transform:'none'}],{duration:240,easing:'cubic-bezier(.22,1,.36,1)'}));
  notice('Đã bỏ '+v.name,{text:'Hoàn tác',run:()=>{
    $('toast').hidden=true;if(cart!==owner||attempt||busy||!selling)return;
    const same=cart.items.find(k=>k.id===v.id&&(k.pref||'')===(v.pref||''));
    if(same)same.qty=Math.min(999,same.qty+v.qty);else cart.items.splice(i,0,v);changed();
  }},true);
  clearTimeout(timer);timer=setTimeout(()=>$('toast').hidden=true,5000);
}

/* ---------- Kéo xuống để tải lại ---------- */
// Viền đầu trang giãn theo tay kéo. Chỉ khi trang đang ở trên cùng và không ở màn chọn món.
const pull=document.createElement('div');pull.id='pull';pull.innerHTML='<svg width="100%" height="130" aria-hidden="true"><path/></svg><b><i></i><i></i><i></i></b>';
let depth=0,spring=0,grip=null,pulling=false;
function stretch(d){
  depth=d;
  if(d<=0){pull.remove();pull.classList.remove('load');$('page').style.transform='';return}
  if(!pull.isConnected)document.querySelector('header').append(pull);
  const w=innerWidth,x=.5,e=10+d*.15,m=10+d*.86;
  pull.querySelector('path').setAttribute('d',`M0 0H${w}V10C${w*(x+.32)} ${e} ${w*(x+.14)} ${m} ${w*x} ${m}S${w*(x-.32)} ${e} 0 10Z`);
  const b=pull.querySelector('b');b.style.opacity=Math.min(1,d/60);b.style.transform=`translateY(${Math.max(0,d*.62-8)}px)`;$('page').style.transform=`translateY(${d*.55}px)`;
}
function settle(to){
  cancelAnimationFrame(spring);if(calm.matches)return stretch(to);let v=0;
  const f=()=>{v=v*.72+(to-depth)*.16;const n=depth+v;if(Math.abs(to-n)<.5&&Math.abs(v)<.5||n<=0)return stretch(to);stretch(n);spring=requestAnimationFrame(f)};
  spring=requestAnimationFrame(f);
}
function dropPull(){cancelAnimationFrame(spring);grip=null;if(depth)stretch(0)}
// Trả về true khi mọi số liệu trên màn hình vừa được tải mới.
async function freshen(){
  const active=state,id=nav;
  try{
    if(tab===1)return await loadOrders(pageNo);
    if(tab===3)return await ledger();
    if(tab===4)return await drawReport();
    if(tab===2){const m=await api('menu');if(state!==active)return;state.menu=m;saveState();if(id===nav){filters();products()}return true}
    const r=await api('orderPage',{prior:false,q:'',day:'',page:0});if(state!==active)return;
    cache.orders=stamp(r);notePrior(r.prior);state.today=r.today;peek='';today();return true;
  }catch(e){if(state===active)fail(e)}
}
async function release(){
  if(depth<62||pulling)return settle(pulling?54:0);
  pulling=true;pull.classList.add('load');settle(54);
  const active=state,id=()=>tab,was=tab,[ok]=await Promise.all([freshen(),new Promise(r=>setTimeout(r,600))]);
  pulling=false;pull.classList.remove('load');if(depth)settle(0);
  if(ok&&state===active&&id()===was&&!selling&&$('toast').hidden)notice('Đã có số liệu mới nhất.',null,true);
}
addEventListener('touchstart',e=>{
  const t=e.touches[0];grip=e.touches.length===1&&state&&!selling&&!busy&&!pulling&&scrollY<=0&&!$('modal').open&&!$('confirm').open&&$('lock').hidden&&!e.target.closest('nav,input,select,textarea,dialog,#toast,.plot')?{x:t.clientX,y:t.clientY,on:false}:null;
},{passive:true});
addEventListener('touchmove',e=>{
  if(!grip)return;const t=e.touches[0],dx=t.clientX-grip.x,dy=t.clientY-grip.y;
  if(!grip.on){if(Math.max(Math.abs(dx),Math.abs(dy))<10)return;if(dy<=Math.abs(dx)||scrollY>0){grip=null;return}grip.on=true;cancelAnimationFrame(spring)}
  stretch(dy>10&&scrollY<=0?110*(1-Math.exp(-(dy-10)/130)):0);
},{passive:true});
addEventListener('touchend',()=>{const on=grip?.on;grip=null;if(on&&depth)release()},{passive:true});
addEventListener('touchcancel',()=>{const on=grip?.on;grip=null;if(on&&depth)settle(0)},{passive:true});

/* ---------- Giao diện sáng, tối ---------- */
const themes={auto:'Tự động',light:'Sáng',dark:'Tối'};
const themeRow=()=>'<div id="themeRow"><label>Giao diện</label><div class="segment">'+Object.entries(themes).map(([k,v])=>btn('theme',v,themeChoice()===k?'active':'',k)).join('')+'</div></div>';
function setTheme(v){store('theme',v);applyTheme();if($('themeRow')){$('themeRow').outerHTML=themeRow();pills()}}

/* ---------- Thao tác ---------- */
const jobOf=key=>queue().find(j=>j.data.key===key);
const actions={
  key:press,tab:v=>go(+v),close:closeBox,settings,closing,pin:newPin,hide:async()=>{try{await rpc('logout',auth.token)}catch(e){if(!expired(e)&&!e.network)throw e}lockLocal()},
  newOrder:async()=>{if(attempt)return go(0,true);if((cart.version||cart.items.length)&&!await ask('Bỏ đơn đang mở để tạo đơn mới?','Bỏ đơn cũ'))return;cart=blank();persist();go(0,true)},
  resume:()=>go(0,true),chooseOrder:()=>go(1),priorOrders:()=>go(1,false,true),
  reload:()=>tab===1?loadOrders(pageNo):tab===3?void ledger():void drawReport(),
  category:v=>{category=v;filters();products(true)},add,cup:editCup,cupOf:id=>editCup(lineOf(id)),minusOf:id=>lineQty(lineOf(id),-1),lineMinus:i=>lineQty(i,-1),linePlus:i=>lineQty(i,1),
  cart:()=>$('cart').classList.add('open'),back:()=>$('cart').classList.remove('open'),
  type:v=>{cart.type=v;persist();drawCart()},
  clear:async()=>{if(await ask('Bỏ giỏ hiện tại? Đơn đã lưu vẫn ở Hóa đơn.','Bỏ giỏ',true)){cart=blank();persist();$('cart').classList.remove('open');products();drawCart()}},
  refresh:async()=>{
    state.menu=await api('menu');saveState();
    if(await ask('Áp dụng giá mới và bỏ các món đang ẩn?','Áp dụng')){cart.items=cart.items.flatMap(v=>{const p=state.menu.find(p=>p.id===v.id&&p.available);return p?[{...v,price:p.price,name:p.name}]:[]});persist()}
    filters();products();drawCart();
  },
  save:()=>submitOrder('save'),pay:()=>submitOrder('pay'),retry:()=>submitOrder(),checkout:()=>checkout(),method:checkout,denom:v=>{$('received').value=v;calc()},
  propose:async()=>{
    if(cart.discount<0||cart.discount>sub())throw Error('Kiểm tra giảm giá.');
    cart.revisionKey=cart.revisionKey||uuid();persist();
    const o=await api('propose',{...cart,total:sub()-cart.discount,key:cart.revisionKey});
    cart=blank();persist();delete cache.orders;go(1);if(o.pending)await settlement(o.pending);
  },
  orderPage:p=>{loadOrders(+p);window.scrollTo(0,0)},reopen,settlement,view:async id=>showReceipt(await api('detail',{id})),print:()=>window.print(),
  refund:id=>reason('refund',id),void:id=>reason('void',id),editEntry,
  cancel:async id=>{
    if(attempt?.data.id===id)return notice('Kiểm tra giao dịch đang chờ trước.');
    if(!await ask('Hủy đơn chưa thanh toán?','Hủy đơn',true))return;
    await api('cancel',orders.find(v=>v.id===id));if(cart.id===id){cart=blank();persist()}cache={};loadOrders(pageNo);
  },
  deleteInvoice:async id=>{
    if(attempt?.data.id===id)return notice('Kiểm tra giao dịch đang chờ trước.');
    const o=orders.find(v=>v.id===id);if(!await ask('Xóa vĩnh viễn hóa đơn #'+o.no+' và dữ liệu liên quan trong Google Sheet?','Xóa',true))return;
    await api('deleteInvoice',{id,version:o.version});if(cart.id===id){cart=blank();persist()}cache={};loadOrders(pageNo);
  },
  edit,manageCats,newCat:()=>catForm(''),renameCat:catForm,
  removeCat:async name=>{const n=state.menu.filter(v=>v.category===name).length;if(await ask('Xóa danh mục '+name+' và '+n+' món khỏi menu?','Xóa',true))await changeCat('remove',name,'')},
  entry,period:v=>{period=v;drawReport()},reportDay:v=>openDay(v||state.today),enterBalance,csv,
  showQueue,sendNow:async()=>{tries=0;await flush();if(state)showQueue()},
  dropJob:async key=>{const j=jobOf(key);if(j&&await ask((j.action==='pay'?'Đơn này đã thu tiền khách. ':'')+'Bỏ hẳn đơn '+money(j.data.total)+'?','Bỏ đơn',true)){patchJob(key,null);syncPill();showQueue()}},
  fixJob:async key=>{
    const j=jobOf(key);if(!j)return;
    if(attempt)return notice('Kiểm tra giao dịch chờ trong giỏ trước.');
    if(cart.items.length&&!await ask('Thay giỏ hiện tại bằng đơn này?','Thay giỏ'))return;
    const {id,items,type,discount,table,note}=j.data;cart={id,items,type,discount,table,note};persist();patchJob(key,null);syncPill();go(0,true);
  },
  peek:showSales,theme:setTheme,install:installApp
};
document.addEventListener('click',e=>{const b=e.target.closest('[data-act]');if(b&&!b.disabled)run(()=>actions[b.dataset.act](b.dataset.val),b)});
document.addEventListener('keydown',e=>{if(!$('lock').hidden&&!$('modal').open&&!busy){if(/^\d$/.test(e.key))run(()=>press(e.key));else if(e.key==='Backspace')press('del')}});
document.addEventListener('visibilitychange',()=>{if(document.hidden)return;checkExpiry();if(state){flush();priorBanner()}navigator.serviceWorker?.getRegistration().then(r=>r?.update()).catch(()=>{})});
addEventListener('online',()=>{offline=false;tries=0;syncPill();flush()});
addEventListener('offline',()=>{offline=true;syncPill()});
$('modal').oncancel=e=>{e.preventDefault();if(!busy)closeBox()};
// Nút Back của Android: đóng lớp đang mở, rồi về màn chính, sau đó mới thoát.
addEventListener('popstate',()=>{
  if(!state)return;
  const layer=busy||$('modal').open||$('cart')?.classList.contains('open');
  if(!busy){if($('modal').open)closeBox();else if($('cart')?.classList.contains('open'))$('cart').classList.remove('open');else if(tab||selling)go(0)}
  if(layer)history.pushState({auro:1},'');
});

/* ---------- Cài app và cập nhật ---------- */
const ios=/iPhone|iPad|iPod/.test(navigator.userAgent)||(navigator.platform==='MacIntel'&&navigator.maxTouchPoints>1);
const installed=matchMedia('(display-mode: standalone)').matches||navigator.standalone===true;
let prompt=null;
const canInstall=()=>!installed&&(prompt||ios);
addEventListener('beforeinstallprompt',e=>{e.preventDefault();prompt=e;$('install').hidden=installed});
addEventListener('appinstalled',()=>{prompt=null;$('install').hidden=true});
async function installApp(){
  if(prompt){const p=prompt;prompt=null;p.prompt();await p.userChoice;return}
  dialog('Cài app trên iPhone, iPad','<ol><li>Mở trang này bằng <b>Safari</b>.</li><li>Bấm nút <b>Chia sẻ</b>.</li><li>Chọn <b>Thêm vào MH chính</b>, rồi bấm <b>Thêm</b>.</li></ol>'+btn('close','Đã hiểu','primary full'));
}
if('serviceWorker' in navigator){
  const had=!!navigator.serviceWorker.controller;let reloading=false;
  navigator.serviceWorker.addEventListener('controllerchange',()=>{if(had&&!reloading){reloading=true;location.reload()}});
  navigator.serviceWorker.register('sw.js').then(reg=>{
    const offer=()=>{if(reg.waiting&&navigator.serviceWorker.controller)notice('Đã có bản mới.',{text:'Cập nhật',run:()=>{if(!busy)reg.waiting?.postMessage('update')}})};
    // Lỡ thông báo thì nhắc lại: khi mở lại app, và mỗi 10 phút với máy để mở cả ngày. Không chen ngang lúc đang thu tiền.
    const remind=()=>{if(document.hidden||busy||$('modal').open||$('confirm').open||!$('toast').hidden)return;if(reg.waiting)offer();else reg.update().catch(()=>{})};
    document.addEventListener('visibilitychange',()=>setTimeout(remind,1500));setInterval(remind,600000);
    offer();reg.addEventListener('updatefound',()=>{const w=reg.installing;w?.addEventListener('statechange',()=>{if(w.state==='installed')offer()})});
  }).catch(()=>{});
}
navigator.storage?.persist?.().catch(()=>{});

/* ---------- Khởi động ---------- */
$('settings').innerHTML=icon(5);$('settings').dataset.act='settings';$('logout').dataset.act='closing';$('sync').dataset.act='showQueue';$('install').dataset.act='install';
$('install').hidden=!canInstall();
$('keys').innerHTML=[1,2,3,4,5,6,7,8,9,null,0,'del'].map(n=>n===null?'<span></span>':btn('key',n==='del'?'Xóa':n,'',n)).join('');
dots();lockHint();
{
  const saved=load('state');
  if(auth&&saved&&Date.now()+auth.offset<auth.expires)start(saved,true);
  else{if(auth){auth=null;store('auth',null)}if(!API_URL)$('pinError').textContent='App chưa được nối với máy chủ.'}
}
