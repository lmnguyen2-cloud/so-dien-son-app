// Test cache Thu Điện: login ăn cache, ghi xong là cache rụng, Date không bị hỏng,
// và sync_ không còn bắt người dùng đứng chờ.
const fs = require('fs'), path = require('path');
const env = require('./mock')();
const keys = Object.keys(env).filter(k => !['props', 'books', 'dem'].includes(k));
const src = fs.readFileSync(path.join(__dirname, 'Code.gs'), 'utf8');
const G = new Function(...keys, src + ';return {doPost,MA_QUAN_LY,cacheGet_,cachePut_,cBump_,view_,agents_,P};')(...keys.map(k => env[k]));
const call = b => { const r = JSON.parse(G.doPost({ postData: { contents: JSON.stringify(b) } }).t); if (!r.ok) throw new Error(r.err); return r; };
const KEY = G.MA_QUAN_LY;

let loi = 0;
const ok = (dk, ten) => { console.log((dk ? '  OK   ' : '  LỖI  ') + ten); if (!dk) loi++; };
const doc = () => env.dem.doc, mo = () => env.dem.mo;
const sauKhi = fn => { const a = doc(), b = mo(); fn(); return { doc: doc() - a, mo: mo() - b }; };

call({ a: 'agentsSet', key: KEY, agents: [{ name: 'Huy', src: 'huy', phone: '0901', pin: '1111' }] });
call({ a: 'push', key: KEY, src: 'HUY', ky: '12/2026', rows: [['PB20050000001', 300000], ['PB20050000002', 450000]] });

// 1) Date sống sót qua cache — cột Kỳ và Giờ thu là Date thật
const d = new Date(2026, 11, 16, 21, 45);
G.cachePut_('thu-date', [[d, 'x', 5], { khi: d }]);
const back = G.cacheGet_('thu-date');
ok(back[0][0] instanceof Date, 'Date lấy ra vẫn là Date (không thành chuỗi)');
ok(back[0][0].getTime() === d.getTime(), 'Date đúng tới từng phút');
ok(back[1].khi instanceof Date, 'Date lồng trong đối tượng cũng giữ kiểu');
ok(back[0][1] === 'x' && back[0][2] === 5, 'chuỗi và số không bị đụng');

// 2) login lần 2 đọc ít hơn hẳn
env.props['syncAt'] = String(Date.now());   // coi như nền vừa đồng bộ xong
const l1 = sauKhi(() => call({ a: 'login', pin: '1111' }));
const l2 = sauKhi(() => call({ a: 'login', pin: '1111' }));
ok(l1.doc >= 2, 'login lần đầu đọc sổ (' + l1.doc + ' lần đọc, ' + l1.mo + ' lần mở sổ)');
ok(l2.doc === 0 && l2.mo === 0, 'login lần 2 không đọc, không mở sổ (' + l2.doc + ', ' + l2.mo + ')');

// 3) Kết quả từ cache giống hệt đọc tươi
G.cBump_();
const a1 = call({ a: 'login', pin: '1111' }), a2 = call({ a: 'login', pin: '1111' });
ok(JSON.stringify(a1.rows) === JSON.stringify(a2.rows), 'danh sách nhà từ cache giống hệt đọc tươi');
ok(a1.ky === '12/2026' && a1.rows.length === 2, 'kỳ và số nhà vẫn đúng');

// 4) Ghi xong là cache rụng ngay (locked_ tăng số đời)
call({ a: 'login', pin: '1111' });
const sauGhi = sauKhi(() => call({ a: 'done', pin: '1111', ky: '12/2026', code: 'PB20050000001' }));
ok(sauGhi.doc >= 1, 'lệnh done đọc sổ tươi (' + sauGhi.doc + ' lần)');
const l3 = sauKhi(() => call({ a: 'login', pin: '1111' }));
ok(l3.doc >= 1, 'sau khi done, login đọc lại sổ (' + l3.doc + ' lần)');
const sau = call({ a: 'login', pin: '1111' });
ok(sau.rows.find(x => x.code === 'PB20050000001').done === true, 'login thấy ngay nhà vừa thu');

// 5) login KHÔNG còn bắt người dùng chờ sync_.
// Dấu hiệu quan sát được: locked_ tăng số đời cache (cgen) mỗi lần chạy.
env.props['syncAt'] = String(Date.now());
delete env.props['syncTry'];
let g = env.props['cgen'];
call({ a: 'login', pin: '1111' });
ok(env.props['cgen'] === g, 'nền vừa đồng bộ thì login không đụng tới sync_');

env.props['syncAt'] = String(Date.now() - 31 * 60 * 1000);
g = env.props['cgen'];
call({ a: 'login', pin: '1111' });
ok(env.props['cgen'] !== g, 'nền chết quá 30 phút thì login tự gánh đồng bộ');

// và chỉ gánh một lần trong 30 phút, dù sync_ thoát sớm vì chưa có link sổ tổng
g = env.props['cgen'];
call({ a: 'login', pin: '1111' });
call({ a: 'login', pin: '1111' });
ok(env.props['cgen'] === g, 'chưa có link sổ tổng cũng không gánh lại mỗi lần login');

// 6) Công tắc tắt
G.cBump_();
env.props['CACHE_OFF'] = '1';
call({ a: 'login', pin: '1111' });
const tat = sauKhi(() => call({ a: 'login', pin: '1111' }));
ok(tat.doc >= 1, 'CACHE_OFF = 1 thì không ăn cache nữa (' + tat.doc + ' lần đọc)');
delete env.props['CACHE_OFF'];

// 7) Việc nền không được chạy vô ích — hạn mức 90 phút/ngày cho mọi trình kích hoạt
const G2 = new Function(...keys, src + ';return {soFlush,syncTick,trongGio_,P};')(...keys.map(k => env[k]));
delete env.props['soPend'];
let d0 = doc();
G2.soFlush();
ok(doc() === d0, 'không có mã nào chờ lên sổ thì soFlush thoát ngay, không đọc tab ai cả');
env.props['soPend'] = '1';
G2.soFlush();
ok(doc() > d0, 'có mã chờ thì soFlush vẫn làm việc bình thường');

env.props['syncAt'] = '0'; delete env.props['syncTry'];
const gioThat = env.Utilities.formatDate;
env.Utilities.formatDate = (d, tz, f) => (f === 'H' ? '2' : gioThat(d, tz, f));   // 2 giờ sáng
let g0 = env.props['cgen'];
G2.syncTick();
ok(env.props['cgen'] === g0, '2 giờ sáng thì syncTick thoát ngay, không đụng gì');
env.Utilities.formatDate = (d, tz, f) => (f === 'H' ? '9' : gioThat(d, tz, f));   // 9 giờ sáng
G2.syncTick();
ok(env.props['cgen'] !== g0, '9 giờ sáng thì syncTick chạy bình thường');
env.Utilities.formatDate = gioThat;

console.log(loi ? '\nTHU CACHE FAIL (' + loi + ' lỗi)' : '\nTHU CACHE OK');
process.exit(loi ? 1 : 0);
