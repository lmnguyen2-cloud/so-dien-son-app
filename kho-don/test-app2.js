// Test app Kho Đơn: tự check cước (Native.check giả) + gửi Zalo tin bank
const {chromium}=require('playwright');const fs=require('fs'),path=require('path');
const env=require('./mock')();const src=fs.readFileSync(path.join(__dirname,'Code.gs'),'utf8');
const ks=Object.keys(env).filter(k=>!['rows','props'].includes(k));
const S=new Function(...ks,src+';return {doGet,adminSave};')(...ks.map(k=>env[k]));
S.adminSave('doi-ma-quan-ly',{sheet:'https://docs.google.com/spreadsheets/d/1fvuQYbjy_IAXPupJg8Ss6RTfRZZbIgGQY8js3q4kEJI/edit',hold:60,open:true,agents:[{name:'Phúc',d:'phuc',pin:'1234'}]});
(async()=>{const b=await chromium.launch();const p=await b.newPage({viewport:{width:390,height:900}});const errs=[];p.on('pageerror',e=>errs.push(e.message));
await p.exposeFunction('__srv',url=>S.doGet({parameter:{q:decodeURIComponent(url.split('?q=')[1])}}).t);
await p.addInitScript(()=>{window.__z=[];window.Native={copy:()=>{},shareZalo:t=>window.__z.push(t),http:(id,url)=>window.__srv(url).then(t=>window.__httpDone(id,'200',t)),
  check:cj=>{const c=JSON.parse(cj);setTimeout(()=>window.__sdsProgress('1/1'),20);setTimeout(()=>window.__sdsDone({rows:c.map((k,i)=>({code:k,rem:i?150000:0,st:''}))}),80)}}});
await p.goto('file://'+path.join(__dirname,'..','kho','src','main','assets','index.html'));
await p.fill('#pin','1234');await p.click('#go-login');await p.waitForTimeout(300);
console.log('chkst:',(await p.$eval('#m-chkst',e=>e.innerText)).slice(0,60));
await p.fill('#t-target','3000000');await p.click('#t-ty button[data-t="TD"]');await p.click('#t-go');await p.waitForTimeout(300);
await p.click('#m-chk');await p.waitForTimeout(300);console.log('cuoc:',await p.$$eval('#m-tbl td:nth-child(4)',a=>a.map(x=>x.innerText).filter(Boolean)),await p.$eval('#m-msg',e=>e.innerText));
await p.click('#m-zalo');console.log('zalo hold:\n'+(await p.evaluate(()=>window.__z[0])));
await p.click('#m-done');await p.click('#m-done');await p.waitForTimeout(300);
console.log('d-stats:',await p.$eval('#d-stats',e=>e.innerText.replace(/\n/g,' ')));await p.click('#d-zalo');console.log('zalo done:\n'+(await p.evaluate(()=>window.__z[1])));
console.log('errs',errs);await b.close()})();
