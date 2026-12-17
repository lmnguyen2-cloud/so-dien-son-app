// node thu-dien/test-ui.js — app đại lý với Native giả, máy chủ = Code.gs chạy trong trang (mock GAS)
const { chromium } = require('playwright'); const fs = require('fs'), path = require('path');
const D = __dirname, html = fs.readFileSync(path.join(D, 'app.html'), 'utf8'), code = fs.readFileSync(path.join(D, 'Code.gs'), 'utf8'), mock = fs.readFileSync(path.join(D, 'mock.js'), 'utf8');
(async () => {
  const b = await chromium.launch(), p = await b.newPage({ viewport: { width: 390, height: 844 } }); const errs = [];
  p.on('pageerror', e => errs.push(e.message));
  await p.addInitScript({ content: mock + `;(function(){const env=makeEnv();const ks=Object.keys(env).filter(k=>!['props','books'].includes(k));
    const G=new Function(...ks,${JSON.stringify(code)}+';return {doPost,MA_QUAN_LY}')(...ks.map(k=>env[k]));
    const call=b=>JSON.parse(G.doPost({postData:{contents:JSON.stringify(b)}}).t);
    call({a:'agentsSet',key:G.MA_QUAN_LY,agents:[{name:'Huy Phạm',src:'HUY',phone:'0909 123 456',pin:'1111'}]});
    call({a:'push',key:G.MA_QUAN_LY,src:'HUY',ky:'12/2026',rows:[['PB20050001234',452300],['PB20050005678',1005000],['PB20050009999',215000]]});
    window.__srv=call;window.__key=G.MA_QUAN_LY;window.__offline=false;window.__printed=[];
    window.Native={isApp:()=>true,toast(){},
      http(id,url){setTimeout(()=>{if(window.__offline){window.__httpDone(id,'0','');return}const q=decodeURIComponent(url.split('?q=')[1]);window.__httpDone(id,'200',JSON.stringify(call(JSON.parse(q))))},30)},
      printers(){setTimeout(()=>window.__printers(JSON.stringify([{name:'MTP-II',addr:'66:22:AA:BB:CC:01'},{name:'Tai nghe',addr:'11:22:33:44:55:66'}]),''),20)},
      print(addr,png,c){window.__printed.push({addr,len:png.length,c});setTimeout(()=>window.__printDone('1',''),30)},
      locate(){setTimeout(()=>window.__loc('10.2251','103.9601','8',''),20)},_al:{},_tr:{on:false,buf:0,last:'',sent:0},
      trackStart(u,p){window.Native._tr={on:true,buf:0,last:'10.22,103.96,9,'+Date.now(),sent:0};window.__trackArgs=[u,p];setTimeout(()=>window.__track('1',''),10)},trackStop(){window.Native._tr.on=false;setTimeout(()=>window.__track('0',''),10)},
      trackInfo(){return JSON.stringify(window.Native._tr)},schedule(id,w,t,x){window.Native._al[id]={w,t,x}},unschedule(id){delete window.Native._al[id]},alarms(){return JSON.stringify(window.Native._al)},open(u){window.__opened=u},openApp(pk){window.__app=pk;return window.__noVtp?'0':'1'},copy(t){window.__copied=t},saveFile(n,b,m,sh){window.__saved={n,b,m,sh}},takeCode(){return ''}};})();` });
  const tmp = path.join(require('os').tmpdir(), 'thu-test.html'); fs.writeFileSync(tmp, html.replace('__THU_URL__', 'https://x/exec')); await p.goto('file://' + tmp); console.log('init errs', errs, await p.evaluate(() => typeof window.Native));
  const T = s => p.$eval(s, e => e.innerText.replace(/\n+/g, ' | '));
  await p.fill('#pin', '9'); await p.click('#go'); await p.waitForTimeout(100); console.log('sai PIN:', await T('#login-msg'));
  await p.fill('#pin', '1111'); await p.click('#go'); await p.waitForTimeout(150);
  await p.click('#m-list'); console.log('main:', await T('#who'), '| kỳ', await T('#ky'), '|', await T('.stats'));
  console.log('list:', await T('#list'));
  await p.fill('#q', '5678'); await p.waitForTimeout(30); console.log('tìm:', await T('#list')); await p.fill('#q', '');
  await p.click('.item[data-c="PB20050001234"]'); await p.waitForTimeout(50);
  console.log('chi tiết:', await T('#d-amt'), '|', await T('#d-words'));
  await p.fill('#d-name', 'Nguyễn Văn A');
  await p.click('#d-print'); await p.waitForTimeout(50); console.log('in khi chưa chọn máy:', await T('#d-msg'));
  await p.click('#sh-item [data-close]'); await p.click('#open-set'); await p.waitForTimeout(80);
  console.log('máy in:', await p.$eval('#prn', e => [...e.options].map(o => o.text + (o.selected ? '*' : '')).join(' / ')), '|', await T('#set-msg'));
  await p.click('#prn-test'); await p.waitForTimeout(80); console.log('in thử:', await T('#set-msg'));
  if (process.env.SHOT) { await p.click('#sh-set [data-close]'); await p.click('.item[data-c="PB20050001234"]'); await p.fill('#d-name', 'Nguyễn Văn A'); await p.dispatchEvent('#d-name', 'input'); await p.waitForTimeout(50); await p.screenshot({ path: process.env.SHOT, fullPage: true }); await p.click('#sh-item [data-close]') } else await p.click('#sh-set [data-close]');
  await p.click('.item[data-c="PB20050001234"]'); await p.fill('#d-name', 'Nguyễn Văn A'); await p.click('#d-print'); await p.waitForTimeout(80); console.log('in:', await T('#d-msg'));
  await p.click('#d-done'); await p.waitForTimeout(100); console.log('đã thu:', await T('#d-state'));
  console.log('sheet:', JSON.stringify(await p.evaluate(() => window.__srv({ a: 'login', pin: '1111' }).rows.map(r => [r.code.slice(-4), r.name, r.done]))));
  await p.click('#sh-item [data-close]'); console.log('stats:', await T('.stats'));
  // mất mạng
  await p.evaluate(() => window.__offline = true);
  await p.click('.item[data-c="PB20050005678"]'); await p.click('#d-done'); await p.waitForTimeout(100); console.log('offline:', await T('#d-msg'));
  await p.click('#sh-item [data-close]'); console.log('queue:', await T('#queue-msg'));
  await p.evaluate(() => window.__offline = false); await p.click('#reload'); await p.waitForTimeout(200);
  console.log('sau khi có mạng:', await T('#queue-msg') || '(hết hàng chờ)', '| server', JSON.stringify(await p.evaluate(() => window.__srv({ a: 'login', pin: '1111' }).rows.filter(r => r.done).map(r => r.code.slice(-4)))));
  await p.click('#flt button[data-f=done]'); console.log('tab đã thu:', await T('#list'));
  console.log('printed:', JSON.stringify(await p.evaluate(() => window.__printed.map(x => [x.addr.slice(-2), x.c, x.len > 5000]))));
  // ca đi thu
  await p.click('#flt button[data-f=left]');console.log('bỏ ca:',await p.$('#shift')===null);
  // vị trí nhà + hẹn
  await p.click('.item[data-c="PB20050009999"]');await p.fill('#d-addr','12 Lê Lợi');await p.click('#d-loc');await p.waitForTimeout(150);console.log('loc:',await T('#d-msg'));
  await p.click('#d-nav');console.log('nav:',await p.evaluate(()=>window.__opened));
  await p.click('#d-apbox summary').catch(()=>{});await p.click('#d-quick button[data-d="1"]');await p.click('#d-appt');await p.waitForTimeout(150);console.log('appt:',await T('#d-msg'),'| alarms',JSON.stringify(await p.evaluate(()=>Object.keys(window.Native._al))));
  await p.click('#sh-item [data-close]');await p.click('#flt button[data-f=appt]');console.log('tab hẹn:',await T('#list'));
  await p.click('.item[data-c="PB20050009999"]');await p.click('#d-done');await p.waitForTimeout(150);console.log('done→alarm:',JSON.stringify(await p.evaluate(()=>Object.keys(window.Native._al))),'| server',JSON.stringify(await p.evaluate(()=>{const r=window.__srv({a:'login',pin:'1111'}).rows.find(x=>x.code.endsWith('9999'));return [r.geo,r.addr,r.appt,r.done]})));
  await p.click('#sh-item [data-close]');await p.click('#open-rep');await p.waitForTimeout(150);console.log('báo cáo:',await T('#sh-rep .stats'),'|',await T('#r-list'));
  await p.fill('#r-min','300000');await p.dispatchEvent('#r-min','change');console.log('lọc min:',await T('#r-f-n'),await T('#r-f'),'| ô',await p.$eval('#r-min',e=>e.value));
  await p.fill('#r-max','1000000');await p.dispatchEvent('#r-max','input');console.log('lọc max:',await T('#r-f-n'),await T('#r-f'));
  await p.fill('#r-max','');await p.dispatchEvent('#r-max','input');await p.fill('#r-q','van a');await p.dispatchEvent('#r-q','input');console.log('lọc tên:',await T('#r-f-n'));
  await p.fill('#r-q','');await p.dispatchEvent('#r-q','input');
  await p.click('#r-share');const sv=await p.evaluate(()=>window.__saved);console.log('xuất:',sv.n,sv.sh,await T('#r-msg'));require('fs').writeFileSync(process.env.XOUT||'/tmp/thu.xlsx',Buffer.from(sv.b,'base64'));
  await p.click('#r-quick button[data-q=all]');console.log('tất cả:',await T('#r-f-n'));
  await p.click('#r-list .vtb');await p.evaluate(()=>document.dispatchEvent(new Event('visibilitychange')));await p.waitForTimeout(400);console.log('bc vtp:',await T('#vtp-bar'));
  await p.click('#vtp-yes');await p.waitForTimeout(300);console.log('bc sau:',await T('#r-list'),'| bar',await p.$eval('#vtp-bar',e=>e.hidden));
  console.log('nút gửi:',await T('#r-send'));await p.click('#r-send');console.log('hỏi:',await T('#r-msg'));await p.click('#r-send');await p.waitForTimeout(200);console.log('gửi:',await T('#r-msg'),'| nút',await T('#r-send'),'| list',await T('#r-list'));
  if(process.env.SHOT2){await p.screenshot({path:process.env.SHOT2})}
  await p.click('#sh-rep [data-close]');
  console.log('ẩn paid:',JSON.stringify(await p.evaluate(async()=>{const h=Native.http;Native.http=(id,u)=>setTimeout(()=>window.__httpDone(id,'200',JSON.stringify({ok:true,ky:'12/2026',agent:V.agent,rows:[{code:'PB1',amount:0,paid:true},{code:'PB2',amount:5000}]})),5);const v=await call('login',{pin:'1111'});Native.http=h;V=v;render();return [v.rows.length,v.hiddenPaid,document.getElementById('paid-note').innerText]})));
  // đi tuyến
  await p.evaluate(()=>{const K=window.__key;window.__srv({a:'push',key:K,src:'HUY',ky:'12/2026',rows:[['PB20050000011',100000],['PB20050000012',200000],['PB20050000013',300000],['PB20050000014',400000]]});
    window.__srv({a:'setRoutes',key:K,src:'HUY',rows:[['PB20050000012','Tuyến 1',1,'Chị Hai','Ấp 1'],['PB20050000011','Tuyến 1',2,'Anh Ba','Ấp 2'],['PB20050000013','Tuyến 1',3,'',''],['PB20050000014','Tuyến 2',1,'','Ấp 9']]})});
  await p.click('#reload');await p.waitForTimeout(200);await p.click('#m-route');await p.waitForTimeout(50);console.log('tuyến:',await T('#rt-list'));
  await p.click('.route[data-t="Tuyến 1"]');await p.waitForTimeout(30);console.log('ds tuyến 1:',await T('#rt-card'));
  await p.click('#rt-card [data-rc="PB20050000011"]');await p.waitForTimeout(30);console.log('bấm nhà 2:',await T('#rt-card .ord'),await T('#rt-card .code'));console.log('nút lên:',await T('#rt-up'));await p.evaluate(()=>window.__back());console.log('back →',await T('#rt-up'),'| list',!!(await p.$('#rt-start')));await p.evaluate(()=>window.__back());console.log('back →',await p.$eval('#rt-pick',e=>e.hidden?'ẩn':'danh sách tuyến'));await p.click('.route[data-t="Tuyến 1"]');await p.click('#rt-start');await p.waitForTimeout(30);console.log('nhà 1:',await T('#rt-card'));
  await p.click('#rt-rev');await p.waitForTimeout(30);console.log('ngược:',await T('#rt-name'),await T('#rt-card .ord'),await T('#rt-card .code'),'|',await T('#rt-rev'));await p.click('#rt-rev');await p.waitForTimeout(30);console.log('xuôi:',await T('#rt-card .ord'),await T('#rt-card .code'));
  await p.click('#rt-print');await p.waitForTimeout(250);console.log('in→vị trí:',await T('#rt-msg'),'| server geo 12:',await p.evaluate(()=>window.__srv({a:'login',pin:'1111'}).rows.find(r=>r.code.endsWith('012')).geo));
  await p.evaluate(()=>{const v=window.__srv({a:'login',pin:'1111'});window.__srv({a:'setLoc',pin:'1111',ky:v.ky,code:'PB20050000014',lat:10.2252,lng:103.9602})});
  await p.click('#rt-done');await p.waitForTimeout(150);console.log('sau thu:',await T('#rt-prog'),'|',await T('#rt-card .ord'),await T('#rt-card .code'));
  await p.click('#reload');await p.waitForTimeout(200);await p.evaluate(()=>nearTick());await p.waitForTimeout(150);console.log('gần:',await T('#rt-near'));
  await p.click('#rt-near .near');await p.waitForTimeout(50);console.log('nhảy →',await T('#rt-name'),await T('#rt-card .ord'));
  await p.click('#rt-done');await p.waitForTimeout(150);console.log('thu nhà gần →',await T('#rt-name'),'|',await p.$eval('#rt-near',e=>e.hidden?'(ẩn)':e.innerText));
  await p.evaluate(()=>{for(let i=0;i<3&&RT;i++)window.__back()});await p.click('.route[data-t="Tuyến 1"]');await p.waitForTimeout(150);await p.click('#rt-start');await p.waitForTimeout(30);console.log('quay lại tuyến 1:',await p.$eval('.house .ord',e=>e.innerText),await p.$eval('.house .code',e=>e.innerText));
  await p.click('#rt-vtp');console.log('vtp:',JSON.stringify(await p.evaluate(()=>[window.__copied,window.__app])));
  await p.evaluate(()=>{Object.defineProperty(document,'hidden',{value:false,configurable:true});document.dispatchEvent(new Event('visibilitychange'))});await p.waitForTimeout(400);console.log('quay lại:',await T('#vtp-bar'));
  await p.click('#vtp-no');console.log('chưa trả → bar',await p.$eval('#vtp-bar',e=>e.hidden));
  await p.evaluate(()=>window.__noVtp=true);await p.click('#rt-vtp');console.log('chưa cài:',await T('#rt-msg'),await p.evaluate(()=>window.__opened));await p.evaluate(()=>window.__noVtp=false);
  await p.click('#rt-skip');await p.click('#rt-skbox .chips2 button');await p.waitForTimeout(200);console.log('không thu →',await T('#rt-card .code'),'|',await T('#rt-msg'));
  await p.evaluate(()=>{const v=window.__srv({a:'login',pin:'1111'});window.__srv({a:'undo',pin:'1111',ky:v.ky,code:v.rows.find(r=>r.skip).code})});await p.click('#reload');await p.waitForTimeout(200);
  await p.click('#rt-absent');await p.waitForTimeout(150);console.log('vắng →',await T('#rt-card .code'),'|',await T('#rt-msg'));
  await p.click('#rt-appt');await p.click('#rt-apbox button[data-d="1"]');await p.waitForTimeout(150);console.log('hẹn →',await T('#rt-card .ord'),await T('#rt-card .code'),'|',await T('#rt-msg'),'| alarms',JSON.stringify(await p.evaluate(()=>Object.keys(window.Native._al))));
  await p.click('#rt-done');await p.waitForTimeout(150);console.log('vòng 2 thu xong →',await T('#rt-card'));
  console.log('server:',JSON.stringify(await p.evaluate(()=>window.__srv({a:'login',pin:'1111'}).rows.filter(r=>r.route).map(r=>[r.code.slice(-2),r.done,r.absent||0,r.appt?1:0]))));
  if(process.env.SHOT3){await p.evaluate(()=>{for(let i=0;i<3&&RT;i++)window.__back()});await p.click('.route[data-t="Tuyến 2"]');await p.waitForTimeout(30);await p.screenshot({path:process.env.SHOT3})}
  await p.click('#m-list');await p.click('#flt button[data-f=all]').catch(()=>{});await p.waitForTimeout(30);console.log('ds tuyến:',(await p.$$eval('#list .rt-h',e=>e.map(x=>x.innerText.replace(/\n/g,' ')))).join(' / '));
  await p.click('#list .rt-go');await p.waitForTimeout(50);console.log('đi tuyến từ ds:',await T('#rt-name'),'| mode list hidden',await p.$eval('#v-list',e=>e.hidden));await p.click('#m-list');
  await p.click('#m-list');await p.click('#flt button[data-f=all]').catch(()=>{});await p.evaluate(()=>{const K=window.__key;window.__srv({a:'push',key:K,src:'HUY',ky:'12/2026',rows:[['PB20050000077',77000]]})});await p.click('#reload');await p.waitForTimeout(200);
  await p.click('.item[data-c="PB20050000077"]');await p.click('#d-vtp');await p.click('#sh-item [data-close]');
  await p.evaluate(()=>document.dispatchEvent(new Event('visibilitychange')));await p.waitForTimeout(400);console.log('ds quay lại:',await T('#vtp-bar'));
  await p.click('#vtp-yes');await p.waitForTimeout(200);console.log('ds đã trả:',JSON.stringify(await p.evaluate(()=>window.__srv({a:'login',pin:'1111'}).rows.find(r=>r.code.endsWith('077')).done)),'| bar',await p.$eval('#vtp-bar',e=>e.hidden));
  await p.evaluate(()=>window.__srv({a:'push',key:window.__key,src:'HUY',ky:'11/2026',rows:[['PB20050000555',330000,'Lê C','5 Trần Phú'],['PB20050000556',120000]]}));
  await p.click('#reload');await p.waitForTimeout(500);console.log('nợ kỳ trước nút:',await p.$eval('#prev-btn',e=>e.hidden?'ẨN':e.innerText.replace(/\n+/g,' | ')));
  await p.click('#prev-btn');await p.waitForTimeout(150);console.log('nợ kỳ trước ds:',await T('#pv-list'));
  await p.click('[data-pv="PB20050000555"]');await p.waitForTimeout(150);console.log('sau Đã thu:',await T('#pv-sub'),'|',await T('#pv-list'));
  await p.click('[data-pv="PB20050000555"]');await p.waitForTimeout(150);console.log('sau Hoàn tác:',await T('#pv-sub'));
  console.log('docSo:', JSON.stringify(await p.evaluate(() => [docSo(452300), docSo(1005000), docSo(215000), docSo(21), docSo(1000015)])));
  console.log('errs', errs); await b.close();
})();
