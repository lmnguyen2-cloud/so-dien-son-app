/* ===== SDS CORE: check cước trên trang otpsms (dùng chung cho Trạm và app Android) ===== */
(function(){
if(window.SDSCore)return;
var num=function(s){var d=String(s||'').replace(/[^\d]/g,'');return d?parseInt(d,10):0};
function form(){var tb=document.getElementById('CodeBill');if(!tb)return null;return{tb:tb,f:tb.form||tb.closest('form')}}
function serverSelect(){var x=form();if(!x||!x.f)return null;var ss=[].slice.call(x.f.querySelectorAll('select'));
  return ss.filter(function(s){return /server|máy chủ|sv/i.test(s.name+' '+s.id+' '+[].map.call(s.options,function(o){return o.textContent}).join(' '))})[0]||ss[0]||null}
function servers(){var s=serverSelect();if(!s)return[];return[].map.call(s.options,function(o){return{v:o.value,t:o.textContent.trim()}}).filter(function(o){return o.v!==''})}
function kind(r){if(r.rem==null)return'err';if(/lỗi|không|sai|error|fail/i.test(r.st)&&!/thành công/i.test(r.st))return'err';return r.rem>0?'ok':'zero'}
function parse(html,batch){var doc=new DOMParser().parseFromString(html,'text/html'),o={};
  doc.querySelectorAll('tr').forEach(function(tr){var c=[].map.call(tr.querySelectorAll('td'),function(td){return td.textContent.replace(/\s+/g,' ').trim()});if(c.length<3)return;
    var code=null;for(var i=0;i<c.length;i++){var m=c[i].toUpperCase().match(/\b[A-Z]{2}\d{8,14}\b/);if(m){code=m[0];break}}if(!code)return;
    var ci=-1;for(var j=0;j<c.length;j++)if(c[j].toUpperCase().indexOf(code)>=0){ci=j;break}
    var tx=c.filter(function(t,j){return j!==ci&&j<4&&/[A-Za-zÀ-ỹ]{2}/.test(t)&&!/thành công|lỗi|không|đã thanh toán|chưa/i.test(t)});
    o[code]={code:code,rem:c[4]!=null?num(c[4]):0,st:c[5]!=null?c[5]:c[c.length-1],name:tx[0]||'',addr:tx[1]||''}});
  var txt=doc.body?doc.body.textContent:'';
  return{rows:batch.map(function(c){return o[c]||{code:c,rem:null,st:'Không có kết quả'}}),poor:Object.keys(o).length===0&&/không đủ số dư|số dư không đủ|insufficient/i.test(txt)}}
async function post(batch,server){var x=form();var url=(x.f&&x.f.getAttribute('action'))||'/electric/CheckBill';
  x.tb.value=batch.join('\n');var fd=x.f?new FormData(x.f):new FormData();if(!x.f)fd.append('CodeBill',x.tb.value);
  var s=serverSelect();if(s&&server!=null)fd.set(s.name,server);
  var r=await fetch(url,{method:'POST',body:fd,credentials:'include'});
  if(/account\/login/i.test(r.url))throw new Error('LOGIN');
  return parse(await r.text(),batch)}
/* codes: mảng mã đủ (hoặc {codes, workers}); opt:{server, fallback:true, workers:1, onProgress(text, partial)} → Promise<{rows, stop}>
   workers > 1: chạy song song nhiều đợt 23 mã cùng lúc (nhanh hơn khi check vài nghìn mã) */
async function run(codes,opt){opt=opt||{};if(codes&&!Array.isArray(codes)){opt.workers=codes.workers||opt.workers;codes=codes.codes||[]}
  if(!form())return{rows:[],stop:'Trang otpsms đang mở ('+location.pathname+') không có ô nhập mã để check. Mở trang Điện → Kiểm tra trên otpsms rồi thử lại.'};var sv=servers().map(function(o){return o.v});var cur=opt.server!=null&&opt.server!==''?opt.server:(sv[0]!=null?sv[0]:null);
  var batches=[];for(var i=0;i<codes.length;i+=23)batches.push(codes.slice(i,i+23));
  var res=new Array(batches.length),stop='',next=0,doneN=0,t0=Date.now(),W=Math.max(1,Math.min(8,+opt.workers||1));
  function prog(extra){if(!opt.onProgress)return;var n=Math.min(doneN*23,codes.length),el=(Date.now()-t0)/1000,eta=doneN?Math.round(el/doneN*(batches.length-doneN)):0;
    opt.onProgress('Đang check '+n+' / '+codes.length+(extra||'')+(W>1?' · '+W+' luồng':'')+(eta>5?' · còn khoảng '+(eta>=90?Math.round(eta/60)+' phút':eta+' giây'):'')+'…',[].concat.apply([],res.filter(Boolean)))}
  async function one(bi){var b=batches[bi],tries=[cur].concat(opt.fallback===false?[]:sv.filter(function(v){return v!==cur})),got=null;
    for(var k=0;k<tries.length;k++){if(stop)return;
      if(k===0)prog(tries[k]!=null?' · server '+label(tries[k]):'');
      try{var r=await post(b,tries[k]);
        if(r.poor){stop='Số dư otpsms không đủ — nạp thêm rồi check lại.';got=r.rows;break}
        var bad=r.rows.filter(function(x){return kind(x)=='err'}).length;
        r.rows.forEach(function(x){x.server=label(tries[k])});
        if(bad<b.length||k==tries.length-1){got=r.rows;if(k>0)cur=tries[k];break}
      }catch(e){if(e.message=='LOGIN'){stop='Hết phiên đăng nhập otpsms — đăng nhập lại rồi check tiếp.';return}
        if(k==tries.length-1)got=b.map(function(c){return{code:c,rem:null,st:'Lỗi mạng / server'}})}
      await new Promise(function(ok){setTimeout(ok,500)})}
    res[bi]=got;doneN++}
  async function worker(){while(!stop&&next<batches.length){var bi=next++;await one(bi);await new Promise(function(ok){setTimeout(ok,W>1?150:400)})}}
  var ws=[];for(var w=0;w<W;w++)ws.push(worker());await Promise.all(ws);
  var out=[];res.forEach(function(r){if(r)out=out.concat(r)});
  return{rows:out,stop:stop}}
function label(v){var o=servers().filter(function(x){return x.v==v})[0];return o?o.t:String(v)}
window.SDSCore={ready:function(){return!!form()},servers:servers,run:run,kind:kind};
})();
