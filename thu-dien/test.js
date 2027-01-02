// node thu-dien/test.js
const fs = require('fs'), path = require('path');
const env = require('./mock')();
const keys = Object.keys(env).filter(k => !['props', 'books'].includes(k));
const src = fs.readFileSync(path.join(__dirname, 'Code.gs'), 'utf8');
const G = new Function(...keys, src + ';return {doPost,doGet,MA_QUAN_LY};')(...keys.map(k => env[k]));
const call = b => { const r = JSON.parse(G.doPost({ postData: { contents: JSON.stringify(b) } }).t); if (!r.ok) throw new Error(r.err); return r; };
const KEY = G.MA_QUAN_LY; let ok = true;
const eq = (a, b, m) => { const s = JSON.stringify(a) === JSON.stringify(b); if (!s) { ok = false; console.log('FAIL', m, JSON.stringify(a), '≠', JSON.stringify(b)); } else console.log('ok', m); };

let r = call({ a: 'agentsSet', key: KEY, agents: [{ name: 'Huy', src: 'huy', phone: '0901', pin: '1111' }, { name: 'Kha', src: 'KHA', phone: '0902', pin: '2222' }] });
eq(r.agents.map(a => a.src), ['HUY', 'KHA'], 'agents');
try { call({ a: 'agentsSet', key: KEY, agents: [{ name: 'A', pin: '1' }, { name: 'B', pin: '1' }] }); eq(1, 0, 'dup pin'); } catch (e) { eq(e.message, 'PIN 1 bị trùng', 'dup pin'); }
try { call({ a: 'push', key: 'sai', src: 'HUY', ky: '12/2026', rows: [] }); } catch (e) { eq(e.message, 'Sai mã quản lý', 'bad key'); }
r = call({ a: 'push', key: KEY, src: 'HUY', ky: '12/2026', rows: [['PB20050000001', 300000], ['PB20050000002', 450000], ['PB20050000003', 0]] });
eq([r.added, r.updated], [2, 0], 'push');
r = call({ a: 'login', pin: '1111' });
eq([r.agent.name, r.ky, r.rows.length, r.rows[0].amount], ['Huy', '12/2026', 2, 300000], 'login');
try { call({ a: 'login', pin: '9' }); } catch (e) { eq(e.message, 'Mã PIN không đúng hoặc đã bị khóa', 'bad pin'); }
r = call({ a: 'done', pin: '1111', ky: '12/2026', code: 'PB20050000001', name: 'Nguyễn Văn A' });
eq([r.rows[0].done, r.rows[0].name, !!r.rows[0].at], [true, 'Nguyễn Văn A', true], 'done');
r = call({ a: 'push', key: KEY, src: 'HUY', ky: '12/2026', rows: [['PB20050000001', 999], ['PB20050000002', 460000], ['PB20050000004', 100000]] });
eq([r.added, r.updated, r.keptDone], [1, 1, 1], 'push again');
r = call({ a: 'undo', pin: '1111', ky: '12/2026', code: 'PB20050000001' });
eq(r.rows[0].done, false, 'undo');
// tháng sau: tên KH mang theo
r = call({ a: 'push', key: KEY, src: 'HUY', ky: '1/2027', rows: [['PB20050000001', 310000]] });
r = call({ a: 'login', pin: '1111' });
eq([r.ky, r.rows.length, r.rows[0].name], ['01/2027', 1, 'Nguyễn Văn A'], 'next month');
r = call({ a: 'login', pin: '2222' }); eq(r.rows.length, 0, 'kha empty');
r = call({ a: 'adminInfo', key: KEY }); eq(r.agents.map(a => [a.src, a.n, a.dn]), [['HUY', 1, 0], ['KHA', 0, 0]], 'admin');
// tọa độ, hẹn, vị trí, báo cáo
r = call({ a: 'push', key: KEY, src: 'KHA', ky: '01/2027', rows: [['PB11070000001', 200000, 'Trần B', '12 Lê Lợi']] });
r = call({ a: 'setLoc', pin: '2222', ky: '01/2027', code: 'PB11070000001', lat: 10.2251234, lng: 103.9601234 });
eq([r.rows[0].geo, r.rows[0].addr, r.rows[0].name], ['10.225123,103.960123', '12 Lê Lợi', 'Trần B'], 'setLoc');
r = call({ a: 'setAppt', pin: '2222', ky: '01/2027', code: 'PB11070000001', when: '05/01/2027 17:30', note: 'đi làm về' });
eq(r.rows[0].appt, '05/01/2027 17:30', 'setAppt');
try { call({ a: 'setAppt', pin: '2222', ky: '01/2027', code: 'PB11070000001', when: 'mai' }); } catch (e) { eq(e.message.slice(0, 7), 'Giờ hẹn', 'bad appt'); }
r = call({ a: 'track', pin: '2222', pts: [[Date.now() - 60000, 10.1, 103.9, 12], [Date.now(), 10.2, 103.95, 8], [Date.now(), 'x', 1, 1]] }); eq(r.saved, 2, 'track');
r = call({ a: 'done', pin: '2222', ky: '01/2027', code: 'PB11070000001', lat: 10.2, lng: 103.95 });
eq([r.rows[0].done, r.rows[0].appt], [true, ''], 'done clears appt');
r = call({ a: 'report', pin: '2222' }); eq([r.days.length, r.days[0].n, r.days[0].sum, r.days[0].items[0][1]], [1, 1, 200000, 'Trần B'], 'report');
r = call({ a: 'adminInfo', key: KEY }); const k = r.agents.find(a => a.src === 'KHA'); eq([k.tn, k.tsum, k.geoN, !!(k.last && k.last.geo)], [1, 200000, 1, true], 'admin today+last');
const pad = n => String(n).padStart(2, '0'), d = new Date(), day = pad(d.getDate()) + '/' + pad(d.getMonth() + 1) + '/' + d.getFullYear();
r = call({ a: 'adminTrack', key: KEY, src: 'KHA', day }); eq(r.pts.length, 2, 'adminTrack');
r = call({ a: 'push', key: KEY, src: 'KHA', ky: '02/2027', rows: [['PB11070000001', 210000, 'Tên khác']] });
r = call({ a: 'login', pin: '2222' }); eq([r.ky, r.rows[0].geo, r.rows[0].name, r.rows[0].addr], ['02/2027', '10.225123,103.960123', 'Trần B', '12 Lê Lợi'], 'carry over');
// đối chiếu sổ tổng: mã đã có tên + % ở sổ → về 0, ẩn
const so = env.SpreadsheetApp.create('Hoa Don T2.2027'), SOID = 'SO1234567890abcdefghijk'; env.books[SOID] = so;
so.getSheets()[0].getRange(1, 1, 2, 5).setValues([['KHA 1.2.27', 'PB11070000001', 210000, 'HT', 0.02], ['KHA 1.2.27', 'PB11070000002', 100000, 'HT', '']]);
r = call({ a: 'push', key: KEY, src: 'KHA', ky: '02/2027', rows: [['PB11070000002', 100000]] });
r = call({ a: 'setSo', key: KEY, link: 'https://docs.google.com/spreadsheets/d/' + SOID + '/edit' }); eq([r.marked, r.paid], [1, 1], 'setSo sync');
r = call({ a: 'login', pin: '2222' }); const p1 = r.rows.find(x => x.code === 'PB11070000001'), p2 = r.rows.find(x => x.code === 'PB11070000002');
eq([p1.paid, p1.amount, p2.paid, p2.amount], [true, 0, false, 100000], 'paid hidden data');
r = call({ a: 'adminInfo', key: KEY }); eq([r.agents.find(a => a.src === 'KHA').n, !!r.sync], [1, true], 'admin excludes paid');
r = call({ a: 'push', key: KEY, src: 'KHA', ky: '02/2027', rows: [['PB11070000001', 999]] }); eq(r.keptDone, 1, 'push keeps paid');
// tuyến + vắng
r = call({ a: 'setRoutes', key: KEY, src: 'kha', rows: [['PB11070000002', 'Tuyến 1', 1, '', 'Ấp 1'], ['PB11070000009', 'Tuyến 2', 1, 'Lê D', '']] }); eq([r.n, r.routes['Tuyến 1']], [2, 1], 'setRoutes');
r = call({ a: 'login', pin: '2222' }); const q2 = r.rows.find(x => x.code === 'PB11070000002'); eq([q2.route, q2.ord, q2.addr], ['Tuyến 1', 1, 'Ấp 1'], 'route in view');
r = call({ a: 'absent', pin: '2222', ky: r.ky, code: 'PB11070000002' }); eq(r.rows.find(x => x.code === 'PB11070000002').absent, 1, 'absent');
r = call({ a: 'push', key: KEY, src: 'KHA', ky: '02/2027', rows: [['PB11070000009', 50000]] }); r = call({ a: 'login', pin: '2222' }); eq(r.rows.find(x => x.code === 'PB11070000009').name, 'Lê D', 'push name from route');
r = call({ a: 'setRoutes', key: KEY, src: 'KHA', rows: [['PB11070000002', 'Tuyến 3', 2]] }); r = call({ a: 'login', pin: '2222' }); eq([r.rows.find(x => x.code === 'PB11070000002').route, r.rows.find(x => x.code === 'PB11070000009').route], ['Tuyến 3', undefined], 'replace routes');
r = call({ a: 'setRoutes', key: KEY, src: 'KHA', rows: [['PB11070000009', 'Tuyến 4', 1]], append: true }); r = call({ a: 'login', pin: '2222' }); eq([r.rows.find(x => x.code === 'PB11070000002').route, r.rows.find(x => x.code === 'PB11070000009').route], ['Tuyến 3', 'Tuyến 4'], 'append routes');
r = call({ a: 'setRoutes', key: KEY, src: 'KHA', rows: [['PB11070000002', 'Tuyến 5', 1]], append: true }); r = call({ a: 'login', pin: '2222' }); eq(r.rows.find(x => x.code === 'PB11070000002').route, 'Tuyến 5', 'append overrides');
// gửi lô cho anh Sơn
r = call({ a: 'push', key: KEY, src: 'HUNG', ky: '02/2027', rows: [] });
r = call({ a: 'agentsSet', key: KEY, agents: [{ name: 'Huy', src: 'HUY', phone: '0901', pin: '1111' }, { name: 'Kha', src: 'KHA', phone: '0902', pin: '2222' }, { name: 'Hùng', src: 'HUNG', phone: '0903', pin: '3333' }] });
r = call({ a: 'push', key: KEY, src: 'HUNG', ky: '02/2027', rows: [['PB11070000101', 150000], ['PB11070000102', 450000], ['PB11070000103', 90000]] });
call({ a: 'done', pin: '3333', ky: '02/2027', code: 'PB11070000101' }); call({ a: 'done', pin: '3333', ky: '02/2027', code: 'PB11070000102' });
const dd = new Date(), LOT = 'HUNG ' + dd.getDate() + '.' + (dd.getMonth() + 1) + '.' + String(dd.getFullYear()).slice(2);
r = call({ a: 'send', pin: '3333', codes: ['PB11070000101', 'PB11070000102', 'PB11070000103'] }); eq([r.lot, r.n, r.sum, r.skip], [LOT, 2, 600000, 1], 'send');
r = call({ a: 'send', pin: '3333', codes: ['PB11070000101'] }); eq([r.n, r.skip], [0, 1], 'send twice');
try { call({ a: 'undo', pin: '3333', ky: '02/2027', code: 'PB11070000101' }); eq(1, 0, 'undo sent'); } catch (e) { eq(e.message.slice(0, 18), 'Mã đã gửi anh Sơn ', 'undo sent blocked'); }
r = call({ a: 'login', pin: '3333' }); eq(r.rows.find(x => x.code === 'PB11070000102').sent.slice(0, LOT.length), LOT, 'sent in view');
r = call({ a: 'report', pin: '3333' }); eq(r.days[0].items.filter(x => x[6]).length, 2, 'report sent');
r = call({ a: 'inbox', key: KEY }); eq([r.lots.length, r.lots[0].lot, r.lots[0].rows.length, r.lots[0].agent, r.lots[0].recv], [1, LOT, 2, 'Hùng', ''], 'inbox');
r = call({ a: 'inboxAck', key: KEY, lot: LOT }); eq(r.n, 2, 'ack'); r = call({ a: 'inbox', key: KEY }); eq([r.lots.length, !!r.lots[0].recv], [1, true], 'inbox after ack');
// 2 lần gửi khác giờ, anh chưa nhận lần 1 → 2 lô riêng; nhận lô 1 không đụng lô 2
{ const RD = Date, base = RD.now(); const at = ms => { global.Date = class extends RD { constructor(...a) { super(...(a.length ? a : [ms])); } static now() { return ms; } }; };
  call({ a: 'done', pin: '3333', ky: '02/2027', code: 'PB11070000103' });
  at(base + 3 * 3600e3); call({ a: 'send', pin: '3333', codes: ['PB11070000103'] });
  global.Date = RD; call({ a: 'push', key: KEY, src: 'HUNG', ky: '02/2027', rows: [['PB11070000104', 500000]] }); call({ a: 'done', pin: '3333', ky: '02/2027', code: 'PB11070000104' });
  at(base + 6 * 3600e3); call({ a: 'send', pin: '3333', codes: ['PB11070000104'] }); global.Date = RD;
  let ib = call({ a: 'inbox', key: KEY }).lots.filter(l => !l.recv && !/ NO$/.test(l.lot)); eq(ib.map(l => l.rows.map(x => x[0])), [['PB11070000103'], ['PB11070000104']], 'per-send lots');
  r = call({ a: 'inboxAck', key: KEY, lot: ib[0].lot, at: ib[0].at }); eq(r.n, 1, 'ack one send');
  ib = call({ a: 'inbox', key: KEY }).lots.filter(l => !l.recv && !/ NO$/.test(l.lot)); eq(ib.map(l => l.rows[0][0]), ['PB11070000104'], 'second still new'); call({ a: 'inboxAck', key: KEY, lot: ib[0].lot, at: ib[0].at }); }
r = call({ a: 'vtp', pin: '3333', ky: '02/2027', code: 'PB11070000101' }); eq([r.rows.find(x => x.code === 'PB11070000101').done, !!r.rows.find(x => x.code === 'PB11070000101').vtp], [true, true], 'vtp on done');
r = call({ a: 'vtp', pin: '3333', ky: '02/2027', code: 'PB11070000103' }); eq([r.rows.find(x => x.code === 'PB11070000103').done, !!r.rows.find(x => x.code === 'PB11070000103').vtp], [true, true], 'vtp marks done');
r = call({ a: 'report', pin: '3333' }); eq(r.days[0].items.filter(x => x[7]).length, 2, 'report vtp');
r = call({ a: 'mirrorRoutes', key: KEY }); eq(typeof r.mirrored.KHA, 'number', 'mirror');
{ const sh = env.books[Object.keys(env.books).find(k => env.books[k].getName() === 'Thu tại nhà')].getSheetByName('KHA'); const rw = sh.d.find(x => x[1] === 'PB11070000002'); eq([rw[14], rw[15], sh.d[0][14], sh.d[1].length >= 14], ['Tuyến 5', 1, 'Tuyến', true], 'mirror cols'); }
// nguồn cố định theo tuyến
r = call({ a: 'setRoutes', key: KEY, src: 'HUNG', rows: [['PB11070000103', 'T2', 3, 'Ba'], ['PB11070000101', 'T1', 1, 'Một'], ['PB11070000150', 'T1', 2, 'Hai', 'Ấp X']] });
r = call({ a: 'fixLayout', key: KEY, src: 'HUNG', ky: '3/2027' }); eq([r.n, r.ky], [3, '03/2027'], 'fixLayout');
{ const sh = env.books[Object.keys(env.books).find(k => env.books[k].getName() === 'Thu tại nhà')].getSheetByName('HUNG'); eq(sh.d.slice(1, 4).map(x => (x || [])[1] || ''), ['PB11070000101', 'PB11070000150', 'PB11070000103'], 'layout order');
  eq([sh.d[1][3], sh.d[1][4], sh.d[2][7], sh.d[2][14], sh.d[2][15]], ['', '', 'Ấp X', 'T1', 2], 'layout cleared'); sh.d[2][3] = 120000; }
r = call({ a: 'login', pin: '3333' }); eq([r.ky, r.rows.map(x => x.code)], ['03/2027', ['PB11070000150']], 'fixed view hides no-cước');
r = call({ a: 'push', key: KEY, src: 'HUNG', ky: '03/2027', rows: [['PB11070000101', 90000]] }); eq([r.added, r.updated], [0, 1], 'push fixed in place');
r = call({ a: 'done', pin: '3333', ky: '03/2027', code: 'PB11070000101' });
r = call({ a: 'newKy', key: KEY, ky: '04/2027' }); eq(r.done.HUNG, 3, 'newKy');
r = call({ a: 'login', pin: '3333' }); eq([r.ky, r.rows.length], ['04/2027', 0], 'newKy cleared');
r = call({ a: 'prev', pin: '3333' }); eq([r.prev.ky, r.prev.n, r.prev.sum, r.prev.rows.map(x => x.code)], ['03/2027', 1, 120000, ['PB11070000150']], 'prev after newKy (chỉ nhà chưa thu)');
eq([r.prev.rows[0].addr, r.prev.rows[0].route], ['Ấp X', 'T1'], 'prev keeps addr+route');
r = call({ a: 'prevDone', pin: '3333', ky: '03/2027', code: 'PB11070000150' }); eq([r.prev.n, r.prev.rows[0].done], [0, true], 'prevDone');
r = call({ a: 'prevUndo', pin: '3333', ky: '03/2027', code: 'PB11070000150' }); eq([r.prev.n, r.prev.sum], [1, 120000], 'prevUndo');
r = call({ a: 'adminInfo', key: KEY }); { const h = r.agents.find(x => x.src === 'HUNG'); eq([h.pn, h.psum], [1, 120000], 'admin prev totals'); }
r = call({ a: 'newKy', key: KEY, ky: '04/2027' }); eq(r.archived.HUNG === undefined, true, 'newKy same ky does not re-archive');
r = call({ a: 'prev', pin: '3333' }); eq(r.prev.n, 1, 'prev unchanged after repeat newKy');
// nợ 2 kỳ liên tiếp chưa thu → sang kỳ mới thì cộng gộp vào kỳ vừa đóng (anh Sơn 26/12)
{ const sh = env.books[Object.keys(env.books).find(k => env.books[k].getName() === 'Thu tại nhà')].getSheetByName('HUNG'); const i = sh.d.findIndex(x => x && x[1] === 'PB11070000150'); sh.d[i][3] = 50000; }
r = call({ a: 'newKy', key: KEY, ky: '05/2027' }); eq(r.archived.HUNG, 1, 'newKy gộp nợ 2 kỳ');
r = call({ a: 'prev', pin: '3333' }); eq([r.prev.ky, r.prev.n, r.prev.sum, r.prev.rows.map(x => x.code)], ['04/2027', 1, 170000, ['PB11070000150']], 'nợ 03/2027 120k + 04/2027 50k = 170k');
try { call({ a: 'prevDone', pin: '3333', ky: '03/2027', code: 'PB11079999999' }); eq(1, 0, 'prevDone bad'); } catch (e) { eq(/Không thấy mã/.test(e.message), true, 'prevDone bad code'); }
r = call({ a: 'skip', pin: '2222', ky: '02/2027', code: 'PB11070000002', reason: 'Đóng chỗ khác' }); { const x = r.rows.find(y => y.code === 'PB11070000002'); eq([x.skip, x.done, x.note], [true, false, 'Không thu: Đóng chỗ khác'], 'skip'); }
r = call({ a: 'undo', pin: '2222', ky: '02/2027', code: 'PB11070000002' }); { const x = r.rows.find(y => y.code === 'PB11070000002'); eq([x.skip, x.note], [false, ''], 'unskip'); }
// khách nợ → gửi Sơn thanh toán
{ call({ a: 'push', key: KEY, src: 'KHA', ky: '01/2027', rows: [['PB11070000501', 420000], ['PB11070000502', 0]] });
  let v = call({ a: 'owe', pin: '2222', ky: '01/2027', code: 'PB11070000501' }); const o = v.rows.find(x => x.code === 'PB11070000501');
  eq([o.owe, o.done, /NO/.test(o.sent)], [true, false, true], 'owe');
  try { call({ a: 'owe', pin: '2222', ky: '01/2027', code: 'PB11070000501' }); eq(1, 0, 'owe twice'); } catch (e) { eq(/đã gửi/.test(e.message), true, 'owe twice'); }
  try { call({ a: 'skip', pin: '2222', ky: '01/2027', code: 'PB11070000501' }); eq(1, 0, 'skip owe'); } catch (e) { eq(/đã gửi/.test(e.message), true, 'skip owe'); }
  try { call({ a: 'undo', pin: '2222', ky: '01/2027', code: 'PB11070000501' }); eq(1, 0, 'undo owe'); } catch (e) { eq(/đã gửi/.test(e.message), true, 'undo owe'); }
  const ib = call({ a: 'inbox', key: KEY }).lots.find(l => / NO$/.test(l.lot)); eq(!ib, true, 'owe: không còn lô NO trong inbox');
  eq(so.getSheets()[0].d.some(rr => String(rr[1]).trim().toUpperCase() === 'PB11070000501'), true, 'owe → tự vào sổ tổng');
  v = call({ a: 'done', pin: '2222', ky: '01/2027', code: 'PB11070000501' }); const d = v.rows.find(x => x.code === 'PB11070000501');
  eq([d.done, d.owe, /NO/.test(d.sent)], [true, false, true], 'owe → done');
  const sd = call({ a: 'send', pin: '2222', codes: ['PB11070000501'] }); eq(sd.n, 0, 'owe not resent');
  // khách nợ DƯỚI mức (KHA <250k) → vẫn đánh dấu Khách nợ, KHÔNG vào sổ tổng, KHÔNG vào inbox
  call({ a: 'push', key: KEY, src: 'KHA', ky: '01/2027', rows: [['PB11070000503', 100000]] });
  const o2 = call({ a: 'owe', pin: '2222', ky: '01/2027', code: 'PB11070000503' }).rows.find(x => x.code === 'PB11070000503');
  eq([o2.owe, o2.done], [true, false], 'owe dưới mức: vẫn Khách nợ');
  eq(so.getSheets()[0].d.some(rr => String(rr[1]).trim().toUpperCase() === 'PB11070000503'), false, 'owe dưới mức: không vào sổ');
  eq(!call({ a: 'inbox', key: KEY }).lots.find(l => / NO$/.test(l.lot)), true, 'owe dưới mức: không inbox'); }

// tự ghi sổ tổng khi đã thu (đủ mức theo nguồn) + khách nợ không ẩn tới khi đã thu
{ const sh = so.getSheets()[0]; sh.d.length = 0;
  sh.getRange(1, 1, 3, 7).setValues([['HUNG 1.2.27', 'PB11070000900', 500000, '', '', 0.006, ''], ['KHA 1.2.27', 'PB11070000901', 300000, 'HT', 0.012, 0.005, '=C2*(E2-F2)'], ['', '', '=SUM(C1:C2)', '', '', '', '=SUM(G1:G2)']]);
  const dd2 = new Date(), LK = 'KHA ' + dd2.getDate() + '.' + (dd2.getMonth() + 1) + '.' + String(dd2.getFullYear()).slice(2), ky = '02/2027';
  call({ a: 'push', key: KEY, src: 'KHA', ky, rows: [['PB11070000601', 600000], ['PB11070000602', 260000], ['PB11070000603', 249000], ['PB11070000604', 1200000], ['PB11070000605', 300000]] });
  let v = call({ a: 'done', pin: '2222', ky, code: 'PB11070000601' }); let w = v.rows.find(x => x.code === 'PB11070000601'); eq([w.so, /^\d\d:\d\d$/.test(w.soWait), sh.d.some(r => r[1] === 'PB11070000601')], ['', true, false], 'wait 10 min');
  call({ a: 'done', pin: '2222', ky, code: 'PB11070000602' }); call({ a: 'done', pin: '2222', ky, code: 'PB11070000603' }); call({ a: 'done', pin: '2222', ky, code: 'PB11070000604' });
  call({ a: 'done', pin: '2222', ky, code: 'PB11070000605' }); v = call({ a: 'undo', pin: '2222', ky, code: 'PB11070000605' }); eq(v.rows.find(x => x.code === 'PB11070000605').soWait, '', 'undo in wait');
  const realNow = Date.now; Date.now = () => realNow() + 11 * 60 * 1000; env.props.flushAt = '0'; v = call({ a: 'login', pin: '2222', ky }); Date.now = realNow;
  eq(/^Vào sổ KHA /.test(v.rows.find(x => x.code === 'PB11070000601').so) || /^Vào sổ KHA /.test(call({ a: 'login', pin: '2222', ky }).rows.find(x => x.code === 'PB11070000601').so), true, 'auto so after 10 min');
  const t3 = dd2.getDate() <= 4;
  eq(sh.d.filter(r => r[1]).map(r => [r[0] === LK ? 'LK' : r[0], String(r[1]).slice(-3), r[2], r[5]]),
    [['HUNG 1.2.27', '900', 500000, 0.006], ['KHA 1.2.27', '901', 300000, 0.005], ['LK', '602', 260000, 0.005], ['LK', '601', 600000, 0.006], ['LK', '604', 1200000, t3 ? 0.01 : 0.006]], 'so rows sorted, <250k skipped');
  eq([sh.d[5][2], sh.d[5][6]], ['=SUM(C1:C5)', '=SUM(G1:G5)'], 'total moved');
  v = call({ a: 'undo', pin: '2222', ky, code: 'PB11070000602' }); eq([sh.d.some(r => r[1] === 'PB11070000602'), v.rows.find(x => x.code === 'PB11070000602').so], [false, ''], 'undo removes from so');
  sh.d.find(r => r[1] === 'PB11070000601')[3] = 'MINGDUY';
  try { call({ a: 'undo', pin: '2222', ky, code: 'PB11070000601' }); eq(1, 0, 'undo taken'); } catch (e) { eq(/đã giao khách/.test(e.message), true, 'undo taken blocked'); }
  v = call({ a: 'vtp', pin: '2222', ky, code: 'PB11070000604' }); eq([sh.d.some(r => r[1] === 'PB11070000604'), v.rows.find(x => x.code === 'PB11070000604').vtp !== ''], [false, true], 'vtp removes from so');
  // khách nợ: sổ đã làm vẫn hiện; đã thu → ẩn
  call({ a: 'owe', pin: '2222', ky, code: 'PB11070000605' });
  sh.getRange(sh.getLastRow() + 1, 1, 1, 5).setValues([['KHA x', 'PB11070000605', 300000, 'THANH', 0.012]]);
  call({ a: 'setSo', key: KEY, link: 'https://docs.google.com/spreadsheets/d/' + SOID + '/edit' });
  v = call({ a: 'login', pin: '2222', ky }); let o = v.rows.find(x => x.code === 'PB11070000605'); eq([!!o, o && o.owe, o && o.amount], [true, true, 300000], 'owe visible after so paid');
  v = call({ a: 'done', pin: '2222', ky, code: 'PB11070000605' }); eq(v.rows.some(x => x.code === 'PB11070000605'), false, 'owe done + so paid → hidden');
  eq(call({ a: 'report', pin: '2222' }).days.some(d => d.items.some(i => i[0] === 'PB11070000605')), true, 'still in report'); }
// nợ kỳ trước + cước kỳ này gộp 1 dòng sổ tổng (anh Sơn 17/12): tổng ≥ mức nguồn (KHA 250k) thì tự ghi sau 10 phút
{ const sh = so.getSheets()[0], ky = '02/2027', ago = n => { const rn = Date.now; Date.now = () => rn() + n * 60 * 1000; env.props.flushAt = '0'; try { return call({ a: 'login', pin: '2222', ky }); } finally { Date.now = rn; } };
  call({ a: 'push', key: KEY, src: 'KHA', ky: '01/2027', rows: [['PB11070000701', 120000], ['PB11070000702', 300000], ['PB11070000703', 100000]] });
  call({ a: 'push', key: KEY, src: 'KHA', ky, rows: [['PB11070000701', 140000], ['PB11070000703', 120000]] });
  let v = call({ a: 'done', pin: '2222', ky, code: 'PB11070000701' }); eq([v.rows.find(x => x.code === 'PB11070000701').soWait], [''], 'combo: 140k alone not queued');
  v = call({ a: 'prevDone', pin: '2222', ky: '01/2027', code: 'PB11070000701' }); eq(v.prev.rows.find(x => x.code === 'PB11070000701').done, true, 'combo: prevDone');
  v = call({ a: 'login', pin: '2222', ky }); eq(/^\d\d:\d\d$/.test(v.rows.find(x => x.code === 'PB11070000701').soWait), true, 'combo: queued after prevDone (120k+140k ≥ 250k)');
  v = ago(11); const row = sh.d.find(r => r[1] === 'PB11070000701'); eq(row && row[2], 260000, 'combo: 1 sổ row = nợ cũ + kỳ này');
  try { call({ a: 'prevUndo', pin: '2222', ky: '01/2027', code: 'PB11070000701' }); eq(1, 0, 'combo prevUndo'); } catch (e) { eq(/đã vào sổ/.test(e.message), true, 'combo: prevUndo blocked after so'); }
  call({ a: 'prevDone', pin: '2222', ky: '01/2027', code: 'PB11070000702' }); ago(11); const r2 = sh.d.find(r => r[1] === 'PB11070000702'); eq(r2 && r2[2], 300000, 'combo: prev alone ≥ min → so');
  call({ a: 'prevDone', pin: '2222', ky: '01/2027', code: 'PB11070000703' }); v = call({ a: 'done', pin: '2222', ky, code: 'PB11070000703' }); eq(/^\d\d:\d\d$/.test(v.rows.find(x => x.code === 'PB11070000703').soWait), false, 'combo: 100k+120k < 250k not queued');
  call({ a: 'undo', pin: '2222', ky, code: 'PB11070000701' }); eq(sh.d.some(r => r[1] === 'PB11070000701'), false, 'combo: undo current removes so row');
  v = call({ a: 'prev', pin: '2222' }); eq([v.prev.rows.find(x => x.code === 'PB11070000701').done, v.prev.rows.find(x => x.code === 'PB11070000701').mark], [true, ''], 'combo: prev mark cleared after undo'); }
console.log(ok ? 'TẤT CẢ OK' : 'CÓ LỖI'); process.exit(ok ? 0 : 1);
