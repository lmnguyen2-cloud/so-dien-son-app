// Test app điện thoại Kho Đơn: trang assets + Native.http giả gọi doGet thật (mock sổ)
const {chromium}=require('playwright');const fs=require('fs'),path=require('path');
const env=require('./mock')();const src=fs.readFileSync(path.join(__dirname,'Code.gs'),'utf8');
const ks=Object.keys(env).filter(k=>!['rows','props'].includes(k));
const S=new Function(...ks,src+';return {doGet,adminSave};')(...ks.map(k=>env[k]));
S.adminSave('doi-ma-quan-ly',{sheet:'https://docs.google.com/spreadsheets/d/1fvuQYbjy_IAXPupJg8Ss6RTfRZZbIgGQY8js3q4kEJI/edit',hold:60,open:true,agents:[{name:'Phúc',d:'phuc',pin:'1234'}]});
(async()=>{const b=await chromium.launch();const p=await b.newPage({viewport:{width:390,height:840}});const errs=[];p.on('pageerror',e=>errs.push(e.message));
await p.exposeFunction('__srv',url=>S.doGet({parameter:{q:decodeURIComponent(url.split('?q=')[1])}}).t);
await p.addInitScript(()=>{window.__copied='';window.Native={copy:t=>window.__copied=t,http:(id,url)=>window.__srv(url).then(t=>window.__httpDone(id,'200',t))}});
await p.goto('file://'+path.join(__dirname,'..','kho','src','main','assets','index.html'));
console.log('admin hidden:',await p.$eval('#to-admin',e=>getComputedStyle(e).display),'ver:',await p.$eval('.appver',e=>e.textContent));
await p.fill('#pin','9999');await p.keyboard.press('Enter');await p.click('#login').catch(()=>{});await p.waitForTimeout(300);
await p.fill('#pin','1234');await p.click('#login').catch(async()=>{await p.keyboard.press('Enter')});await p.waitForTimeout(400);
console.log('agent:',await p.$eval('#a-name',e=>e.textContent),await p.$eval('#a-stock',e=>e.innerText));
await p.fill('#t-target','2000000');await p.click('#t-k button[data-k="10"]');await p.click('#t-k button[data-k="0"]');await p.click('#t-go');await p.waitForTimeout(500);
console.log('take:',await p.$eval('#t-msg',e=>e.innerText),'rows',await p.$$eval('#m-tbl tr',a=>a.length-1));
await p.click('#m-copy');await p.waitForTimeout(100);console.log('copied lines',(await p.evaluate(()=>window.__copied)).split('\n').length);
await p.screenshot({path:'/tmp/claude-0/-home-claude/992f125e-aea2-5b81-9770-06b404fba358/scratchpad/kho-app.png'});
console.log('errs',errs);await b.close()})();
