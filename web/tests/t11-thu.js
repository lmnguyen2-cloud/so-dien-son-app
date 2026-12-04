// Test t11: Thu tại nhà (chuẩn bị kỳ) — Sheets giả + máy chủ Thu Điện chạy trong trang. Trước đó: Bank từ sổ, Đại lý từ sổ, Công nợ, Xong lô — với Google Sheets giả lập trong window.Native.http
const {chromium}=require('playwright');const path=require('path');
(async()=>{const b=await chromium.launch();const p=await b.newPage({viewport:{width:400,height:900}});const errs=[];p.on('pageerror',e=>errs.push(e.message));
await p.addInitScript(()=>{
 const p2=n=>String(n).padStart(2,'0'),d0=new Date(Date.now()-5*36e5),OLD=`HT ${p2(d0.getDate())}/${p2(d0.getMonth()+1)} ${p2(d0.getHours())}:${p2(d0.getMinutes())}`;
 const T={Sheet1:[['HUY 26.11.26','PB20050000012',300000,'HT'],['HUY 26.11.26','PB20050000019',500000,'KHA'],['HUY 27.11.26','PB20050000012',300000,''],['HUY 27.11.26','PB20050000021',400000,''],['KHA 26.11.26','PB11070000041',200000,'X'],['KHA 26.11.26','PB11070000052',350000,''],['','',"=SUM(C1:C6)",'']]};
 window.__T=T;const ci=c=>c.charCodeAt(0)-65;
 function rng(r){let q=r;try{q=decodeURIComponent(r)}catch(e){}const m=q.match(/'(.+)'!([A-Z])(\d+)(?::([A-Z])(\d*))?/);return{tab:m[1],c0:ci(m[2]),r0:+m[3],c1:m[4]?ci(m[4]):ci(m[2]),r1:m[5]?+m[5]:null}}
 function set(rg,vals){const R=rng(rg);T[R.tab]=T[R.tab]||[];vals.forEach((vr,i)=>vr.forEach((v,j)=>{const row=T[R.tab][R.r0-1+i]||(T[R.tab][R.r0-1+i]=[]);row[R.c0+j]=v}))}
 window.Native={isDark:()=>false,copy:t=>{window.__c=t},shareZalo:t=>{window.__z=t},saveFile:n=>{window.__saved=n},askServers:()=>{},googleAuth:()=>setTimeout(()=>window.__gAuth({token:'T'}),5),
  check:(cj)=>{let c=JSON.parse(cj);if(!Array.isArray(c))c=c.codes;window.__fo=window.__fo||new Set(['PB20050000019']);setTimeout(()=>window.__sdsDone({rows:c.map(x=>window.__fo.delete(x)?{code:x,rem:null,st:'Lỗi mạng / server'}:({code:x,rem:x.endsWith('2')?150000:(x.endsWith('9')?333000:0),st:'ok'})),stop:''}),20)},
  http:(id,m,url,body)=>{let out={};const B=body?JSON.parse(body):null;
   if(/\?fields=properties/.test(url))out={properties:{title:'Hoa Don T11.2026'},sheets:Object.keys(T).map((t,i)=>({properties:{sheetId:i,title:t}}))};
   else if(/:append/.test(url)){const tab=decodeURIComponent(url.match(/values\/(.+):append/)[1]).match(/'(.+)'/)[1];T[tab]=T[tab]||[];B.values.forEach(v=>T[tab].push(v))}
   else if(/values:batchUpdate/.test(url))B.data.forEach(d=>set(d.range,d.values));
   else if(/:batchUpdate/.test(url))B.requests.forEach(q=>{if(q.addSheet)T[q.addSheet.properties.title]=[];if(q.insertDimension){const r=q.insertDimension.range;for(let i=r.startIndex;i<r.endIndex;i++)T.Sheet1.splice(i,0,[])}});
   else if(/\/values\//.test(url)){const R=rng(url.match(/values\/([^?]+)/)[1]);const rows=(T[R.tab]||[]).slice(R.r0-1);out={values:rows.map(r=>{const o=[];for(let j=R.c0;j<=R.c1;j++){let x=r[j];if(x==null)x='';if(!/FORMULA/.test(url)&&typeof x=='string'&&x.startsWith('='))x=0;o.push(x)}return o})}}
   setTimeout(()=>window.__gHttp({id,status:200,body:JSON.stringify(out)}),3)}};
 localStorage.setItem('sds_gsheet',JSON.stringify({id:'X',name:'Hoa Don T11.2026'}));});
const fs=require('fs');const TD=path.join(__dirname,'..','..','thu-dien');
await p.addInitScript({content:fs.readFileSync(path.join(TD,'mock.js'),'utf8')+`;(function(){const env=makeEnv();const ks=Object.keys(env).filter(k=>!['props','books'].includes(k));
 const G=new Function(...ks,${JSON.stringify(fs.readFileSync(path.join(TD,'Code.gs'),'utf8'))}+';return {doPost,MA_QUAN_LY}')(...ks.map(k=>env[k]));
 window.__thuEnv=env;window.__thu=b=>JSON.parse(G.doPost({postData:{contents:JSON.stringify(b)}}).t);window.__KEY=G.MA_QUAN_LY;
 const h0=window.Native.http;window.Native.http=(id,m,url,body,tok)=>{if(url.includes('?q=')){window.__thuTok=tok;const q=JSON.parse(decodeURIComponent(url.split('?q=')[1]));setTimeout(()=>window.__gHttp({id,status:200,body:JSON.stringify(window.__thu(q))}),5);return}return h0(id,m,url,body,tok)}})();`});
await p.goto('file://'+path.join(__dirname,'..','so-dien-son.html'));
const N=s=>p.$eval(s,e=>e.innerText.replace(/\n/g,' | '));
await p.click('#t-more');await p.click('#t-thu');
await p.fill('#th-key',await p.evaluate(()=>window.__KEY));await p.dispatchEvent('#th-key','change');await p.fill('#th-ky','12/2026');await p.dispatchEvent('#th-ky','change');
await p.click('#th-src');await p.waitForTimeout(200);console.log('src:',await N('#th-note'),'|',await N('#th-chips'));
await p.click('#th-add');await p.click('#th-add');await p.waitForTimeout(30);
await p.fill('#th-ag tr[data-i="0"] input[data-f=phone]','0909 111 222');await p.dispatchEvent('#th-ag tr[data-i="0"] input[data-f=phone]','change');
console.log('ag:',JSON.stringify(await p.evaluate(()=>TH.ag.map(a=>[a.name,a.src,a.phone,a.pin.length]))));
await p.click('#th-save');await p.click('#th-save');await p.waitForTimeout(200);console.log('save:',await N('#th-note'));
await p.click('#th-chips button[data-s=KHA]');console.log('chips:',await N('#th-chips'));
await p.click('#th-go');await p.waitForTimeout(400);console.log('go:',await N('#th-note'));console.log('sum:',await N('#th-sum'));
const pin=await p.evaluate(()=>TH.ag[0].pin);console.log('agent view:',JSON.stringify(await p.evaluate(pin=>{const v=window.__thu({a:'login',pin});return [v.agent.name,v.ky,v.rows.map(r=>r.code.slice(-2)+':'+r.amount)]},pin)));
await p.click('#th-chips button[data-s=HUY]');await p.click('#th-go');await p.waitForTimeout(400);console.log('go2:',await N('#th-note'));console.log('huy view:',JSON.stringify(await p.evaluate(pin=>window.__thu({a:'login',pin}).rows.map(r=>r.code.slice(-2)+':'+r.amount),pin)));
console.log('reerr btn:',await p.$eval('#th-reerr',e=>e.hidden?'(ẩn)':e.innerText));await p.click('#th-reerr');await p.waitForTimeout(400);console.log('reerr:',await N('#th-note'),'| btn',await p.$eval('#th-reerr',e=>e.hidden?'(ẩn)':e.innerText));console.log('huy after:',JSON.stringify(await p.evaluate(pin=>window.__thu({a:'login',pin}).rows.map(r=>r.code.slice(-2)+':'+r.amount),pin)));
await p.click('#th-fbox summary');await p.fill('#th-fsrc','');await p.setInputFiles('#th-file',{name:'Huy khach.csv',mimeType:'text/csv',buffer:Buffer.from('STT,Mã KH,Tên KH\n1,PB20050000052,Nguyễn Văn A\n2,PB20050000019,Trần Thị B\n3,PB20050000012,Lê C\n')});await p.waitForTimeout(200);
console.log('file:',await N('#th-note'),'|',await N('#th-chips'));
await p.click('#th-go');await p.waitForTimeout(500);console.log('go3:',await N('#th-note'));
console.log('huy names:',JSON.stringify(await p.evaluate(pin=>window.__thu({a:'login',pin}).rows.map(r=>r.code.slice(-2)+':'+r.amount+':'+r.name),pin)));
await p.click('#th-rbox summary');await p.fill('#th-res','1\tPB11070000052\t360.000\n2\tPB20050000099\t500.000\nPB20050000021 0 Đã thanh toán\nPB99990000001 200.000');
await p.click('#th-rpush');console.log('rpush1:',await N('#th-note'));await p.click('#th-rpush');await p.waitForTimeout(300);console.log('rpush2:',await N('#th-note'));
console.log('kha:',JSON.stringify(await p.evaluate(pin=>window.__thu({a:'login',pin}).rows.map(r=>r.code.slice(-2)+':'+r.amount),await p.evaluate(()=>TH.ag[1].pin))));
await p.evaluate(()=>{const so=window.__thuEnv.SpreadsheetApp.create('Hoa Don T12.2026');window.__thuEnv.books['SOxxxxxxxxxxxxxxxxxxxxxx1']=so;so.getSheets()[0].getRange(1,1,1,5).setValues([['HUY 3.12.26','PB20050000012',300000,'HT',0.02]])});
await p.fill('#th-so','https://docs.google.com/spreadsheets/d/SOxxxxxxxxxxxxxxxxxxxxxx1/edit');await p.dispatchEvent('#th-so','input');await p.click('#th-so-go');await p.waitForTimeout(300);console.log('so:',await N('#th-so-note'));
console.log('huy sau đối chiếu:',JSON.stringify(await p.evaluate(pin=>window.__thu({a:'login',pin}).rows.map(r=>r.code.slice(-2)+':'+r.amount+(r.paid?':PAID':'')),pin)));
await p.click('#th-tbox summary');let csv='Nguồn,Tuyến,Thứ tự,Mã KH,Tên KH,Địa chỉ\n';for(let i=0;i<160;i++)csv+=`HUY,${i<100?'Tuyến 1':''},${i<100?100-i:''},PB2005${String(1000000+i).slice(-7)},,${i===0?'Ấp 1':''}\n`;csv+='KHA,Tuyến A,,PB11070000052,Chị Năm,Chợ\n';
await p.setInputFiles('#th-tfile',{name:'tuyen.csv',mimeType:'text/csv',buffer:Buffer.from(csv)});await p.waitForTimeout(800);console.log('tuyến:',await N('#th-tnote'));
console.log('route view:',JSON.stringify(await p.evaluate(pin=>{const v=window.__thu({a:'login',pin:pin}).rows;return v.filter(r=>r.route).map(r=>r.code.slice(-3)+':'+r.route+':'+r.ord).slice(0,5)},await p.evaluate(()=>TH.ag[1].pin))));
// đại lý gửi lô → Nhận lô
await p.evaluate(()=>{const a=TH.ag[0],K=window.__KEY,v=window.__thu({a:'login',pin:a.pin});window.__thu({a:'push',key:K,src:a.src,ky:v.ky,rows:[['PB11070000901',150000],['PB11070000902',450000]]});
  ['PB11070000901','PB11070000902'].forEach(c=>window.__thu({a:'done',pin:a.pin,ky:v.ky,code:c}));window.__sendRes=window.__thu({a:'send',pin:a.pin,codes:['PB11070000901','PB11070000902']})});
console.log('send:',JSON.stringify(await p.evaluate(()=>window.__sendRes)));
await p.click('#t-lo');await p.click('#in-load');await p.waitForTimeout(300);console.log('inbox:',await N('#in-list'));
await p.click('#in-list button[data-in="0"]');await p.waitForTimeout(100);console.log('nạp:',await N('#l-chknote'),'|',await N('#l-stats'));
const before=await p.evaluate(()=>window.__T.Sheet1.length);await p.click('#l-ins');await p.click('#l-ins');await p.waitForTimeout(800);console.log('ghi:',await N('#l-chknote'));
console.log('sổ:',JSON.stringify(await p.evaluate(()=>window.__T.Sheet1.filter(r=>/^PB1107000090/.test(r[1]||'')).map(r=>[r[0],r[1],r[2],r[5]]))),'| inbox recv',JSON.stringify(await p.evaluate(()=>window.__thu({a:'inbox',key:window.__KEY}).lots.map(x=>[x.lot,!!x.recv]))));
console.log('token leaked to thu?',JSON.stringify(await p.evaluate(()=>window.__thuTok)));
console.log('errs',errs);await b.close()})();
