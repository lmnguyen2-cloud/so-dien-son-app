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
console.log(ok ? 'TẤT CẢ OK' : 'CÓ LỖI'); process.exit(ok ? 0 : 1);
