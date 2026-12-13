const fs=require('fs');const env=require(require('path').join(__dirname,'mock'))();
const src=fs.readFileSync(require('path').join(__dirname,'Code.gs'),'utf8');
const f=new Function(...Object.keys(env).filter(k=>!['rows','props'].includes(k)),src+';return {adminSave,adminDelete,adminInfo,agentInfo,agentTake,agentDone,agentReturn,agentFinish,agentCheck,agentCheckView,agentStationPull,agentStationPush,agentCtvSave,agentOwnSave,agentUndoDone,adminLock,adminUnlock,doGet,adminRelease,expire_,cfg_,res_,saveRes_};');
const S=f(...Object.keys(env).filter(k=>!['rows','props'].includes(k)).map(k=>env[k]));
const KEY='doi-ma-quan-ly';
console.log(S.adminSave(KEY,{sheet:'https://docs.google.com/spreadsheets/d/1fvuQYbjy_IAXPupJg8Ss6RTfRZZbIgGQY8js3q4kEJI/edit',hold:60,open:true,agents:[{name:'Phúc',d:'phuc',pin:'1234',rate:'2',limit:'5.000.000'},{name:'Đức Venus',d:'Đức Venus',pin:'5678',rate:'1,2'}]}).cfg.agents);
let v=S.agentInfo('1234');console.log('stock',v.stock.n,v.stock.sum,v.rate);
v=S.agentTake('1234',{target:2000000,k:3,ty:'VTS'});console.log('td/vts',v.td,v.vts,'I',env.rows.filter(r=>r[3]==='PHUC').map(r=>r[8]).join('|'),'p',v.mine.map(x=>x.p).join(','));console.log('take',v.picked,v.mine.map(x=>[x.code,x.amount,x.s]));
try{S.agentTake('1234',{target:4000000,k:0})}catch(e){console.log('limit err:',e.message)}
v=S.agentTake('5678',{target:3000000,k:0});console.log('duc',v.mine.length,v.mine.reduce((t,x)=>t+x.amount,0));
console.log('D col',env.rows.filter(r=>r[3]==='PHUC'||r[3]==='DUCVENUS').map(r=>r[1].slice(-5)+':'+r[3]).join(' '));
v=S.agentDone('1234',[v.picked?null:null].filter(Boolean));
let a=S.agentInfo('1234');S.agentDone('1234',[a.mine[0].code]);S.agentReturn('1234',[a.mine[1].code]);a=S.agentInfo('1234');console.log('after',a.mine.map(x=>x.code.slice(-5)+':'+x.s));
// expire
const r=JSON.parse(env.props.res);Object.values(r).forEach(x=>x.t-=2*3600000);env.props.res=JSON.stringify(r);
a=S.agentInfo('5678');console.log('after expire duc',a.mine.length,'D duc left',env.rows.filter(r=>r[3]==='DUCVENUS').length,'phuc done kept',env.rows.filter(r=>r[3]==='PHUC').length);
try{S.agentInfo('0000')}catch(e){console.log('pin err:',e.message)}
console.log(S.adminInfo(KEY).res.length);
console.log('orphan I',env.rows.filter(r=>r[8]&&!r[3]).length)
// % theo mệnh giá: DUCVENUS dưới 400k 1%, từ 400k 1,2%, từ 700k 1,3% (cùng Thời gian = 1 bộ); dòng cũ hơn bị bỏ
env.bang.push(['01/12/2026 08:00','DUCVENUS',2,2,''],['09/12/2026 08:00','DUCVENUS',1,1,0],['09/12/2026 08:00','DUCVENUS',1.2,1.2,400000],['09/12/2026 08:00','DUCVENUS',1.3,1.3,700000]);
{ S.adminRelease&&0; const rows0=env.rows.filter(r=>r[3]==='DUCVENUS').length;
  const t=S.agentInfo('5678');console.log('tiers',JSON.stringify(t.tiers));
  const v2=S.agentTake('5678',{target:1500000,k:3,ty:'TD',min:300000,max:900000});
  const got=env.rows.filter(r=>v2.picked.includes(r[1])).map(r=>[r[2],r[8]]);console.log('tier I',JSON.stringify(got));
  const bad=got.filter(([a,i])=>i!==(a<400000?'TD 1%':a<700000?'TD 1,2%':'TD 1,3%'));console.log(bad.length?'TIER FAIL':'TIER OK'); }
// khóa mức nhận đơn: Đức Venus chỉ thấy/lấy đơn 400k–700k
{ const c=S.cfg_();c.agents=c.agents.map(a=>a.pin==='5678'?Object.assign({},a,{min:'400k',max:'700.000'}):a);S.adminSave(KEY,c);
  const a=S.agentInfo('5678');const v3=S.agentTake('5678',{target:1200000,k:0});const got=env.rows.filter(r=>v3.picked.includes(r[1])).map(r=>r[2]);
  console.log('band',a.min,a.max,'stock',a.stock.n,'picked',got.join(','),got.every(x=>x>=400000&&x<=700000)&&a.min===400000&&a.max===700000?'BAND OK':'BAND FAIL'); }

// xong phần đã chọn, trả phần còn lại + cột J "KD xong"
{ const c=S.cfg_();c.agents=c.agents.map(a=>a.pin==='5678'?Object.assign({},a,{min:'',max:''}):a);S.adminSave(KEY,c);
  const v=S.agentTake('5678',{target:2500000,k:0});const held=v.mine.filter(x=>x.s==='hold').map(x=>x.code);const keep=held.slice(0,2);
  const f=S.agentFinish('5678',keep);const now=f.mine.filter(x=>x.s==='hold').length;
  const J=env.rows.filter(r=>keep.includes(r[1])).map(r=>r[9]);const back=env.rows.filter(r=>held.slice(2).includes(r[1])&&r[3]).length;
  console.log('finish',held.length,'kept',keep.length,'returned',f.returned,'hold left',now,'J',J.join('|'),'D left on returned',back, now===0&&f.returned===held.length-2&&J.every(x=>/^KD xong /.test(x))&&back===0?'FIN OK':'FIN FAIL');
  // trạm check
  const q=x=>JSON.parse(S.doGet({parameter:{q:JSON.stringify(x)}}).t);
  let cv=S.agentCheck('5678',keep);console.log('check wait',JSON.stringify(cv.res),cv.on);
  let bad=q({a:'chkPull',key:'sai'});const p1=q({a:'chkPull',key:KEY});console.log('pull',bad.ok,p1.ok,p1.reqs.length,p1.reqs[0].codes.length);
  try{S.agentCheck('5678',keep);console.log('dup FAIL')}catch(e){console.log('dup ok:',e.message)}
  q({a:'chkPush',key:KEY,id:p1.reqs[0].id,rows:[{code:keep[0],rem:0,st:'Đã thanh toán'},{code:keep[1],rem:123000,st:'Chưa thanh toán'},{code:'PB11079999999',rem:0}]});
  cv=S.agentCheckView('5678');console.log('result',JSON.stringify(cv.res),cv.on,cv.pend, cv.res[keep[0]].rem===0&&cv.res[keep[1]].rem===123000&&cv.on&&!cv.pend?'CHK OK':'CHK FAIL'); }
// trạm riêng của đại lý trên web (bookmarklet otpsms)
{ const q=x=>JSON.parse(S.doGet({parameter:{q:JSON.stringify(x)}}).t);
  const held=S.agentInfo('5678').mine.filter(x=>x.s==='hold').map(x=>x.code);let ok=true;
  const mk=()=>{if(held.length<2)S.agentTake('5678',{target:3000000,k:0});return S.agentInfo('5678').mine.filter(x=>x.s==='hold').map(x=>x.code)};
  const hs=mk(); ok=ok&&hs.length>0; const two=hs.slice(0,2);
  S.agentCheck('5678',two);
  const bad=(()=>{try{S.agentStationPull('0000');return false}catch(e){return true}})();
  const sv=S.agentStationPull('5678'); const p0=q({a:'chkPull',key:KEY}); ok=ok&&bad&&sv.id&&sv.codes.length===two.length&&p0.reqs.length===0;
  console.log('station pull',bad,p0.reqs.length,JSON.stringify(sv));
  const again=S.agentStationPull('5678');ok=ok&&!again.id;
  const wrong=S.agentStationPush('1234',sv.id,[[two[0],0,'x']]);console.log('push wrong pin → gone?',JSON.stringify(wrong));ok=ok&&wrong.gone===true;
  const pu=S.agentStationPush('5678',sv.id,[[two[0],0,'Đã thanh toán'],{code:two[1],rem:77000,st:'Chưa thanh toán'},['PB11079999999',0,'x']]);
  const cv=S.agentCheckView('5678');console.log('station result',JSON.stringify(cv.res[two[0]]),JSON.stringify(cv.res[two[1]]),cv.own,cv.on,cv.pend,pu.n);
  ok=ok&&pu.n===2&&cv.res[two[0]].rem===0&&cv.res[two[1]].rem===77000&&cv.own&&cv.on&&!cv.pend;
  // trạm của anh không cướp yêu cầu khi trạm riêng đang mở
  S.agentCheck('5678',two);const p1=q({a:'chkPull',key:KEY});ok=ok&&p1.reqs.length===0;const sv2=S.agentStationPull('5678');ok=ok&&!!sv2.id;S.agentStationPush('5678',sv2.id,[]);
  console.log('own-station',ok?'STN OK':'STN FAIL'); }
// lấy trộn: DUCVENUS 200k–700k, dưới 400k 1% · từ 400k 1,2%; mỗi mức có đơn thì phải đủ loại trăm nghìn
{ env.bang.push(['10/12/2026 09:00','DUCVENUS',1,1,0],['10/12/2026 09:00','DUCVENUS',1.2,1.2,400000]);
  const c=S.cfg_();c.agents=c.agents.map(a=>a.pin==='5678'?Object.assign({},a,{min:'200k',max:'700k',mix:true}):a);S.adminSave(KEY,c);
  const L=env.rows[0][0];[210000,250000,320000,380000,650000].forEach((m,i)=>env.rows.splice(env.rows.length-1,0,[L,'PB1107009'+String(i).padStart(4,'0'),m,'','','','','']));
  const back=()=>{const a=S.agentInfo('5678');S.agentReturn('5678',a.mine.filter(x=>x.s==='hold').map(x=>x.code));};back();
  const info=S.agentInfo('5678');console.log('mixTxt',info.mix,info.mixTxt);
  const G=x=>Math.floor(x/1e5),B=x=>x<400000?0:1;
  const have={};env.rows.forEach(r=>{if(/^PB/.test(String(r[1]))&&+r[2]>=200000&&+r[2]<=700000&&!r[3]&&!r[7]){(have[B(+r[2])]=have[B(+r[2])]||new Set()).add(G(+r[2]))}});
  let ok=true;
  [3000000,1600000,900000,690000,450000].forEach(T=>{back();const v=S.agentTake('5678',{target:T,ty:'TD'});const am=env.rows.filter(r=>v.picked.includes(r[1])).map(r=>+r[2]).sort((a,b)=>a-b);
    const by={};am.forEach(a=>(by[B(a)]=by[B(a)]||new Set()).add(G(a)));const full=Object.keys(by).every(b=>by[b].size===have[b].size);
    const sum=am.reduce((t,a)=>t+a,0);console.log('mix',T,am.map(a=>Math.round(a/1e3)+'k').join(' '),'sum',sum,full?'đủ loại':'thiếu loại');
    const lowest=Object.keys(by).length===1&&[...by[Object.keys(by)[0]]].sort().every((g,i,arr)=>[...have[Object.keys(by)[0]]].sort()[i]===g);
    if(sum>T||!am.length||!(full||lowest))ok=false;});
  back();const v=S.agentTake('5678',{target:690000,min:600000,max:700000});const am=env.rows.filter(r=>v.picked.includes(r[1])).map(r=>+r[2]);
  console.log('cherry 6xx try',am.join(','));if(am.length===1&&am[0]>=600000)ok=false;
  [[3000000,5],[3000000,10],[1600000,3],[2000000,1],[800000,2]].forEach(([T,k])=>{back();let v;try{v=S.agentTake('5678',{target:T,k})}catch(e){console.log('mix k',k,T,'không có bộ');return}const am=env.rows.filter(r=>v.picked.includes(r[1])).map(r=>+r[2]).sort((a,b)=>a-b);
    const by={};am.forEach(a=>(by[B(a)]=by[B(a)]||new Set()).add(G(a)));const full=Object.keys(by).every(b=>by[b].size===have[b].size);
    console.log('mix k',k,T,am.map(a=>Math.round(a/1e3)+'k').join(' '),full?'đủ loại':'thiếu loại');if(am.length&&am.length!==k)ok=false;if(k>=5&&!full)ok=false;});
  console.log(ok?'MIX OK':'MIX FAIL');back(); }
// CTV dưới đại lý: PHUC được tạo CTV; CTV chỉ thấy % của Phúc đặt; cột D = PHUC, cột K = CTV tên
{ let ok=true;const ex=(f,re)=>{try{f();return false}catch(e){return re.test(e.message)}};
  const c=S.cfg_();c.agents=c.agents.map(a=>a.pin==='1234'?Object.assign({},a,{sub:true,limit:0}):Object.assign({},a,{sub:false}));S.adminSave(KEY,c);
  if(!ex(()=>S.agentCtvSave('5678',[{name:'X',pin:'1111'}]),/không được tạo CTV/))ok=false;
  if(!ex(()=>S.agentCtvSave('1234',[{name:'Lan',pin:'5678'}]),/đã có người dùng/))ok=false;
  if(!ex(()=>S.agentCtvSave('1234',[{name:'Lan',pin:'12'}]),/4–8 chữ số/))ok=false;
  let p=S.agentCtvSave('1234',[{name:'Lan',pin:'7777',td:'0,8',vts:'1,5',max:'1tr'},{name:'Mai',pin:'8888',td:'1',vts:'2',on:true}]);
  console.log('ctv saved',p.ctvs.map(t=>t.name+':'+t.pin+':'+t.td+'/'+t.vts+':'+t.max).join(' '));
  let v=S.agentInfo('7777');console.log('ctv view',v.name,v.ctv,v.parent,v.td,v.vts,JSON.stringify(v.tiers),'max',v.max);
  if(!v.ctv||v.td!==0.8||v.vts!==1.5||v.max!==1000000)ok=false;
  v=S.agentTake('7777',{target:2000000,ty:'TD'});const got=v.mine.filter(x=>v.picked.includes(x.code));
  const rows=env.rows.filter(r=>v.picked.includes(r[1]));console.log('ctv take',got.map(x=>x.code.slice(-5)+' '+x.amount+' p='+x.p).join(', '),'| D',[...new Set(rows.map(r=>r[3]))],'K',[...new Set(rows.map(r=>r[10]))],'I',[...new Set(rows.map(r=>r[8]))]);
  if(!got.length||got.some(x=>x.p!==0.8||x.amount>1000000)||rows.some(r=>r[3]!=='PHUC'||r[10]!=='CTV Lan'))ok=false;
  const pv=S.agentInfo('1234');console.log('parent mine has ctv?',pv.mine.some(x=>v.picked.includes(x.code)),'ctvOrders',pv.ctvOrders.map(x=>x.ctv+':'+x.s+':'+x.pc).join(','));
  if(pv.mine.some(x=>v.picked.includes(x.code))||pv.ctvOrders.length!==got.length)ok=false;
  const m=S.agentInfo('8888');if(m.mine.length)ok=false;
  S.agentDone('7777',[got[0].code]);if(got.length>1){S.agentReturn('7777',[got[1].code]);const rr=env.rows.find(r=>r[1]===got[1].code);if(rr[3]||rr[10])ok=false;}
  const pv2=S.agentInfo('1234');console.log('after done',pv2.ctvOrders.map(x=>x.code.slice(-5)+':'+x.s).join(','));
  if(!pv2.ctvOrders.some(x=>x.code===got[0].code&&x.s==='done'))ok=false;
  // chủ kho tắt CTV cho Phúc → PIN CTV không vào được
  const c2=S.cfg_();c2.agents=c2.agents.map(a=>Object.assign({},a,{sub:false}));S.adminSave(KEY,c2);if(!ex(()=>S.agentInfo('7777'),/PIN/))ok=false;
  if(!ex(()=>S.adminSave(KEY,Object.assign({},c2,{agents:c2.agents.concat([{name:'Z',d:'Z',pin:'7777'}])})),/trùng PIN một CTV/))ok=false;
  console.log(ok?'CTV OK':'CTV FAIL'); }
// Kho riêng của đại lý có CTV: ưu tiên kho anh, thiếu lấy kho riêng; đơn kho riêng ghi sheet riêng; giờ giữ riêng CTV
{ let ok=true;const ex=(f,re)=>{try{f();return false}catch(e){return re.test(e.message)}};
  const c=S.cfg_();c.agents=c.agents.map(a=>a.pin==='1234'?Object.assign({},a,{sub:true,limit:0,min:0,max:0}):a);S.adminSave(KEY,c);
  S.agentCtvSave('1234',[{name:'Lan',pin:'7777',td:'0,8',vts:'1,5',hold:'240'}]);
  const sonCode=env.rows.find(r=>/^PB/.test(String(r[1])))[1];
  const own=env.addBook('OWNID1234567890123456789',[['NGUYET 11.12','PB11070099001',300000,'','','','','',''],['NGUYET 11.12','PB11070099002',450000,'','','','','',''],['NGUYET 11.12',sonCode,500000,'','','','','',''],['NGUYET 11.12','PB11070099003',800000,'','','','','','']]);
  if(!ex(()=>S.agentOwnSave('7777','x'),/không được gắn/))ok=false;
  if(!ex(()=>S.agentOwnSave('1234','abc'),/Không mở được/))ok=false;
  let pv=S.agentOwnSave('1234','https://docs.google.com/spreadsheets/d/OWNID1234567890123456789/edit');
  console.log('own stock',JSON.stringify(pv.stock.own),'link ok',!!pv.ownLink);if(!pv.stock.own||pv.stock.own.n!==3)ok=false;   // mã trùng sổ anh bị bỏ
  const sonSum=pv.stock.sum-pv.stock.own.sum;
  let v=S.agentTake('7777',{target:sonSum+700000,ty:'TD'});const got=v.mine.filter(x=>v.picked.includes(x.code));
  const og=got.filter(x=>x.src==='o'),sg=got.filter(x=>x.src!=='o');
  console.log('take son',sg.length,'own',og.map(x=>x.code.slice(-3)+':'+x.amount).join(','),'h',got[0].h,og[0]&&og[0].h);
  if(!og.length||!sg.length||sg.some(x=>x.h!==60)||og.some(x=>x.h!==240))ok=false;   // kho anh: giờ chung 60', kho riêng: 240'
  const orow=own.rows.find(r=>r[1]===og[0].code);console.log('own sheet row',orow.slice(1,11).join('|'));if(orow[3]!=='Lan'||orow[10]!=='CTV Lan'||!/TD 0,8%/.test(orow[8]))ok=false;
  if(env.rows.some(r=>r[1]===og[0].code))ok=false;
  S.agentDone('7777',[og[0].code]);if(!/^KD xong/.test(own.rows.find(r=>r[1]===og[0].code)[9]))ok=false;
  if(og[1]){S.agentReturn('7777',[og[1].code]);const rr=own.rows.find(r=>r[1]===og[1].code);if(rr[3]||rr[10]||rr[8])ok=false;}
  pv=S.agentInfo('1234');console.log('parent ctvOrders',pv.ctvOrders.map(x=>x.code.slice(-3)+':'+(x.src||'k')+':'+x.s).join(' '));
  if(!pv.ctvOrders.some(x=>x.src==='o'&&x.s==='done'))ok=false;
  const ad=S.adminInfo(KEY);if(ad.res.some(x=>x.src==='o'))ok=false;
  // hết giờ giữ kho riêng → trả về sheet riêng
  const r=S.res_();Object.keys(r).forEach(k=>{if(r[k].src==='o'&&r[k].s==='hold')r[k].t-=300*60000});S.saveRes_(r);S.agentInfo('7777');
  if(own.rows.some(x=>x[3]==='Lan'&&!x[9]))ok=false;
  console.log('dbg',ad.res.some(x=>x.src==='o'),own.rows.filter(x=>x[3]).map(x=>x[1].slice(-3)+':'+x[3]+':'+x[9]).join(' '));console.log(ok?'OWN OK':'OWN FAIL'); }
// xóa đại lý
{ const c=S.cfg_(); const add=Object.assign({},c,{agents:c.agents.concat([{name:'Tam',d:'TAM',pin:'9911',rate:'1'}])}); S.adminSave(KEY,add);
  let r1='',r2='',gone=false; try{S.adminDelete('sai','TAM')}catch(e){r1=e.message}
  // đại lý đang giữ đơn thì không xóa
  const rr=S.res_();const save0=JSON.stringify(rr);rr['PB11079990001']={a:'DUCVENUS',s:'hold',amount:300000,t:Date.now()};S.saveRes_(rr);const held=true; try{S.adminDelete(KEY,'DUCVENUS')}catch(e){r2=e.message}
  const rr2=S.res_();delete rr2['PB11079990001'];S.saveRes_(rr2);const d=S.adminDelete(KEY,'tam'); gone=!d.cfg.agents.some(a=>a.d==='TAM'); let again=''; try{S.adminDelete(KEY,'TAM')}catch(e){again=e.message}
  console.log('del',r1,'|',r2,'|',gone,'|',again, held&&r1&&/đang giữ/.test(r2)&&gone&&again?'DEL OK':'DEL FAIL'); }
// % theo ngày lô + mệnh giá, giờ giữ riêng từng đại lý
{ const c=S.cfg_();c.agents=c.agents.map(a=>a.pin==='5678'?Object.assign({},a,{min:'',max:'',mix:false,hold:45}):a);S.adminSave(KEY,c);
  const L='TUNG 14.11.26';[250000,260000,450000,470000].forEach((m,i)=>env.rows.splice(env.rows.length-1,0,[L,'PB1107008'+String(i).padStart(4,'0'),m,'','','','','']));
  const L2='TUNG 15.11.26';env.rows.splice(env.rows.length-1,0,[L2,'PB110700850001',300000,'','','','','']);
  env.bang.push(['10/12/2026 09:00','DUCVENUS',1,1,0]);
  const nd=new Date(),TK=nd.getDate()+'/'+(nd.getMonth()+1);env.ngay[0][1]=String(nd.getDate());env.ngay[0][2]='1/1';
  env.ngay.push(['DUCVENUS','1,10%','','','']); env.ngay[1][1]='1,1; 400k 1,4/1,6 900k 1,6/1,8; 2tr';
  const v=S.agentTake('5678',{target:1430000,k:0,ty:'TD'});
  const got=env.rows.filter(r=>v.picked.includes(r[1])).map(r=>[r[0],r[2],r[8]]);console.log('day',JSON.stringify(got));
  const okDay=got.length>0&&got.every(g=>g[1]>=400000?g[2]==='TD 1,4%':g[2]==='TD 1,1%');
  const oldFirst=got.some(g=>g[0]==='TUNG 14.11.26')&&!got.some(g=>g[0]==='TUNG 15.11.26');console.log('oldFirst',oldFirst);
  const rs=S.res_();const hh=v.picked.map(k=>rs[k].h);const days=S.agentInfo('5678').days;
  console.log('hold',JSON.stringify(hh),JSON.stringify(S.agentInfo('5678').hold),JSON.stringify(days));
  console.log('DAY',okDay&&hh.every(x=>x===45)&&S.agentInfo('5678').hold===45&&S.agentInfo('5678').tiers.length===3&&S.agentInfo('5678').td===1.1&&days.length===0&&oldFirst?'DAY OK':'DAY FAIL'); }
// anh check ở app Sổ → Hết cước hiện cho đại lý
{ const v=S.agentTake('5678',{target:600000,k:0,ty:'TD'});const code=v.picked[0];
  const r1=S.doGet({parameter:{q:JSON.stringify({a:'chkNote',key:KEY,rows:[{code:code,rem:0},{code:'PB99999999999',rem:0}]})}});
  const o=JSON.parse(r1.t);const x=S.agentInfo('5678').chk.res[code];
  const r2=S.doGet({parameter:{q:JSON.stringify({a:'chkNote',key:'sai',rows:[{code:code,rem:5}]})}});
  console.log('CKNOTE',o.ok&&o.n===1&&x&&x.rem===0&&x.st==='Hết cước'&&JSON.parse(r2.t).ok===false?'CKNOTE OK':'CKNOTE FAIL',JSON.stringify(o),JSON.stringify(x)); }

// HOÀN TÁC xong (≤10 phút) + KHÓA mã
{ ['PB11070070001','PB11070070002','PB11070070003','PB11070070004'].forEach((c,i)=>env.rows.push(['HUY 1.12.26',c,300000+i*1000,'','','','','']));
  const v=S.agentTake('5678',{target:600000,k:0,ty:'TD'});const code=v.picked[0];
  const d=S.agentDone('5678',[code]);const J1=env.rows.find(r=>r[1]===code)[9];
  const u=S.agentUndoDone('5678',[code]);const x=u.mine.find(y=>y.code===code),J2=env.rows.find(r=>r[1]===code)[9],D2=env.rows.find(r=>r[1]===code)[3];
  const ok1=/^KD xong/.test(J1)&&x&&x.s==='hold'&&J2===''&&D2==='DUCVENUS'&&u.undone===1&&u.undoMs===600000;
  // quá 10 phút
  S.agentDone('5678',[code]);const r=S.res_();r[code].t=Date.now()-11*60000;S.saveRes_(r);let e1='';try{S.agentUndoDone('5678',[code])}catch(e){e1=e.message}
  // anh Sơn đã lấy (cột D đổi) → không hoàn tác
  const r2=S.res_();r2[code].t=Date.now();S.saveRes_(r2);env.rows.find(q=>q[1]===code)[3]='KHACHX';let e2='';try{S.agentUndoDone('5678',[code])}catch(e){e2=e.message}
  console.log('UNDO',ok1&&/Quá 10 phút/.test(e1)&&/Anh Sơn đã lấy/.test(e2)?'UNDO OK':'UNDO FAIL',J1,'|',e1,'|',e2);
  // khóa mã
  const free=env.rows.filter(r=>/^PB/.test(r[1])&&+r[2]>0&&!r[3]&&!String(r[7]||'').trim()).slice(0,2);const c0=free[0][1],c1=free[1][1].slice(-5);
  const L=S.adminLock(KEY,[c0,c1,'12345678','KHACHX'.length?code:'' ]);
  const H=env.rows.filter(r=>/^KHOA /.test(String(r[7]||''))).map(r=>r[1]);const inStock=S.agentInfo('5678').stock.n;
  const U=S.adminUnlock(KEY,[c0]);const H2=env.rows.filter(r=>/^KHOA /.test(String(r[7]||''))).length;
  console.log('LOCK',L.lockOk.length===2&&H.length===2&&L.lockBad.length===2&&L.locked.length===2&&U.locked.length===1&&H2===1?'LOCK OK':'LOCK FAIL',JSON.stringify(L.lockBad)); }
