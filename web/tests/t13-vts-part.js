// Test t13: Lọc đơn lấy mã đang ở sheet đại lý con (VTS) → tô cam + "A SON"; trả về kho → xóa; đóng thiếu → bank phần đã đóng + tách dòng
const {chromium}=require('playwright');const path=require('path');
(async()=>{const b=await chromium.launch();const p=await b.newPage({viewport:{width:400,height:900}});const errs=[];p.on('pageerror',e=>errs.push(e.message));
await p.addInitScript(()=>{
 const SUBID='1vkT2xGPE4vPmOuDB2v9f1oegDVBQbPZ8CABJs5TH6W4';
 const D={X:{title:'Hoa Don T12.2026',T:{Sheet1:[['TRI 2.12.26','PB11070000012',500000,'','','','','',''],['TRI 2.12.26','PB11070000023',450000,'','','','','',''],['TRI 2.12.26','PB11070000034',600000,'','','','','',''],['TRI 2.12.26','PB11070000045',700000,'','','','','',''],['','',"=SUM(C1:C4)",'','','','=SUM(G1:G4)','','']]}},
  [SUBID]:{title:'ĐIỆN A SƠN VTS',T:{'Lay Don o day':[['Ma KH','SỐTIỀN','check cước','',''],[],['TRI 2.12.26'],['PB11070000012','500.000','500.000',''],['PB11070000023','450.000','450.000',''],['PB11070000034','600.000','600.000',''],['PB11070000045','700.000','700.000','PHUC']]}}};
 window.__D=D;window.__fmt=[];const ci=c=>c.charCodeAt(0)-65;
 function rng(r){let q=r;try{q=decodeURIComponent(r)}catch(e){}const m=q.match(/'(.+)'!([A-Z])(\d+)(?::([A-Z])(\d*))?/);return{tab:m[1],c0:ci(m[2]),r0:+m[3],c1:m[4]?ci(m[4]):ci(m[2]),r1:m[5]?+m[5]:null}}
 window.Native={isDark:()=>false,copy:t=>{window.__c=t},shareZalo:t=>{window.__z=t},saveFile:n=>{},askServers:()=>{},googleAuth:()=>setTimeout(()=>window.__gAuth({token:'T'}),5),
  // check: 12 → 0 (đã làm), 23 → còn 150.000 (đóng thiếu), 34 → còn nguyên (chưa làm)
  check:(cj)=>{let c=JSON.parse(cj);if(!Array.isArray(c))c=c.codes;setTimeout(()=>window.__sdsDone({rows:c.map(x=>({code:x,rem:x.endsWith('12')?0:x.endsWith('23')?150000:x.endsWith('34')?600000:0,st:'ok'})),stop:''}),20)},
  http:(id,m,url,body)=>{let out={};const B=body?JSON.parse(body):null;const did=(url.match(/spreadsheets\/([^/?:]+)/)||[])[1];const doc=D[did];const T=doc.T;
   const set=(rg,vals)=>{const R=rng(rg);T[R.tab]=T[R.tab]||[];vals.forEach((vr,i)=>vr.forEach((v,j)=>{const row=T[R.tab][R.r0-1+i]||(T[R.tab][R.r0-1+i]=[]);row[R.c0+j]=v}))};
   if(/\?fields=/.test(url))out={properties:{title:doc.title},sheets:Object.keys(T).map((t,i)=>({properties:{sheetId:i,title:t}}))};
   else if(/:append/.test(url)){const tab=decodeURIComponent(url.match(/values\/(.+):append/)[1]).match(/'(.+)'/)[1];T[tab]=T[tab]||[];B.values.forEach(v=>T[tab].push(v))}
   else if(/values:batchUpdate/.test(url))B.data.forEach(d=>set(d.range,d.values));
   else if(/:batchUpdate/.test(url))B.requests.forEach(q=>{const tabs=Object.keys(T);if(q.addSheet)T[q.addSheet.properties.title]=[];if(q.insertDimension){const r=q.insertDimension.range;for(let i=r.startIndex;i<r.endIndex;i++)T[tabs[r.sheetId]].splice(i,0,[])}
     if(q.repeatCell&&q.repeatCell.cell.userEnteredFormat)window.__fmt.push([did===SUBID?'sub':'so',q.repeatCell.range.startRowIndex,JSON.stringify(q.repeatCell.cell.userEnteredFormat.backgroundColor||null)])});
   else if(/\/values\//.test(url)){const R=rng(url.match(/values\/([^?]+)/)[1]);const rows=(T[R.tab]||[]).slice(R.r0-1);out={values:rows.map(r=>{const o=[];for(let j=R.c0;j<=R.c1;j++){let x=(r||[])[j];if(x==null)x='';if(!/FORMULA/.test(url)&&typeof x=='string'&&x.startsWith('='))x=0;o.push(x)}return o})}}
   setTimeout(()=>window.__gHttp({id,status:200,body:JSON.stringify(out)}),3)}};
 localStorage.setItem('sds_gsheet',JSON.stringify({id:'X',name:'Hoa Don T12.2026'}));});
await p.goto('file://'+path.join(__dirname,'..','so-dien-son.html'));
const N=s=>p.$eval(s,e=>e.innerText.replace(/\n/g,' | '));
await p.click('#t-loc');await p.click('#f-load');await p.waitForTimeout(400);
console.log('SUBM:',JSON.stringify(await p.evaluate(()=>SUBM)),'| kho',JSON.stringify(await p.evaluate(()=>basePool().map(r=>r.code.slice(-2)))));
await p.fill('#f-name','HT');await p.fill('#f-target','2.000.000');await p.click('#f-k button[data-k=""]');await p.click('#f-go');await p.waitForTimeout(50);
console.log('pick:',await N('#f-tbl'));
await p.click('#f-nhap');await p.click('#f-nhap');await p.waitForTimeout(500);console.log('nháp:',await N('#f-note'));
const sub=()=>p.evaluate(()=>JSON.stringify(window.__D['1vkT2xGPE4vPmOuDB2v9f1oegDVBQbPZ8CABJs5TH6W4'].T['Lay Don o day'].slice(3).map(r=>[r[0].slice(-2),r[1],r[3]||''])));
console.log('sub sau nháp:',await sub(),'| tô:',JSON.stringify(await p.evaluate(()=>window.__fmt.filter(f=>f[0]==='sub'))));
// bank: lấy nháp → check → 12 đã làm, 23 đóng thiếu, 34 chưa làm
await p.click('#t-bank');await p.fill('#bs-name','HT');await p.fill('#b-rate','2');await p.click('#bs-nhap');await p.waitForTimeout(300);
await p.click('#bs-check');await p.waitForTimeout(300);console.log('check:',JSON.stringify(await p.$eval('#b-in',e=>e.value)),'|',await N('#bs-note'));
await p.click('#bs-back');await p.click('#bs-back');await p.waitForTimeout(400);console.log('trả về:',await N('#bs-note'));console.log('sub sau trả:',await sub());
await p.click('#bs-settle');await p.click('#bs-settle');await p.waitForTimeout(600);console.log('chốt:',await N('#bs-note'));
console.log('sổ:',JSON.stringify(await p.evaluate(()=>window.__D.X.T.Sheet1.map(r=>[(r[1]||'').slice(-2),r[2],r[3]||'',r[4]||'',r[7]||'']))));
console.log('sub cuối:',await sub());console.log('bank msg:',JSON.stringify(await p.evaluate(()=>window.__z)));
await p.click('#t-loc');await p.fill('#m-in','PB11070054306 1.504.639\nPB11070039020 274.385\nPB11070000045 700.000\nPB11070054306 1.504.639');await p.dispatchEvent('#m-in','input');
console.log('m-sum:',await N('#m-sum'),'| lô',await p.$eval('#m-lot',e=>e.value));
await p.fill('#m-lot','TRI 3.12.26');await p.dispatchEvent('#m-lot','input');await p.click('#m-sub');console.log(await N('#m-note'));await p.click('#m-sub');await p.waitForTimeout(400);console.log('m-sub:',await N('#m-note'));
console.log('sub tail:',await p.evaluate(()=>JSON.stringify(window.__D['1vkT2xGPE4vPmOuDB2v9f1oegDVBQbPZ8CABJs5TH6W4'].T['Lay Don o day'].slice(-4))));
await p.click('#m-pick');console.log('pick:',await N('#m-note'),'|',await N('#f-tbl'));
if(process.env.SHOT){await p.$eval('#m-in',e=>e.scrollIntoView());await p.screenshot({path:process.env.SHOT})}
console.log('errs',errs);await b.close()})();
