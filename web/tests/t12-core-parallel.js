// Test SDSCore.run song song: trang otpsms giả, mỗi request chậm 300ms; kiểm tra đúng thứ tự, đủ mã, nhanh hơn
const {chromium}=require('playwright');const fs=require('fs');const path=require('path');
(async()=>{const b=await chromium.launch();const p=await b.newPage();let live=0,peak=0,n=0;
await p.route('**/*',async r=>{const u=r.request().url();
  if(r.request().method()==='POST'){live++;peak=Math.max(peak,live);n++;const body=r.request().postData()||'';const codes=(decodeURIComponent(body).match(/PB\d{11}/g)||[]);
    await new Promise(ok=>setTimeout(ok,300));live--;
    return r.fulfill({contentType:'text/html',body:'<table>'+codes.map(c=>`<tr><td>1</td><td>${c}</td><td>Nguyễn Văn A</td><td>12 Lê Lợi, P.1</td><td>${+c.slice(-3)*1000}</td><td>Thành công</td></tr>`).join('')+'</table>'})}
  return r.fulfill({contentType:'text/html',body:'<form action="/electric/CheckBill" method="post"><textarea id="CodeBill" name="CodeBill"></textarea><select name="Server"><option value="1">SV1</option><option value="2">SV2</option></select></form>'})});
await p.goto('https://otpsms.test/Electric');await p.addScriptTag({content:fs.readFileSync(path.join(__dirname,'..','core.js'),'utf8')});
const codes=Array.from({length:230},(_,i)=>'PB2005'+String(1000000+i).padStart(7,'0'));
for(const w of [1,4]){peak=0;n=0;const t0=Date.now();const R=await p.evaluate(([c,w])=>SDSCore.run({codes:c,workers:w},{server:'1'}),[codes,w]);
  const ok=R.rows.length===codes.length&&R.rows.every((r,i)=>r.code===codes[i]&&r.rem===+r.code.slice(-3)*1000&&r.name==='Nguyễn Văn A'&&r.addr==='12 Lê Lợi, P.1');
  console.log(`workers=${w}: ${Date.now()-t0}ms, requests ${n}, song song tối đa ${peak}, đúng thứ tự & đủ mã: ${ok}`)}
await b.close()})();
