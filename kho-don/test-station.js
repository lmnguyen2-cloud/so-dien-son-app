// Test Trạm check trên web: trang otpsms giả + máy chủ Kho đơn giả (chặn fetch), chạy đúng mã bookmarklet do Index.html tạo
const { chromium } = require('playwright'); const fs = require('fs');
(async () => {
  const html = fs.readFileSync(__dirname + '/Index.html', 'utf8');
  const m = html.match(/\/\*STN\*\/("[\s\S]*?")\/\*END\*\//); const SRC = JSON.parse(m[1]);
  const EXEC = 'https://script.google.com/macros/s/AKfycbx493omj2WjKgbBqoDZY9snFKDjuiZB2epM4It4zZuHrSVbjWafgc2DSWj3tIa--GVS/exec';
  const code = SRC.split('__KHO_URL__').join(EXEC).split('__KHO_PIN__').join('5678');
  const b = await chromium.launch(), p = await b.newPage(), errs = []; p.on('pageerror', e => errs.push(e.message));
  let queue = { id: 'r1', codes: ['PB11070010004', 'PB11070010059'], name: 'Đức Venus' }, pushed = null, pulls = 0;
  await p.route('https://otpsms.test/**', r => {
    if (r.request().method() === 'POST') return r.fulfill({ contentType: 'text/html', body: '<table><tr><td>1</td><td>Nguyen Van A</td><td>PB11070010004</td><td>x</td><td>0</td><td>Đã thanh toán</td></tr><tr><td>2</td><td>Tran B</td><td>PB11070010059</td><td>x</td><td>77.000</td><td>Chưa thanh toán</td></tr></table>' });
    r.fulfill({ contentType: 'text/html', body: '<form action="/electric/CheckBill" method="post"><textarea id="CodeBill" name="CodeBill"></textarea><select name="server"><option value="1">Server 1</option></select></form>' }) });
  await p.route(EXEC + '**', r => { const q = JSON.parse(new URL(r.request().url()).searchParams.get('q')), o = { ok: true, r: {} };
    if (q.fn === 'agentStationPull') { pulls++; if (q.args[0] !== '5678') o.ok = false; else if (queue) { o.r = queue; queue = null } else o.r = { name: 'Đức Venus' } }
    if (q.fn === 'agentStationPush') { pushed = q.args; o.r = { n: 2 } }
    r.fulfill({ contentType: 'application/json', headers: { 'access-control-allow-origin': '*' }, body: JSON.stringify(o) }) });
  await p.goto('https://otpsms.test/electric'); await p.evaluate(code);
  await p.waitForFunction(() => /Đã gửi kết quả/.test(document.body.innerText), null, { timeout: 15000 });
  console.log('pulls', pulls, 'pushed', JSON.stringify(pushed));
  const ok = pushed && pushed[0] === '5678' && pushed[1] === 'r1' && pushed[2].length === 2 && pushed[2][0][1] === 0 && pushed[2][1][1] === 77000;
  // bấm lại dấu trang không tạo trạm thứ hai
  await p.evaluate(code); const boxes = await p.$$eval('div[style*="2147483647"]', d => d.length);
  console.log('boxes', boxes, 'errs', JSON.stringify(errs), ok && boxes === 1 && !errs.length ? 'STATION OK' : 'STATION FAIL');
  await b.close();
})();
