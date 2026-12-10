const fs=require('fs');const env=require(require('path').join(__dirname,'mock'))();
const src=fs.readFileSync(require('path').join(__dirname,'Code.gs'),'utf8');
const f=new Function(...Object.keys(env).filter(k=>!['rows','props'].includes(k)),src+';return {adminSave,adminInfo,agentInfo,agentTake,agentDone,agentReturn,agentFinish,agentCheck,agentCheckView,doGet,adminRelease,expire_,cfg_,res_,saveRes_};');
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
