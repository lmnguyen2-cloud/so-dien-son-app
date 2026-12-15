/* ===== Trạm check Kho đơn (chạy trong trang otpsms, ghép sau core.js) =====
   Bookmarklet do trang Kho đơn tạo cho từng đại lý/CTV: thay "__KHO_URL__" và "__KHO_PIN__".
   Cứ 8 giây hỏi máy chủ có yêu cầu check của MÌNH không → chạy SDSCore tại trang otpsms đã đăng nhập → gửi kết quả về. */
(function(){
var URL0="__KHO_URL__",PIN="__KHO_PIN__",busy=false,ON=true,box,st,tm;
if(window.__khoStn){window.__khoStn.show();return}
function sleep(ms){return new Promise(function(ok){setTimeout(ok,ms)})}
function ui(){box=document.createElement('div');
  box.style.cssText='position:fixed;right:10px;bottom:10px;z-index:2147483647;width:270px;background:#0f7a55;color:#fff;font:13px/1.4 system-ui,sans-serif;border-radius:10px;padding:10px 12px;box-shadow:0 4px 18px rgba(0,0,0,.35)';
  box.innerHTML='<div style="font-weight:700;margin-bottom:4px">⚡ Trạm Kho đơn <span data-n style="font-weight:400"></span></div><div data-s>Đang kết nối…</div>'
   +'<div style="margin-top:6px;font-size:11px;opacity:.85">Để tab này mở. Quay lại Kho đơn bấm "Check cước".</div>'
   +'<div style="margin-top:6px"><button data-x style="background:#fff;color:#0f7a55;border:0;border-radius:6px;padding:4px 10px;font-weight:600">Dừng trạm</button></div>';
  document.body.appendChild(box);st=box.querySelector('[data-s]');
  box.querySelector('[data-x]').onclick=function(){ON=false;clearInterval(tm);say('⏹ Đã dừng trạm. Bấm lại dấu trang để bật.');box.style.background='#6b7280';window.__khoStn=null}}
function say(t,warn){if(!st)return;st.textContent=t;box.style.background=warn?'#b45309':'#0f7a55'}
async function api(fn,args){var r=await fetch(URL0+'?q='+encodeURIComponent(JSON.stringify({fn:fn,args:args})),{redirect:'follow'});
  var j=await r.json();if(!j.ok)throw new Error(j.err||'Lỗi');return j.r}
async function job(r){
  say('Đang check '+r.codes.length+' mã…');
  var R;try{
    if(!window.SDSCore||!SDSCore.ready())R={rows:[],stop:'Trang otpsms này chưa có ô dán mã — mở trang Điện → Kiểm tra rồi bấm lại dấu trang.'};
    else R=await SDSCore.run(r.codes,{server:'',fallback:true,onProgress:function(t){say(t)}});
  }catch(e){R={rows:[],stop:'Lỗi: '+e.message}}
  var got={},rows=[];(R.rows||[]).forEach(function(o){got[o.code]=1;rows.push([o.code,o.rem,String(o.st||'').slice(0,24)])});
  r.codes.forEach(function(c){if(!got[c])rows.push([c,null,String(R.stop||'Không có kết quả').slice(0,40)])});
  for(var k=0;k<4;k++){try{await api('agentStationPush',[PIN,r.id,rows]);say(R.stop?'⚠ '+R.stop:'✓ Đã gửi kết quả '+rows.length+' mã',!!R.stop);return}catch(e){await sleep(2500)}}
  say('⚠ Không gửi được kết quả — kiểm tra mạng, trạm sẽ thử lại.',true)}
async function tick(){if(!ON||busy)return;busy=true;
  try{var r=await api('agentStationPull',[PIN]);
    if(r.bell)bellStart(r.bell);
    var n=box.querySelector('[data-n]');if(r.name)n.textContent='· '+r.name;
    if(r.id)await job(r);else if(!r.busy&&/^(🟢|Đang kết nối|⚠ Không|⏹)/.test(st.textContent))say('🟢 Trạm đang mở — chờ yêu cầu check…')}
  catch(e){say('⚠ '+(e.message||'Không kết nối được Kho đơn'),true)}
  busy=false}
/* ===== Chuông: hỏi Supabase cho nhanh, có việc mới gọi Apps Script ===== */
var BELL=null,bellId=0,bellTm=null,bellBad=0;
async function bellPoll(){
  if(!ON||!BELL)return;
  try{
    var u=BELL.url+'/rest/v1/kho_bell?select=id&kind=eq.check&token=eq.'+encodeURIComponent(BELL.token)
         +(bellId?'&id=gt.'+bellId:'&order=id.desc&limit=1');
    var r=await fetch(u,{headers:{apikey:BELL.key}});
    if(!r.ok)throw new Error('bell '+r.status);
    var a=await r.json();bellBad=0;
    if(a.length){var mx=a.reduce(function(m,x){return x.id>m?x.id:m},0);
      var first=!bellId;bellId=mx;if(!first)tick();}       // lần đầu chỉ ghi mốc, không chạy
  }catch(e){ if(++bellBad>=5){BELL=null;clearInterval(bellTm);bellTm=null;say('Chuông lỗi — quay về nhịp cũ 8 giây.',true);} }
}
function bellStart(b){
  if(!b||!b.url||!b.key||!b.token||bellTm)return;
  BELL=b;bellId=0;bellPoll();bellTm=setInterval(bellPoll,2000);
  clearInterval(tm);tm=setInterval(tick,60000);           // vẫn giữ nhịp chậm làm lưới an toàn
}
window.__khoStn={show:function(){box&&(box.style.display='block')}};
ui();tick();tm=setInterval(tick,8000);
})();
