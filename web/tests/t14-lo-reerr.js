// Test t14: Nhận lô — nút Check lại mã lỗi chỉ check mã lỗi, gộp kết quả
const {chromium}=require('playwright');
(async()=>{const b=await chromium.launch();const p=await b.newPage({viewport:{width:400,height:900}});const errs=[];p.on('pageerror',e=>errs.push(e.message));
await p.addInitScript(()=>{window.__calls=[];window.Native={isDark:()=>false,copy:t=>{window.__c=t},paste:()=>'45881 .26481 .24471\n.24339 .26519',shareZalo:t=>{window.__z=t},saveFile:()=>{},askServers:()=>{},
 check:(cj)=>{const c=JSON.parse(cj);window.__calls.push(c.length);const first=window.__calls.length===1;
  setTimeout(()=>window.__sdsDone({rows:c.map((x,i)=>first&&(i===1||i===3)?{code:x,rem:null,st:'Lỗi mạng / server'}:{code:x,rem:x.endsWith('81')?0:400000+i,st:'Chờ xử lý'}),stop:''}),30)}}});
await p.goto('file://'+require('path').join(__dirname,'..','so-dien-son.html'));await p.click('#t-lo');
await p.click('#l-paste');await p.waitForTimeout(100);console.log('nút trước check hidden:',await p.$eval('#l-reerr',e=>e.hidden));
await p.click('#l-check');await p.waitForTimeout(200);console.log('sau check:',await p.$eval('#l-chknote',e=>e.innerText),'| nút:',await p.$eval('#l-reerr',e=>e.hidden?'(ẩn)':e.innerText));
await p.click('#l-reerr');await p.waitForTimeout(200);console.log('check lại:',await p.$eval('#l-chknote',e=>e.innerText),'| nút:',await p.$eval('#l-reerr',e=>e.hidden?'(ẩn)':e.innerText),'| số mã mỗi lần',JSON.stringify(await p.evaluate(()=>window.__calls)));
await p.click('#l-zmsg');console.log(await p.evaluate(()=>window.__z));
console.log('errs',errs);await b.close()})();
