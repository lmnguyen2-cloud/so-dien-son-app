// Test t15: Trạm check cho Kho đơn (chkPull/chkPush giả) + Bank khách "Lấy đơn báo xong (Kho đơn)" (cột J "KD xong")
const {chromium}=require('playwright');const path=require('path');
(async()=>{const b=await chromium.launch();const p=await b.newPage({viewport:{width:400,height:900}});const errs=[];p.on('pageerror',e=>errs.push(e.message));
await p.addInitScript(()=>{
 const T={Sheet1:[['KHA 8.12.26','PB11070000041',200000,'MINGDUY','','','','','TD 1%','KD xong 10/12 08:00'],['KHA 8.12.26','PB11070000052',450000,'MINGDUY','','','','','TD 1,2%',''],['KHA 8.12.26','PB11070000063',800000,'MINGDUY','','','','','TD 1,3%','KD xong 10/12 08:05'],['','','=SUM(C1:C3)']]};
 const ci=c=>c.charCodeAt(0)-65;function rng(r){let q=r;try{q=decodeURIComponent(r)}catch(e){}const m=q.match(/'(.+)'!([A-Z])(\d+)(?::([A-Z])(\d*))?/);return{tab:m[1],c0:ci(m[2]),r0:+m[3],c1:m[4]?ci(m[4]):ci(m[2])}}
 window.__kd={pulls:0,push:null,keep:null};
 window.Native={isDark:()=>false,copy:()=>{},askServers:()=>{},keepOn:o=>window.__kd.keep=o,googleAuth:()=>setTimeout(()=>window.__gAuth({token:'T'}),5),
  check:(cj)=>{const c=JSON.parse(cj);window.__kd.checked=c;setTimeout(()=>window.__sdsDone({rows:c.map(x=>({code:x,rem:x.endsWith('1')?0:150000,st:''}))}),50)},
  http:(id,m,url,body)=>{let out={};
   if(url.includes('?q=')){const q=JSON.parse(decodeURIComponent(url.split('?q=')[1]));window.__kd.last=q;
     if(q.a==='ping')out={ok:true};else if(q.a==='chkPull'){window.__kd.pulls++;out={ok:true,reqs:window.__kd.pulls===1?[{id:'r1',a:'MINGDUY',codes:['PB11070000041','PB11070000052']}]:[]}}else if(q.a==='chkPush'){window.__kd.push=q;out={ok:true,n:q.rows.length}}
   }else if(/\?fields=properties/.test(url))out={properties:{title:'Hoa don T12 2026'},sheets:Object.keys(T).map((t,i)=>({properties:{sheetId:i,title:t}}))};
   else if(/\/values\//.test(url)){const R=rng(url.match(/values\/([^?]+)/)[1]);const rows=(T[R.tab]||[]).slice(R.r0-1);out={values:rows.map(r=>{const o=[];for(let j=R.c0;j<=R.c1;j++){let x=r[j];if(x==null)x='';if(typeof x=='string'&&x.startsWith('='))x=0;o.push(x)}return o})}}
   setTimeout(()=>window.__gHttp({id,status:200,body:JSON.stringify(out)}),3)}};
 localStorage.setItem('sds_gsheet',JSON.stringify({id:'X',name:'Hoa don T12 2026'}));});
await p.goto('file://'+path.join(__dirname,'..','so-dien-son.html'));
const N=s=>p.$eval(s,e=>e.innerText.replace(/\n/g,' | '));
await p.click('#t-more');await p.click('#t-chk');
await p.click('#kd-on');console.log('no key:',await N('#kd-note'));
await p.fill('#kd-key','abc');await p.click('#kd-on');await p.waitForTimeout(600);
console.log('on:',await N('#kd-note'),'| btn',await N('#kd-on'),'| keep',await p.evaluate(()=>window.__kd.keep));
console.log('checked:',JSON.stringify(await p.evaluate(()=>window.__kd.checked)),'push:',JSON.stringify(await p.evaluate(()=>window.__kd.push&&[window.__kd.push.id,window.__kd.push.key,window.__kd.push.rows])));
console.log('log:',await N('#kd-log'));
await p.click('#kd-on');console.log('off:',await N('#kd-note'),'| keep',await p.evaluate(()=>window.__kd.keep));
await p.click('#t-bank');await p.fill('#bs-name','mingduy');await p.click('#bs-kd');await p.waitForTimeout(300);
console.log('bank kd:',await N('#bs-note'));console.log('b-in:',JSON.stringify(await p.$eval('#b-in',e=>e.value)));
await p.click('#bs-load');await p.waitForTimeout(300);console.log('bank all n:',await p.$eval('#b-in',e=>e.value.split('\n').length));
console.log('errs',errs);await b.close()})();
