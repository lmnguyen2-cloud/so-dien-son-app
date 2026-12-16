// Test cache 15 giây: chỉ đường CHỈ XEM được ăn cache, đường có GHI luôn đọc sổ tươi.
const fs = require('fs'), path = require('path');
const env = require(path.join(__dirname, 'mock'))();
globalThis.env = env;
const src = fs.readFileSync(path.join(__dirname, 'Code.gs'), 'utf8');
const keys = Object.keys(env).filter(k => !['rows', 'props', 'dem'].includes(k));
const S = new Function(...keys, src + ';return {adminSave,adminInfo,agentInfo,agentTake,agentReturn,adminLock,res_,saveRes_,cfg_,cacheDrop_,expireDue_,rates_,dayRates_};')(...keys.map(k => env[k]));

const KEY = 'doi-ma-quan-ly';
S.adminSave(KEY, { sheet: 'https://docs.google.com/spreadsheets/d/1fvuQYbjy_IAXPupJg8Ss6RTfRZZbIgGQY8js3q4kEJI/edit', hold: 60, open: true,
  agents: [{ name: 'Phúc', d: 'phuc', pin: '1234', rate: '2' }] });

let loi = 0;
const ok = (dk, ten) => { console.log((dk ? '  OK   ' : '  LỖI  ') + ten); if (!dk) loi++; };
const dem = () => env.dem.doc;
const sauKhi = fn => { const a = dem(); fn(); return dem() - a; };
const moSo = fn => { const a = env.dem.mo; fn(); return env.dem.mo - a; };

// 1) Lần đầu đọc sổ, lần sau ăn cache
const l1 = sauKhi(() => S.agentInfo('1234'));
const l2 = sauKhi(() => S.agentInfo('1234'));
const l3 = sauKhi(() => S.agentInfo('1234'));
ok(l1 >= 1, 'agentInfo lần đầu có đọc sổ (' + l1 + ' lần)');
ok(l2 === 0 && l3 === 0, 'agentInfo lần 2 và 3 không đọc sổ nữa (' + l2 + ', ' + l3 + ')');

// 2) Số liệu trả về vẫn đúng y như khi đọc tươi
S.cacheDrop_('so');
const tuoi = S.agentInfo('1234'), caches = S.agentInfo('1234');
ok(JSON.stringify(tuoi.stock) === JSON.stringify(caches.stock), 'kho đọc từ cache giống hệt đọc tươi');

// 2b) Ăn cache thì KHÔNG mở sổ (openById mất nửa giây dù chỉ để lấy đối tượng)
S.cacheDrop_('so');
const mo1 = moSo(() => S.agentInfo('1234'));
const mo2 = moSo(() => S.agentInfo('1234'));
ok(mo1 >= 1, 'lần đầu có mở sổ (' + mo1 + ' lần)');
ok(mo2 === 0, 'lần sau ăn cache thì không mở sổ nữa (' + mo2 + ' lần)');

// 3) Đường CÓ GHI luôn đọc sổ tươi, kể cả khi cache đang nóng
S.agentInfo('1234');
const lTake = sauKhi(() => S.agentTake('1234', { target: 1000000, k: 2, ty: 'VTS' }));
ok(lTake >= 1, 'agentTake vẫn đọc sổ tươi dù cache đang nóng (' + lTake + ' lần)');

// 4) Lấy đơn xong thì cache bị bỏ ngay — không ai thấy kho cũ
const lSau = sauKhi(() => S.agentInfo('1234'));
ok(lSau >= 1, 'sau khi lấy đơn, agentInfo đọc lại sổ (' + lSau + ' lần)');

// 5) Trả đơn cũng bỏ cache
S.agentInfo('1234');
const giu = S.agentInfo('1234').mine.filter(x => x.s === 'hold').map(x => x.code);
if (giu.length) {
  S.agentReturn('1234', [giu[0]]);
  ok(sauKhi(() => S.agentInfo('1234')) >= 1, 'sau khi trả đơn, agentInfo đọc lại sổ');
} else ok(false, 'không có đơn đang giữ để thử trả');

// 6) Chủ kho khóa mã thì bỏ cache
S.agentInfo('1234'); S.agentInfo('1234');
try { S.adminLock(KEY, 'PB11070010001'); } catch (e) {}
ok(sauKhi(() => S.agentInfo('1234')) >= 1, 'sau khi Chủ kho khóa mã, agentInfo đọc lại sổ');

// 7) Có đơn tới hạn tự trả thì KHÔNG ăn cache (vì còn phải xóa cột D)
S.agentInfo('1234'); S.agentInfo('1234');
const r = S.res_(), ma = Object.keys(r)[0];
if (ma) {
  // ghi thẳng vào thuộc tính, KHÔNG qua saveRes_ (saveRes_ tự bỏ cache) để cô lập đúng thứ cần thử
  r[ma].s = 'hold'; r[ma].t = Date.now() - 999 * 60000; env.props['res'] = JSON.stringify(r);
  ok(S.expireDue_() === true, 'nhận ra có đơn tới hạn trả');
  ok(sauKhi(() => S.agentInfo('1234')) >= 1, 'đơn tới hạn thì agentInfo bỏ cache, đọc sổ tươi');
  ok(S.res_()[ma] == null, 'đơn quá hạn đã được trả về kho');
} else ok(false, 'không có mã nào trong res để thử hết hạn');

// 7b) Đọc % tươi thì nạp luôn vào cache, để cuối lệnh ghi khỏi đọc lại lần nữa
S.cacheDrop_('rt'); S.cacheDrop_('dr');
const r1 = moSo(() => S.rates_());        // tươi (đường ghi dùng cái này để chốt cột I)
const r2 = moSo(() => S.rates_(true));    // hiển thị — phải ăn cache
ok(r1 >= 1, 'đọc % tươi có mở sổ (' + r1 + ' lần)');
ok(r2 === 0, 'đọc % tươi xong thì lần hiển thị sau không mở sổ lại');
const d1 = moSo(() => S.dayRates_());
const d2 = moSo(() => S.dayRates_(true));
ok(d1 >= 1 && d2 === 0, '% theo ngày cũng vậy (' + d1 + ' rồi ' + d2 + ')');

// 8) Công tắc tắt khẩn cấp
S.cacheDrop_('so');
env.props['CACHE_OFF'] = '1';
S.agentInfo('1234');
ok(sauKhi(() => S.agentInfo('1234')) >= 1, 'CACHE_OFF = 1 thì không ăn cache nữa');
delete env.props['CACHE_OFF'];

console.log(loi ? '\nCACHE FAIL (' + loi + ' lỗi)' : '\nCACHE OK');
process.exit(loi ? 1 : 0);
