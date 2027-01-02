// ===== THU ĐIỆN — máy chủ cho app đại lý đi thu tiền điện tại nhà (Sổ Điện Sơn) =====
// Cài: script.google.com → Dự án mới → dán file này. Đổi MA_QUAN_LY.
// Triển khai → Ứng dụng web → Thực thi: Tôi · Truy cập: Bất kỳ ai.
// Lần chạy đầu tự tạo Google Sheet "Thu tại nhà": tab "Dai ly" (Tên · Nguồn · SĐT · PIN · Bật)
// và mỗi đại lý một tab tên = Nguồn (Kỳ · Mã KH · Tên KH · Số tiền · Trạng thái · Giờ thu · Ghi chú · Địa chỉ · Tọa độ nhà · Hẹn · Nơi thu),
// tab "Vi tri" (Thời gian · Nguồn · Vĩ độ · Kinh độ · Sai số m) ghi đường đi của người đi thu.
const MA_QUAN_LY = 'doi-ma-quan-ly';
const P = PropertiesService.getScriptProperties();
const TZ = 'Asia/Ho_Chi_Minh';
const HEAD = ['Kỳ', 'Mã KH', 'Tên KH', 'Số tiền', 'Trạng thái', 'Giờ thu', 'Ghi chú', 'Địa chỉ', 'Tọa độ nhà', 'Hẹn', 'Nơi thu', 'Vắng', 'Gửi sổ', 'Trả VTP', 'Tuyến', 'Thứ tự', 'Tiền nợ', 'Vào sổ'];
const C_TUYEN = 14, C_NO = 16, C_SO = 17;   // chỉ số cột (0-based) Tuyến · Tiền nợ · Vào sổ
const DONE = 'Đã thu';
const SKIP = 'Không thu';
const PAID = 'Đã TT (sổ)';   // sổ tổng tháng đã tính % (cột D + E) → cước về 0, app đại lý ẩn mã
const OWE = 'Khách nợ';      // đại lý gửi anh Sơn thanh toán trước, khách trả tiền sau

function out_(o) { return ContentService.createTextOutput(JSON.stringify(o)).setMimeType(ContentService.MimeType.JSON); }
function doGet(e) {
  if (e && e.parameter && e.parameter.q) return doPost({ postData: { contents: e.parameter.q } });
  return out_({ ok: true, app: 'Thu Dien' });
}
function doPost(e) {
  try {
    const b = JSON.parse((e && e.postData && e.postData.contents) || '{}');
    const f = API[b.a];
    if (!f) throw new Error('Lệnh không hợp lệ');
    const o = f(b); try { soFlushMaybe_(); } catch (e) { }
    return out_(Object.assign({ ok: true }, o));
  } catch (err) { return out_({ ok: false, err: String(err && err.message || err) }); }
}

// ---------- sheet ----------
function book_() {
  let id = P.getProperty('book');
  if (id) { try { return SpreadsheetApp.openById(id); } catch (e) { } }
  const b = SpreadsheetApp.create('Thu tại nhà');
  const s = b.getSheets()[0]; s.setName('Dai ly');
  s.getRange(1, 1, 1, 5).setValues([['Tên', 'Nguồn', 'SĐT', 'PIN', 'Bật']]).setFontWeight('bold');
  s.setFrozenRows(1);
  P.setProperty('book', b.getId());
  return b;
}
const norm_ = x => String(x == null ? '' : x).trim().toUpperCase().normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/Đ/g, 'D').replace(/\s+/g, '');
function agents_(mayCache) {
  if (mayCache) { const hit = cacheGet_('ag'); if (hit) return hit; }
  const o = agentsRaw_(); cachePut_('ag', o); return o;   // đọc tươi thì nạp luôn vào cache
}
function agentsRaw_() {
  const s = book_().getSheetByName('Dai ly'), n = s.getLastRow();
  if (n < 2) return [];
  return s.getRange(2, 1, n - 1, 5).getValues().filter(r => r[1] !== '' || r[0] !== '').map(r => ({
    name: String(r[0]).trim(), src: norm_(r[1] || r[0]), phone: String(r[2]).trim(), pin: String(r[3]).trim(),
    on: !(r[4] === false || /^(khong|tat|off|0|false)$/i.test(norm_(r[4])))
  }));
}
function agentTab_(src) {
  const b = book_(); let s = b.getSheetByName(src);
  if (!s) { s = b.insertSheet(src); s.setFrozenRows(1); s.getRange('D:D').setNumberFormat('#,##0'); }
  if (String(s.getRange(1, HEAD.length).getValues()[0][0]) !== HEAD[HEAD.length - 1]) {
    s.getRange(1, 1, 1, HEAD.length).setValues([HEAD]).setFontWeight('bold');
    s.getRange('A:C').setNumberFormat('@'); s.getRange('F:F').setNumberFormat('@'); s.getRange('H:K').setNumberFormat('@');
  }
  return s;
}
function rows_(s) { const n = s.getLastRow(); return n < 2 ? [] : s.getRange(2, 1, n - 1, HEAD.length).getValues(); }
const kyTxt_ = v => v instanceof Date ? Utilities.formatDate(v, TZ, 'MM/yyyy') : String(v).trim();
const now_ = () => Utilities.formatDate(new Date(), TZ, 'dd/MM/yyyy HH:mm');
const tTxt_ = v => v instanceof Date ? Utilities.formatDate(v, TZ, 'dd/MM/yyyy HH:mm') : String(v == null ? '' : v).trim();
const geo_ = (lat, lng) => (isFinite(+lat) && isFinite(+lng) && (+lat || +lng)) ? (+lat).toFixed(6) + ',' + (+lng).toFixed(6) : '';
function posTab_() { const b = book_(); let s = b.getSheetByName('Vi tri'); if (!s) { s = b.insertSheet('Vi tri'); s.getRange(1, 1, 1, 5).setValues([['Thời gian', 'Nguồn', 'Vĩ độ', 'Kinh độ', 'Sai số m']]).setFontWeight('bold'); s.setFrozenRows(1); s.getRange('A:B').setNumberFormat('@'); } return s; }
function dayKey_(t) { const m = String(t).match(/(\d{2})\/(\d{2})\/(\d{4})/); return m ? m[3] + m[2] + m[1] : ''; }
function curKy_(v) { let k = ''; v.forEach(r => { const x = kyTxt_(r[0]); if (x && kyKey_(x) > kyKey_(k)) k = x; }); return k; }
function kyKey_(k) { const m = String(k).match(/(\d{1,2})\/(\d{4})/); return m ? +m[2] * 100 + +m[1] : 0; }

function agentByPin_(pin) {
  pin = String(pin || '').trim();
  if (!pin) throw new Error('Nhập mã PIN');
  const a = agents_(true).find(x => x.pin === pin);
  if (!a || !a.on) throw new Error('Mã PIN không đúng hoặc đã bị khóa');
  return a;
}
// ---------- tuyến (anh Sơn sắp): tab "Tuyen" Nguồn · Tuyến · Thứ tự · Mã KH · Tên KH · Địa chỉ ----------
function routeTab_() { const b = book_(); let s = b.getSheetByName('Tuyen'); if (!s) { s = b.insertSheet('Tuyen'); s.getRange(1, 1, 1, 6).setValues([['Nguồn', 'Tuyến', 'Thứ tự', 'Mã KH', 'Tên KH', 'Địa chỉ']]).setFontWeight('bold'); s.setFrozenRows(1); s.getRange('A:B').setNumberFormat('@'); s.getRange('D:F').setNumberFormat('@'); } return s; }
// lô đại lý gửi anh Sơn (Nhận lô của Sổ Điện Sơn lấy về)
const INBOX_HEAD = ['Thời gian', 'Nguồn', 'Lô', 'Mã KH', 'Số tiền', 'Đại lý', 'Anh nhận'];
function inboxTab_() { const b = book_(); let s = b.getSheetByName('Lo gui'); if (!s) { s = b.insertSheet('Lo gui'); s.getRange(1, 1, 1, 7).setValues([INBOX_HEAD]).setFontWeight('bold'); s.setFrozenRows(1); s.getRange('A:D').setNumberFormat('@'); s.getRange('G:G').setNumberFormat('@'); } return s; }
function lotDay_() { const m = Utilities.formatDate(new Date(), TZ, 'dd/MM/yyyy').split('/'); return +m[0] + '.' + +m[1] + '.' + m[2].slice(2); }
// Đọc cả tab của một đại lý, có thể lấy từ cache (chỉ cho đường chỉ xem)
function rowsOf_(src, mayCache) {
  if (mayCache) { const hit = cacheGet_('rw' + src); if (hit) return hit; }
  const v = rows_(agentTab_(src)); if (mayCache) cachePut_('rw' + src, v); return v;
}
function routes_(src, mayCache) {
  if (mayCache) { const hit = cacheGet_('rt' + src); if (hit) return hit; }
  const o = routesRaw_(src); cachePut_('rt' + src, o); return o;
}
function routesRaw_(src) { const s = routeTab_(), n = s.getLastRow(), m = {}; if (n < 2) return m;
  s.getRange(2, 1, n - 1, 6).getValues().forEach(r => { if (src && norm_(r[0]) !== src) return; const c = String(r[3]).trim().toUpperCase(); if (c) m[c] = { t: String(r[1]).trim(), o: +r[2] || 0, name: String(r[4]).trim(), addr: String(r[5]).trim() }; }); return m; }
// chép Tuyến + Thứ tự từ tab Tuyen sang tab cước của đại lý (cột O, P) để anh xem ngay trên tab đó
function mirror_(src) {
  const s = agentTab_(src), n = s.getLastRow(); if (n < 2) return 0; const R = routes_(src), c0 = HEAD.indexOf('Tuyến') + 1;
  const codes = s.getRange(2, 2, n - 1, 1).getValues(); let k = 0;
  const out = codes.map(r => { const q = R[String(r[0]).trim().toUpperCase()]; if (q) k++; return q ? [q.t, q.o || ''] : ['', '']; });
  s.getRange(2, c0, n - 1, 2).setValues(out); return k;
}
// nguồn "cố định": tab đại lý = toàn bộ danh sách tuyến, sắp theo thứ tự, cước anh tự cập nhật
const fixed_ = () => { try { return JSON.parse(P.getProperty('fixed') || '[]'); } catch (e) { return []; } };
const isFixed_ = src => fixed_().includes(src);
function layout_(src, ky, keep) {
  const s = agentTab_(src), v = rows_(s), R = routes_(src), old = {};
  v.forEach(r => { const c = String(r[1]).trim().toUpperCase(); if (!c) return; const o = old[c] || (old[c] = {});
    if (String(r[2]).trim()) o.name = String(r[2]).trim(); if (String(r[7]).trim()) o.addr = String(r[7]).trim(); if (String(r[8]).trim()) o.geo = String(r[8]).trim();
    if (keep && kyTxt_(r[0]) === ky) o.row = r; });
  const codes = Object.keys(R).sort((a, b) => (R[a].o || 1e9) - (R[b].o || 1e9) || a.localeCompare(b));
  const out = codes.map(c => { const q = R[c], o = old[c] || {}, k = o.row;
    const row = k ? k.slice(0, HEAD.length) : Array(HEAD.length).fill('');
    row[0] = ky; row[1] = c; row[2] = o.name || q.name || ''; row[7] = o.addr || q.addr || ''; row[8] = o.geo || '';
    row[C_TUYEN] = q.t; row[C_TUYEN + 1] = q.o || ''; return row; });
  const n = s.getLastRow(); if (n > 1) s.getRange(2, 1, n - 1, HEAD.length).clearContent();
  if (out.length) s.getRange(2, 1, out.length, HEAD.length).setValues(out);
  const f = fixed_(); if (!f.includes(src)) { f.push(src); P.setProperty('fixed', JSON.stringify(f)); }
  return out.length;
}
// ---------- Nợ kỳ trước (17/12): giữ nhà chưa thu của kỳ vừa đóng để đại lý còn thu bù; chỉ giữ 2 kỳ (kỳ này + kỳ trước) ----------
const PREV_HEAD = ['Kỳ', 'Nguồn', 'Mã KH', 'Tên KH', 'Số tiền', 'Trạng thái', 'Giờ thu', 'Địa chỉ', 'Tuyến', 'Thứ tự', 'Ghi chú', 'Vào sổ'];
function prevTab_() { const b = book_(); let s = b.getSheetByName('Ky truoc'); if (!s) { s = b.insertSheet('Ky truoc'); s.getRange(1, 1, 1, PREV_HEAD.length).setValues([PREV_HEAD]).setFontWeight('bold'); s.setFrozenRows(1); s.getRange('A:D').setNumberFormat('@'); s.getRange('G:L').setNumberFormat('@'); } return s; }
// trước khi sang kỳ mới: chép nhà CHƯA THU (có cước, chưa Đã thu / Đã TT / Không thu / Khách nợ) của kỳ cũ sang tab "Ky truoc"; bỏ dòng của kỳ cũ hơn
function archiveKy_(src, oldKy) {
  if (!oldKy) return 0; const s = agentTab_(src), R = routes_(src), pt = prevTab_(), n = pt.getLastRow();
  let keep = n > 1 ? pt.getRange(2, 1, n - 1, PREV_HEAD.length).getValues() : [];
  // nợ kỳ cũ hơn CHƯA thu (anh Sơn 26/12): nếu cùng mã kỳ vừa đóng cũng chưa thu → cộng gộp thành 1 dòng ở kỳ vừa đóng
  const older = {}; keep.forEach(r => { if (String(r[1]).trim().toUpperCase() !== src || kyTxt_(r[0]) === oldKy || String(r[5]).trim() === DONE || !(+r[4] > 0)) return; const c = String(r[2]).trim().toUpperCase(); (older[c] = older[c] || []).push(r); });
  keep = keep.filter(r => !(String(r[1]).trim().toUpperCase() === src && kyTxt_(r[0]) !== oldKy));   // đại lý này: chỉ giữ đúng kỳ vừa đóng
  const have = new Set(keep.filter(r => String(r[1]).trim().toUpperCase() === src && kyTxt_(r[0]) === oldKy).map(r => String(r[2]).trim().toUpperCase()));
  const add = []; rows_(s).forEach(r => { const c = String(r[1]).trim().toUpperCase(); if (!c || kyTxt_(r[0]) !== oldKy || have.has(c)) return;
    const st = String(r[4]).trim(); if (!(+r[3] > 0) || st === DONE || st === PAID || st === SKIP || st === OWE) return; const q = R[c] || {};
    let amt = +r[3], note = String(r[6] || ''); const ol = older[c]; if (ol) { const sum = ol.reduce((t, x) => t + (+x[4] || 0), 0); amt += sum; note = (note ? note + ' · ' : '') + 'Gồm nợ ' + ol.map(x => kyTxt_(x[0]) + ' ' + (+x[4] || 0)).join(', '); }
    add.push([oldKy, src, c, String(r[2]), amt, '', '', String(r[7]) || q.addr || '', q.t || String(r[C_TUYEN] || ''), q.o || r[C_TUYEN + 1] || '', note, '']); });
  const all = keep.concat(add), n2 = pt.getLastRow();
  if (n2 > 1) pt.getRange(2, 1, n2 - 1, PREV_HEAD.length).clearContent();
  if (all.length) pt.getRange(2, 1, all.length, PREV_HEAD.length).setValues(all);
  return add.length;
}
// danh sách nợ kỳ trước của 1 nguồn: tab "Ky truoc" (nguồn cố định, sau Sang kỳ mới) hoặc các dòng kỳ trước còn nằm trong tab đại lý (nguồn thường)
function prevRows_(src) {
  const pt = prevTab_(), n = pt.getLastRow(), out = [], seen = {};
  if (n > 1) pt.getRange(2, 1, n - 1, PREV_HEAD.length).getValues().forEach((r, i) => { if (String(r[1]).trim().toUpperCase() !== src || !String(r[2]).trim()) return;
    const c = String(r[2]).trim().toUpperCase(); seen[kyTxt_(r[0]) + c] = 1;
    out.push({ ky: kyTxt_(r[0]), code: c, name: String(r[3]), amount: +r[4] || 0, done: String(r[5]).trim() === DONE, at: tTxt_(r[6]), addr: String(r[7]), route: String(r[8]), ord: +r[9] || 0, note: String(r[10]), mark: String(r[11] || ''), where: 'p', row: i + 2 }); });
  if (!isFixed_(src)) { const v = rows_(agentTab_(src)), cur = curKy_(v); let pk = ''; v.forEach(r => { const k = kyTxt_(r[0]); if (k && k !== cur && kyKey_(k) > kyKey_(pk)) pk = k; });
    if (pk) v.forEach((r, i) => { const c = String(r[1]).trim().toUpperCase(); if (!c || kyTxt_(r[0]) !== pk || seen[pk + c]) return; const st = String(r[4]).trim();
      if (!(+r[3] > 0) || st === PAID || st === SKIP || st === OWE) return;
      out.push({ ky: pk, code: c, name: String(r[2]), amount: +r[3], done: st === DONE, at: tTxt_(r[5]), addr: String(r[7]), route: String(r[C_TUYEN] || ''), ord: +r[C_TUYEN + 1] || 0, note: String(r[6]), mark: String(r[C_SO] || ''), where: 'a', row: i + 2 }); }); }
  return out;
}
function prevView_(a) { const rows = prevRows_(a.src).filter(r => r.amount > 0), left = rows.filter(r => !r.done);
  return { agent: { name: a.name, src: a.src }, prev: { ky: rows.length ? rows[0].ky : '', n: left.length, sum: left.reduce((t, r) => t + r.amount, 0), rows } }; }
function view_(a, ky, mayCache) {
  const v = rowsOf_(a.src, mayCache); ky = ky || curKy_(v);
  // Tuyến cố định cả tháng và chỉ dùng để hiện thứ tự / tên / địa chỉ, nên lấy
  // từ cache được kể cả ở cuối lệnh ghi. Riêng rowsOf_ thì phải tươi, vì lệnh
  // ghi vừa sửa đúng tab đó.
  const list = [], R = routes_(a.src, true);
  v.forEach((r, i) => { if (kyTxt_(r[0]) !== ky || !String(r[1]).trim()) return; const wo = wasOwe_(r), owe = r[4] === OWE, done = r[4] === DONE;
    // khách nợ: luôn hiện (kể cả sổ tổng đã làm / cước về 0) tới khi đại lý bấm Đã thu; đã thu + sổ tổng đã làm → ẩn
    if (wo && done && soPaidNote_(r)) return;
    list.push({ row: i + 2, code: String(r[1]).trim(), name: String(r[2]), amount: (+r[3] || 0) || (wo ? +r[C_NO] || 0 : 0), done, paid: r[4] === PAID, skip: r[4] === SKIP, owe, owed: wo, at: tTxt_(r[5]), note: String(r[6]), addr: String(r[7]), geo: String(r[8]), appt: tTxt_(r[9]), absent: +r[11] || 0, sent: String(r[12] || ''), vtp: tTxt_(r[13]), so: /^Vào sổ/.test(String(r[C_SO] || '')) ? String(r[C_SO]) : '', soWait: soQ_(r[C_SO]) ? String(r[C_SO]).slice(7, 12) : '' }); });
  for (let i = list.length - 1; i >= 0; i--) { const x = list[i]; if (!(x.amount > 0) && !x.done && !x.paid && !x.owe) list.splice(i, 1); }
  list.forEach(x => { const q = R[x.code.toUpperCase()]; if (q) { x.route = q.t; x.ord = q.o; if (!x.name && q.name) x.name = q.name; if (!x.addr && q.addr) x.addr = q.addr; } });
  return { agent: { name: a.name, src: a.src, phone: a.phone }, ky, rows: list };
}
const wasOwe_ = r => r[4] === OWE || +r[C_NO] > 0 || / NO /.test(' ' + String(r[12] || '') + ' ');
const soPaidNote_ = r => /Sổ tổng: /.test(String(r[6] || ''));
// ---------- tự ghi mã đã thu vào sổ tổng (để khách thanh toán luôn) ----------
// mức tối thiểu theo nguồn (anh Sơn 17/12): THUAN, HUNG ≥200k · các đại lý còn lại ≥250k. Đổi bằng property 'soMin' (JSON).
const SO_MIN = { THUAN: 200000, HUNG: 200000, KHA: 250000, SANG: 250000, HUY: 250000, TUNG: 250000, TRI: 250000, NAM: 250000 };
function soMin_(src) { let m = SO_MIN; try { const x = JSON.parse(P.getProperty('soMin') || 'null'); if (x) m = x; } catch (e) { } return m[src] == null ? null : +m[src]; }
function tierOf_(src, day) { if (src === 'HUY') return 3; if (src === 'HUNG' || src === 'TUNG') return 2; return ['KHA', 'SANG', 'THUAN', 'TRI', 'NAM'].includes(src) && day <= 4 ? 3 : 2; }
function fRate_(a, t) { if (a < 400000) return 0.005; if (t == 2) return 0.006; return a < 1000000 ? 0.006 : 0.01; }
function soSheet_() { const id = soId_(); if (!id) throw new Error('chưa có link sổ tổng'); return SpreadsheetApp.openById(id).getSheets()[0]; }
// chèn 1 mã vào lô "NGUỒN d.m.yy" của sổ tổng (xếp tiền tăng dần trong lô; lô mới thì chèn trước dòng tổng), ghi cột F theo bậc
function soAdd_(src, code, amt) {
  const s = soSheet_(), last = s.getLastRow(), v = last ? s.getRange(1, 1, last, 3).getValues() : [], f = last ? s.getRange(1, 3, last, 1).getFormulas() : [];
  code = String(code).trim().toUpperCase();
  if (v.some(r => String(r[1]).trim().toUpperCase() === code)) return 'Có sẵn trong sổ';
  let tr = 0; for (let i = last - 1; i >= 0; i--) if (/^=SUM\(/i.test(f[i][0])) { tr = i + 1; break; }
  const lot = src + ' ' + lotDay_(), day = +Utilities.formatDate(new Date(), TZ, 'dd'), isLot = r => String(r[0]).trim().toUpperCase() === lot && /^[A-Z]{2}\d{8,}/.test(String(r[1]).trim());
  let first = 0, lastL = 0; v.forEach((r, i) => { if (isLot(r) && (!tr || i + 1 < tr)) { if (!first) first = i + 1; lastL = i + 1; } });
  let at;
  if (first) { at = lastL + 1; for (let i = first; i <= lastL; i++) if (isLot(v[i - 1]) && +v[i - 1][2] > amt) { at = i; break; } }
  else at = tr || last + 1;
  if (at <= last) s.insertRowBefore(at);
  if (at > 1) s.getRange(at - 1, 1, 1, 7).copyTo(s.getRange(at, 1, 1, 7), SpreadsheetApp.CopyPasteType.PASTE_FORMAT, false);
  s.getRange(at, 1, 1, 4).setBackground(null); s.getRange(at, 3).setNumberFormat('#,##0'); s.getRange(at, 5, 1, 2).setNumberFormat('0.0%');
  s.getRange(at, 1, 1, 3).setValues([[lot, code, amt]]); s.getRange(at, 6).setValue(fRate_(amt, tierOf_(src, day)));
  if (tr) { const ntr = tr + 1; s.getRange(ntr, 3).setFormula('=SUM(C1:C' + (ntr - 1) + ')'); if (/^=SUM\(/i.test(s.getRange(ntr, 7).getFormula())) s.getRange(ntr, 7).setFormula('=SUM(G1:G' + (ntr - 1) + ')'); }
  else { const ntr = at + 1; s.getRange(ntr, 3).setFormula('=SUM(C1:C' + at + ')'); s.getRange(ntr, 7).setFormula('=SUM(G1:G' + at + ')'); s.getRange(ntr, 3, 1, 5).setNumberFormat('#,##0'); }
  return 'Vào sổ ' + lot + ' ' + now_().slice(11);
}
// gỡ mã đã tự ghi khỏi sổ tổng (khi đại lý hủy "đã thu" / trả VTP) — chỉ khi chưa có khách (D, E, H trống)
function soDel_(code) {
  const s = soSheet_(), last = s.getLastRow(), v = last ? s.getRange(1, 1, last, 8).getValues() : []; code = String(code).trim().toUpperCase();
  for (let i = 0; i < v.length; i++) if (String(v[i][1]).trim().toUpperCase() === code) {
    if (String(v[i][3]).trim() || String(v[i][4]).trim() || String(v[i][7]).trim()) throw new Error('Mã đã giao khách trên sổ tổng (' + (String(v[i][3]).trim() || String(v[i][7]).trim()) + '), không hủy được — báo anh Sơn');
    s.deleteRow(i + 1); return true; }
  return false;
}
// sau khi đại lý bấm Đã thu: đủ mức thì tự ghi vào sổ tổng; lỗi thì ghi "Lỗi sổ" để thử lại khi đồng bộ
const SO_WAIT = 10 * 60 * 1000;   // chờ 10 phút sau khi bấm Đã thu mới ghi sổ (cho đại lý kịp hủy nếu bấm nhầm)
const soQ_ = v => { const m = String(v || '').match(/^Chờ sổ .*\[(\d+)\]$/); return m ? +m[1] : 0; };   // thời điểm hẹn ghi (ms)
// nợ kỳ trước ĐÃ THU của cùng mã (chưa gộp vào sổ) cộng với cước kỳ này → 1 dòng sổ (anh Sơn 17/12)
function prevFor_(src, code, beforeKy, withMarked) {
  code = String(code).trim().toUpperCase(); const out = [], lim = kyKey_(beforeKy || '');
  const pt = book_().getSheetByName('Ky truoc');
  if (pt && pt.getLastRow() > 1) pt.getRange(2, 1, pt.getLastRow() - 1, PREV_HEAD.length).getValues().forEach((r, i) => { if (String(r[1]).trim().toUpperCase() !== src || String(r[2]).trim().toUpperCase() !== code || String(r[5]).trim() !== DONE) return;
    if (lim && kyKey_(kyTxt_(r[0])) >= lim) return; const mark = String(r[11] || '').trim(); if (mark && !withMarked) return; out.push({ where: 'p', row: i + 2, amount: +r[4] || 0, mark }); });
  if (!isFixed_(src)) rows_(agentTab_(src)).forEach((r, i) => { if (String(r[1]).trim().toUpperCase() !== code || r[4] !== DONE || !lim || kyKey_(kyTxt_(r[0])) >= lim) return;
    const mark = /^Gộp sổ/.test(String(r[C_SO] || '')) ? String(r[C_SO]) : ''; if (!withMarked && (String(r[C_SO] || '').trim() || false)) return; out.push({ where: 'a', row: i + 2, amount: +r[3] || 0, mark }); });
  return out;
}
const prevMark_ = (src, x, text) => { if (x.where === 'p') prevTab_().getRange(x.row, 12).setValue(text); else agentTab_(src).getRange(x.row, C_SO + 1).setValue(text); };
const soAmt_ = (src, r) => (+r[3] || 0) + prevFor_(src, r[1], kyTxt_(r[0])).reduce((t, x) => t + x.amount, 0);
const soOk_ = (src, r) => { const min = soMin_(src); return min != null && !wasOwe_(r) && soAmt_(src, r) >= min; };
function soQueue_(src, s, i, r) {
  if (!soOk_(src, r) || String(r[C_SO] || '').trim()) return;
  const due = Date.now() + SO_WAIT; s.getRange(i, C_SO + 1).setValue('Chờ sổ ' + Utilities.formatDate(new Date(due), TZ, 'HH:mm') + ' [' + due + ']'); P.setProperty('soPend', '1');
}
// ghi các mã đã tới giờ (và thử lại mã lỗi) — chạy sau mỗi lệnh từ app (≤1 lần/phút) + trình kích hoạt soFlush 5 phút/lần
function soFlush_() {
  let left = 0, done = 0;
  agents_().forEach(a => { const s = agentTab_(a.src), rows = rows_(s);
    rows.forEach((r, i) => { const q = String(r[C_SO] || '');
      if (r[4] === OWE) {   // khách nợ đã tự ghi ngay lúc bấm; chỉ thử lại nếu lần đó lỗi
        if (!/^Lỗi sổ/.test(q)) return; const min = soMin_(a.src); if (min == null || (+r[3] || 0) < min) return;
        let t; try { t = soAdd_(a.src, String(r[1]).trim().toUpperCase(), +r[3] || 0); } catch (e) { t = 'Lỗi sổ: ' + String(e.message).slice(0, 80); }
        s.getRange(i + 2, C_SO + 1).setValue(t); if (/^Lỗi/.test(t)) left++; else done++; return; }
      if (r[4] !== DONE) return; const due = soQ_(q), err = /^Lỗi sổ/.test(q); if (!due && !err) return;
      if (due && due > Date.now()) { left++; return; } const t = soAuto_(a.src, s, i + 2, r); if (/^Lỗi/.test(t || '')) left++; else done++; }); });
  const pt = book_().getSheetByName('Ky truoc');
  if (pt && pt.getLastRow() > 1) pt.getRange(2, 1, pt.getLastRow() - 1, PREV_HEAD.length).getValues().forEach((r, i) => { const q = String(r[11] || ''); if (String(r[5]).trim() !== DONE) return; const due = soQ_(q), err = /^Lỗi sổ/.test(q); if (!due && !err) return;
    if (due && due > Date.now()) { left++; return; } let t; try { t = soAdd_(String(r[1]).trim().toUpperCase(), r[2], +r[4] || 0); } catch (e) { t = 'Lỗi sổ: ' + String(e.message).slice(0, 80); }
    pt.getRange(i + 2, 12).setValue(t); if (/^Lỗi/.test(t)) left++; else done++; });
  if (left) P.setProperty('soPend', '1'); else P.deleteProperty('soPend');
  return { done, left };
}
function soFlushMaybe_() {
  if (!P.getProperty('soPend')) return; const last = +P.getProperty('flushAt') || 0; if (Date.now() - last < 60 * 1000) return;
  P.setProperty('flushAt', String(Date.now())); locked_(soFlush_);
}
// Trình kích hoạt theo giờ. Trước đây chạy vô điều kiện: đọc tab của cả 9 đại lý
// mất ~8 giây, 5 phút/lần, suốt đêm, dù chẳng có mã nào chờ lên sổ. Giờ không có
// gì chờ thì thoát ngay (soFlushMaybe_ vẫn lo phần trong ngày).
function soFlush() {
  if (!P.getProperty('soPend')) return;
  P.setProperty('flushAt', String(Date.now())); return locked_(soFlush_);
}
function soAuto_(src, s, i, r) {
  if (!soOk_(src, r) || String(r[C_SO] || '').trim() && !/^(Lỗi sổ|Chờ sổ)/.test(String(r[C_SO]))) return;
  const prv = prevFor_(src, r[1], kyTxt_(r[0])), amt = (+r[3] || 0) + prv.reduce((t, x) => t + x.amount, 0);
  let t; try { t = soAdd_(src, r[1], amt); } catch (e) { t = 'Lỗi sổ: ' + String(e.message).slice(0, 80); }
  if (/^Vào sổ/.test(t)) prv.forEach(x => prevMark_(src, x, 'Gộp sổ ' + now_().slice(0, 10)));
  s.getRange(i, C_SO + 1).setValue(t); return t;
}
function soUndo_(s, i, r, src) { if (/^Vào sổ/.test(String(r[C_SO] || ''))) { soDel_(r[1]); if (src) prevFor_(src, r[1], kyTxt_(r[0]), true).forEach(x => { if (/^Gộp sổ/.test(x.mark)) prevMark_(src, x, ''); }); } if (String(r[C_SO] || '').trim()) s.getRange(i, C_SO + 1).setValue(''); }

// ---------- đối chiếu sổ tổng tháng ----------
function soId_() { const m = String(P.getProperty('so') || '').match(/\/d\/([a-zA-Z0-9_-]{20,})/) || String(P.getProperty('so') || '').match(/^([a-zA-Z0-9_-]{20,})$/); return m ? m[1] : ''; }
function sync_(force) {
  const id = soId_(); if (!id) return { skipped: 'chưa có link sổ tổng' };
  const last = +P.getProperty('syncAt') || 0; if (!force && Date.now() - last < 5 * 60 * 1000) return { skipped: 'vừa đồng bộ' };
  P.setProperty('syncAt', String(Date.now()));
  let v; try { const sh = SpreadsheetApp.openById(id).getSheets()[0], n = sh.getLastRow(); v = n ? sh.getRange(1, 1, n, 5).getValues() : []; P.deleteProperty('syncErr'); }
  catch (e) { P.setProperty('syncErr', 'Không mở được sổ tổng: ' + e.message); return { err: e.message }; }
  const paid = {};
  v.forEach(r => { const c = String(r[1]).trim().toUpperCase(), d = String(r[3]).trim(); if (/^[A-Z]{2}\d{8,}/.test(c) && d && String(r[4]).trim() !== '') paid[c] = d; });
  let marked = 0;
  agents_().forEach(a => { const s = agentTab_(a.src), rows = rows_(s), ky = curKy_(rows);
    rows.forEach((r, i) => { const c = String(r[1]).trim().toUpperCase(); if (kyTxt_(r[0]) !== ky) return;
      if (paid[c] && (r[4] === OWE || (r[4] === DONE && wasOwe_(r))) && !soPaidNote_(r)) { s.getRange(i + 2, 7).setValue(String(r[6] ? r[6] + ' · ' : '') + 'Sổ tổng: ' + paid[c] + ' đã làm'); return; }
      if (r[4] === DONE || r[4] === PAID || r[4] === OWE || !paid[c]) return;
      s.getRange(i + 2, 4, 1, 4).setValues([[0, PAID, now_(), String(r[6] ? r[6] + ' · ' : '') + 'Sổ tổng: ' + paid[c] + ' đã làm, cước cũ ' + r[3]]]); marked++; }); });
  P.setProperty('syncInfo', JSON.stringify({ at: now_(), marked, paid: Object.keys(paid).length }));
  return { marked, paid: Object.keys(paid).length };
}
function findRow_(s, ky, code) {
  const v = rows_(s); code = String(code).trim().toUpperCase();
  for (let i = 0; i < v.length; i++) if (kyTxt_(v[i][0]) === ky && String(v[i][1]).trim().toUpperCase() === code) return { i: i + 2, r: v[i] };
  throw new Error('Không thấy mã ' + code);
}
// ===== Cache 15 giây cho đường CHỈ XEM =====
// Đo 16/12: đọc tab Dai ly 762 ms · rows_ tab TRI (2147 dòng) 408 ms · routes_ 500 ms.
// Mọi lệnh có GHI đều đi qua locked_, và locked_ tăng số đời cache khi xong —
// nên vừa ghi xong là cache cũ hết hiệu lực ngay, không cần nhớ xóa từng chỗ.
// JSON làm mất kiểu Date (cột Kỳ, Giờ thu), nên phải gói lại và trả đúng kiểu.
// Tắt khẩn cấp: thuộc tính CACHE_OFF = 1.
const CACHE_S = 15;
function cacheOn_() { return P.getProperty('CACHE_OFF') !== '1'; }
function cGen_() { return P.getProperty('cgen') || '0'; }
function cBump_() { try { P.setProperty('cgen', String((+cGen_() || 0) + 1)); } catch (e) {} }
function cKey_(id) { return 'td' + cGen_() + '_' + id; }
function cachePut_(id, data) {
  if (!cacheOn_()) return;
  try {
    const str = JSON.stringify(data, function (k, v) { const raw = this[k]; return raw instanceof Date ? { __d: raw.getTime() } : v; });
    const c = CacheService.getScriptCache(), o = {}; let n = 0;
    for (let i = 0; i < str.length; i += 90000) { o[cKey_(id) + '_' + n] = str.slice(i, i + 90000); n++; }
    if (n > 10) return;
    o[cKey_(id) + '_n'] = String(n);
    c.putAll(o, CACHE_S);
  } catch (e) {}
}
function cacheGet_(id) {
  if (!cacheOn_()) return null;
  try {
    const c = CacheService.getScriptCache(), n = +c.get(cKey_(id) + '_n'); if (!n) return null;
    const ks = []; for (let i = 0; i < n; i++) ks.push(cKey_(id) + '_' + i);
    const g = c.getAll(ks); let str = '';
    for (let i = 0; i < n; i++) { if (g[ks[i]] == null) return null; str += g[ks[i]]; }
    return JSON.parse(str, function (k, v) { return (v && typeof v === 'object' && typeof v.__d === 'number') ? new Date(v.__d) : v; });
  } catch (e) { return null; }
}

function locked_(fn) { const l = LockService.getScriptLock(); l.waitLock(20000); try { return fn(); } finally { cBump_(); l.releaseLock(); } }
function admin_(b) { if (String(b.key || '') !== MA_QUAN_LY) throw new Error('Sai mã quản lý'); }

// QUAN TRỌNG — hạn mức: tài khoản gmail chỉ được 90 PHÚT chạy trình kích hoạt
// mỗi ngày, tính chung mọi script. Đo sáng 17/12: syncTick 9,4 giây × 288 lần =
// 45 phút, soFlush 8,2 giây × 288 lần = 39 phút, ping cookie 4 phút → 88 phút,
// sát trần. Hết hạn mức là mọi việc nền chết: hết đối chiếu sổ tổng, hết giữ
// phiên otpsms. Nên hai việc nền dưới đây phải tự biết lúc nào không cần chạy.
function trongGio_() { const h = +Utilities.formatDate(new Date(), TZ, 'H'); return h >= 5 && h < 21; }

// Chạy nền 10 phút/lần, chỉ trong giờ làm. Cài một lần: chạy setupSync().
function syncTick() {
  if (!trongGio_()) return;   // đêm không ai đi thu, đối chiếu làm gì
  try { locked_(() => sync_(true)); } catch (e) { P.setProperty('syncErr', String(e && e.message || e)); }
}
function setupSync() {
  ScriptApp.getProjectTriggers().forEach(t => { if (t.getHandlerFunction() === 'syncTick') ScriptApp.deleteTrigger(t); });
  ScriptApp.newTrigger('syncTick').timeBased().everyMinutes(10).create();
  syncTick();
  Logger.log('Đã đặt đồng bộ sổ tổng 10 phút/lần, chỉ chạy trong 5h–21h.' + String.fromCharCode(10) + (P.getProperty('syncInfo') || ''));
}

const API = {
  // ----- đại lý -----
  // sync_ (đối chiếu sổ tổng) nặng ~4 giây và chẳng liên quan tới người đang bấm,
  // nên đẩy sang trình kích hoạt syncTick chạy nền 5 phút/lần. Chỉ khi nền chết
  // quá 30 phút thì login mới gánh — để không bao giờ im lặng ngừng đối chiếu.
  login(b) {
    const a = agentByPin_(b.pin);
    // Nhớ cả lần THỬ, không chỉ lần chạy được: sync_ thoát sớm khi chưa có link
    // sổ tổng hoặc lỗi, lúc đó syncAt không đổi — không nhớ thì login nào cũng
    // rơi vào nhánh này, vừa chậm vừa xóa sạch cache.
    const now = Date.now();
    if (now - (+P.getProperty('syncAt') || 0) > 30 * 60 * 1000 && now - (+P.getProperty('syncTry') || 0) > 30 * 60 * 1000) {
      P.setProperty('syncTry', String(now));
      try { locked_(() => sync_(true)); } catch (e) { }
    }
    return view_(a, b.ky, true);
  },
  done(b) {
    const a = agentByPin_(b.pin);
    return locked_(() => { const s = agentTab_(a.src), x = findRow_(s, b.ky, b.code);
      if (x.r[4] !== DONE) { s.getRange(x.i, 5, 1, 2).setValues([[DONE, now_()]]); soQueue_(a.src, s, x.i, x.r); }
      const g = geo_(b.lat, b.lng); if (g) { s.getRange(x.i, 11).setValue(g); if (!String(x.r[8]).trim()) s.getRange(x.i, 9).setValue(g); }
      if (String(x.r[9]).trim()) s.getRange(x.i, 10).setValue('');
      if (b.name != null && String(b.name).trim() && !String(x.r[2]).trim()) s.getRange(x.i, 3).setValue(String(b.name).trim());
      return view_(a, b.ky); });
  },
  // đại lý báo đã trả hóa đơn trên ViettelPay Pro (chưa thu thì tính luôn là đã thu)
  vtp(b) {
    const a = agentByPin_(b.pin);
    return locked_(() => { const s = agentTab_(a.src), x = findRow_(s, b.ky, b.code), t = now_();
      soUndo_(s, x.i, x.r, a.src);
      if (x.r[4] !== DONE && x.r[4] !== PAID) s.getRange(x.i, 5, 1, 2).setValues([[DONE, t]]);
      s.getRange(x.i, 14).setValue(t);
      if (String(x.r[9]).trim()) s.getRange(x.i, 10).setValue('');
      return view_(a, b.ky); });
  },
  // đại lý báo không thu nhà này (kỳ này): trạng thái "Không thu" + lý do; "Hủy" (undo) để thu lại
  skip(b) {
    const a = agentByPin_(b.pin);
    return locked_(() => { const s = agentTab_(a.src), x = findRow_(s, b.ky, b.code);
      if (x.r[4] === DONE || x.r[4] === PAID) throw new Error('Mã này đã thu rồi');
      if (String(x.r[12] || '').trim()) throw new Error('Mã đã gửi anh Sơn thanh toán, không đổi sang "Không thu" được — báo anh Sơn');
      const why = String(b.reason || '').trim().slice(0, 80);
      s.getRange(x.i, 5, 1, 3).setValues([[SKIP, now_(), 'Không thu' + (why ? ': ' + why : '')]]);
      if (String(x.r[9]).trim()) s.getRange(x.i, 10).setValue('');
      return view_(a, b.ky); });
  },
  undo(b) {
    const a = agentByPin_(b.pin);
    return locked_(() => { const s = agentTab_(a.src), x = findRow_(s, b.ky, b.code);
      if (String(x.r[12] || '').trim()) throw new Error('Mã đã gửi anh Sơn (' + x.r[12] + '), không hủy được — báo anh Sơn');
      soUndo_(s, x.i, x.r, a.src);
      s.getRange(x.i, 5, 1, 2).setValues([['', '']]);
      s.getRange(x.i, 7).setValue(x.r[4] === SKIP ? '' : String(x.r[6] ? x.r[6] + ' · ' : '') + 'Hủy thu ' + now_());
      return view_(a, b.ky); });
  },
  setName(b) {
    const a = agentByPin_(b.pin);
    return locked_(() => { const s = agentTab_(a.src), x = findRow_(s, b.ky, b.code);
      s.getRange(x.i, 3).setValue(String(b.name || '').trim()); return view_(a, b.ky); });
  },
  // lưu tọa độ nhà khách (bấm "Lưu vị trí nhà" khi đứng trước nhà)
  setLoc(b) {
    const a = agentByPin_(b.pin), g = geo_(b.lat, b.lng); if (!g) throw new Error('Chưa có tọa độ');
    return locked_(() => { const s = agentTab_(a.src), x = findRow_(s, b.ky, b.code); s.getRange(x.i, 9).setValue(g);
      if (b.addr != null && String(b.addr).trim()) s.getRange(x.i, 8).setValue(String(b.addr).trim()); return view_(a, b.ky); });
  },
  // khách hẹn: when "dd/MM/yyyy HH:mm" (rỗng = bỏ hẹn), note ghi chú
  setAppt(b) {
    const a = agentByPin_(b.pin), w = String(b.when || '').trim();
    if (w && !/^\d{2}\/\d{2}\/\d{4} \d{2}:\d{2}$/.test(w)) throw new Error('Giờ hẹn dạng dd/MM/yyyy HH:mm');
    return locked_(() => { const s = agentTab_(a.src), x = findRow_(s, b.ky, b.code); s.getRange(x.i, 10).setValue(w);
      if (w || b.note) s.getRange(x.i, 7).setValue(String(x.r[6] ? x.r[6] + ' · ' : '') + (w ? 'Hẹn ' + w : 'Bỏ hẹn') + (b.note ? ': ' + String(b.note).trim() : ''));
      return view_(a, b.ky); });
  },
  // nhà vắng: đếm số lần vắng trong kỳ
  absent(b) {
    const a = agentByPin_(b.pin);
    return locked_(() => { const s = agentTab_(a.src), x = findRow_(s, b.ky, b.code); s.getRange(x.i, 12).setValue((+x.r[11] || 0) + 1);
      s.getRange(x.i, 7).setValue(String(x.r[6] ? x.r[6] + ' · ' : '') + 'Vắng ' + now_()); return view_(a, b.ky); });
  },
  // vị trí người đi thu, gửi theo lô: pts [[ms, lat, lng, acc]]
  track(b) {
    const a = agentByPin_(b.pin), pts = (b.pts || []).filter(p => p && geo_(p[1], p[2])).slice(-500);
    if (!pts.length) return { saved: 0 };
    return locked_(() => { const s = posTab_();
      s.getRange(s.getLastRow() + 1, 1, pts.length, 5).setValues(pts.map(p => [Utilities.formatDate(new Date(+p[0] || Date.now()), TZ, 'dd/MM/yyyy HH:mm:ss'), a.src, +(+p[1]).toFixed(6), +(+p[2]).toFixed(6), Math.round(+p[3] || 0)]));
      const l = pts[pts.length - 1]; P.setProperty('last_' + a.src, JSON.stringify({ t: Utilities.formatDate(new Date(+l[0] || Date.now()), TZ, 'dd/MM/yyyy HH:mm'), geo: geo_(l[1], l[2]), acc: Math.round(+l[3] || 0) }));
      return { saved: pts.length }; });
  },
  // báo cáo thu theo ngày của đại lý (mọi kỳ), mới nhất trước
  report(b) {
    const a = agentByPin_(b.pin), v = rows_(agentTab_(a.src)), d = {};
    const addIt = (t, it) => { const k = dayKey_(t); if (!k) return; (d[k] = d[k] || { day: t.slice(0, 10), n: 0, sum: 0, items: [] }); d[k].n++; d[k].sum += it[2]; d[k].items.push(it); };
    v.forEach(r => { if (r[4] !== DONE) return; const t = tTxt_(r[5]); addIt(t, [String(r[1]), String(r[2]), +r[3] || 0, t.slice(11), String(r[7] || ''), kyTxt_(r[0]), String(r[12] || ''), tTxt_(r[13])]); });
    // nợ kỳ trước đã thu (tab Ky truoc) cũng vào báo cáo; đánh dấu "đã lên sổ" ở cột gửi để không gửi trùng cho anh Sơn
    prevRows_(a.src).forEach(r => { if (r.done && r.where === 'p' && r.at) addIt(r.at, [r.code, r.name, +r.amount || 0, r.at.slice(11), r.addr || '', r.ky, r.mark || 'nợ kỳ trước', '']); });
    return { days: Object.keys(d).sort().reverse().slice(0, Math.min(+b.limit || 62, 400)).map(k => { d[k].items.sort((x, y) => x[3] < y[3] ? -1 : 1); return d[k]; }) };
  },
  // khách nợ: đại lý gửi anh Sơn thanh toán trước (khách trả tiền sau).
  // Anh Sơn 2/1/2027: bấm nút này thì TỰ GHI VÀO SỔ TỔNG NGAY (đủ mức như Đã thu), KHÔNG gửi lô NO vào "Lo gui" nữa.
  owe(b) {
    const a = agentByPin_(b.pin);
    return locked_(() => { const s = agentTab_(a.src), x = findRow_(s, b.ky, b.code), c = String(x.r[1]).trim().toUpperCase();
      if (x.r[4] === DONE || x.r[4] === PAID) throw new Error('Mã này đã thu rồi');
      if (x.r[4] === SKIP) throw new Error('Mã đang "Không thu" — bỏ Không thu trước');
      if (String(x.r[12] || '').trim()) throw new Error('Mã đã gửi anh Sơn rồi (' + x.r[12] + ')');
      if (!(+x.r[3] > 0)) throw new Error('Mã chưa có cước');
      const lot = a.src + ' ' + lotDay_() + ' NO', t = now_(), amt = +x.r[3] || 0;
      s.getRange(x.i, 5, 1, 2).setValues([[OWE, t]]); s.getRange(x.i, 13).setValue(lot + ' ' + t.slice(11)); s.getRange(x.i, C_NO + 1).setValue(amt);
      // tự ghi vào sổ tổng NGAY nếu đủ mức tối thiểu (như Đã thu); lỗi thì ghi "Lỗi sổ" để soFlush thử lại
      const min = soMin_(a.src);
      if (min != null && amt >= min) {
        let r2; try { r2 = soAdd_(a.src, c, amt); } catch (e) { r2 = 'Lỗi sổ: ' + String(e.message).slice(0, 80); P.setProperty('soPend', '1'); }
        s.getRange(x.i, C_SO + 1).setValue(r2);
      }
      return view_(a, b.ky); });
  },
  // đại lý gửi các mã đã thu (chưa gửi) cho anh Sơn → tab "Lo gui"; lô tên "NGUỒN d.m.yy"
  send(b) {
    const a = agentByPin_(b.pin), want = new Set((b.codes || []).map(c => String(c).trim().toUpperCase()).filter(Boolean));
    if (!want.size) throw new Error('Chưa chọn mã nào');
    return locked_(() => { const s = agentTab_(a.src), v = rows_(s), lot = a.src + ' ' + lotDay_(), t = now_(), out = []; let skip = 0;
      v.forEach((r, i) => { const c = String(r[1]).trim().toUpperCase(); if (!want.has(c)) return; want.delete(c);
        if (r[4] !== DONE || String(r[12] || '').trim() || !(+r[3] > 0)) { skip++; return; }
        s.getRange(i + 2, 13).setValue(lot + ' ' + t.slice(11)); out.push([t, a.src, lot, c, +r[3], a.name, '']); });
      if (out.length) { const ib = inboxTab_(); ib.getRange(ib.getLastRow() + 1, 1, out.length, 7).setValues(out); }
      return { lot, n: out.length, sum: out.reduce((x, r) => x + r[4], 0), skip: skip + want.size }; });
  },
  // ----- chủ -----
  // sắp lại tab đại lý theo tuyến (bỏ dữ liệu cũ, giữ tên/địa chỉ/tọa độ nhà), đánh dấu nguồn cố định
  fixLayout(b) { admin_(b); const src = norm_(b.src), km = String(b.ky || '').trim().match(/^(\d{1,2})\/(\d{4})$/); if (!src || !km) throw new Error('Thiếu nguồn hoặc kỳ (MM/yyyy)');
    const ky = ('0' + km[1]).slice(-2) + '/' + km[2]; return locked_(() => ({ src, ky, n: layout_(src, ky, !!b.keep) })); },
  // nợ kỳ trước: xem + báo đã thu bù (không tự ghi sổ tổng — anh Sơn xem ở Sổ rồi duyệt)
  prev(b) { return prevView_(agentByPin_(b.pin)); },
  prevDone(b) { const a = agentByPin_(b.pin), code = String(b.code || '').trim().toUpperCase(), ky = String(b.ky || '').trim();
    return locked_(() => { const x = prevRows_(a.src).find(r => r.code === code && r.ky === ky); if (!x) throw new Error('Không thấy mã ' + code + ' kỳ ' + ky);
      if (!x.done) { if (x.where === 'p') prevTab_().getRange(x.row, 6, 1, 2).setValues([[DONE, now_()]]); else agentTab_(a.src).getRange(x.row, 5, 1, 2).setValues([[DONE, now_()]]);
        // ghi sổ tổng: gộp với cước kỳ này (nếu nhà đó kỳ này cũng có cước) rồi đủ mức thì tự ghi sau 10 phút
        const st = agentTab_(a.src), vv = rows_(st), cur = curKy_(vv), ci = vv.findIndex(r => kyTxt_(r[0]) === cur && String(r[1]).trim().toUpperCase() === code), cr = ci >= 0 && cur !== ky ? vv[ci] : null;
        if (cr && cr[4] === DONE) { const m = String(cr[C_SO] || '').trim(); if (!m) soQueue_(a.src, st, ci + 2, cr); else if (/^Vào sổ/.test(m)) prevMark_(a.src, { where: x.where, row: x.row }, 'Đã vào sổ riêng kỳ này, anh Sơn cộng tay'); }
        else if (!cr || !(+cr[3] > 0)) { const min = soMin_(a.src), r2 = x.where === 'a' ? Object.assign(st.getRange(x.row, 1, 1, HEAD.length).getValues()[0]) : null;
          if (x.where === 'a') soQueue_(a.src, st, x.row, r2);
          else if (min != null && x.amount >= min) { const due = Date.now() + SO_WAIT; prevMark_(a.src, x, 'Chờ sổ ' + Utilities.formatDate(new Date(due), TZ, 'HH:mm') + ' [' + due + ']'); P.setProperty('soPend', '1'); } } }
      return prevView_(a); }); },
  prevUndo(b) { const a = agentByPin_(b.pin), code = String(b.code || '').trim().toUpperCase(), ky = String(b.ky || '').trim();
    return locked_(() => { const x = prevRows_(a.src).find(r => r.code === code && r.ky === ky); if (!x) throw new Error('Không thấy mã ' + code + ' kỳ ' + ky);
      if (x.done) { if (/^(Vào sổ|Gộp sổ|Đã vào sổ)/.test(x.mark || '')) throw new Error('Mã này đã vào sổ tổng — báo anh Sơn để hủy');
        if (x.where === 'p') { const pt = prevTab_(); pt.getRange(x.row, 6, 1, 2).setValues([['', '']]); pt.getRange(x.row, 12).setValue(''); } else { const st = agentTab_(a.src); st.getRange(x.row, 5, 1, 2).setValues([['', '']]); if (/^Chờ sổ/.test(x.mark || '')) st.getRange(x.row, C_SO + 1).setValue(''); } }
      return prevView_(a); }); },
  // sang kỳ mới cho nguồn cố định: giữ danh sách + tên/địa chỉ/tọa độ, xóa cước và trạng thái
  newKy(b) { admin_(b); const km = String(b.ky || '').trim().match(/^(\d{1,2})\/(\d{4})$/); if (!km) throw new Error('Kỳ phải dạng MM/yyyy');
    const ky = ('0' + km[1]).slice(-2) + '/' + km[2], list = b.src ? [norm_(b.src)] : fixed_(); const o = {};
    return locked_(() => { const arch = {}; list.forEach(src => { if (!isFixed_(src)) return; const ok = curKy_(rows_(agentTab_(src))); if (ok && ok !== ky) arch[src] = archiveKy_(src, ok); o[src] = layout_(src, ky, false); }); return { ky, done: o, archived: arch }; }); },
  mirrorRoutes(b) { admin_(b); return locked_(() => { const o = {}; agents_().forEach(a => o[a.src] = mirror_(a.src)); return { mirrored: o }; }); },
  // lô đại lý gửi: chưa nhận + 20 lô nhận gần nhất
  inbox(b) {
    admin_(b); const s = inboxTab_(), n = s.getLastRow(), g = {};
    if (n > 1) s.getRange(2, 1, n - 1, 7).getValues().forEach((r, i) => { if (!String(r[3]).trim()) return; const recv = tTxt_(r[6]), no = / NO$/.test(String(r[2])), k = r[2] + '|' + (recv || 'new') + (no ? '' : '|' + tTxt_(r[0]));  // mỗi lần đại lý bấm gửi = 1 lô riêng (lô khách nợ NO gộp theo ngày)
      (g[k] = g[k] || { lot: String(r[2]), src: String(r[1]), agent: String(r[5]), at: tTxt_(r[0]), recv, rows: [] }).rows.push([String(r[3]).trim(), +r[4] || 0]); });
    const L = Object.values(g), neu = L.filter(x => !x.recv), old = L.filter(x => x.recv).sort((x, y) => dayKey_(y.recv) + y.recv.slice(11) < dayKey_(x.recv) + x.recv.slice(11) ? -1 : 1).slice(0, 20);
    return { lots: neu.concat(old) };
  },
  inboxAck(b) {
    admin_(b); return locked_(() => { const s = inboxTab_(), n = s.getLastRow(), t = now_(); let k = 0;
      if (n > 1) { const v = s.getRange(2, 1, n - 1, 7).getValues(); v.forEach((r, i) => { if (String(r[2]) === String(b.lot) && !String(r[6]).trim() && (!b.at || tTxt_(r[0]) === String(b.at))) { s.getRange(i + 2, 7).setValue(t); k++; } }); }
      return { n: k, at: t }; });
  },

  adminTrack(b) {
    admin_(b); const s = posTab_(), n = s.getLastRow(), src = norm_(b.src), day = String(b.day || '').trim();
    if (n < 2) return { pts: [] };
    const v = s.getRange(2, 1, n - 1, 5).getValues();
    return { pts: v.filter(r => String(r[1]) === src && tTxt_(r[0]).slice(0, 10) === day).map(r => [tTxt_(r[0]).slice(11), r[2], r[3], r[4]]) };
  },
  // nạp tuyến cho 1 nguồn: rows [[mã, tuyến, thứ tự, tên, địa chỉ]] — thay toàn bộ tuyến cũ của nguồn đó
  setRoutes(b) {
    admin_(b); const src = norm_(b.src); if (!src) throw new Error('Thiếu nguồn');
    return locked_(() => { const s = routeTab_(), n = s.getLastRow(), keep = n > 1 ? s.getRange(2, 1, n - 1, 6).getValues().filter(r => String(r[3]).trim() && (norm_(r[0]) !== src || b.append)) : [];
      const add = (b.rows || []).filter(r => r && String(r[0]).trim()).map(r => [src, String(r[1] || '').trim() || 'Chưa xếp tuyến', +r[2] || 0, String(r[0]).trim().toUpperCase(), String(r[3] || '').trim(), String(r[4] || '').trim()]);
      const nw = new Set(add.map(r => r[3])), all = keep.filter(r => !(norm_(r[0]) === src && nw.has(String(r[3]).trim().toUpperCase()))).concat(add); if (n > 1) s.getRange(2, 1, n - 1, 6).clearContent(); if (all.length) s.getRange(2, 1, all.length, 6).setValues(all);
      const t = {}; add.forEach(r => t[r[1]] = (t[r[1]] || 0) + 1); mirror_(src); return { src, n: add.length, routes: t }; });
  },
  // đặt link sổ tổng tháng để đối chiếu (rỗng = tắt)
  setSo(b) { admin_(b); P.setProperty('so', String(b.link || '').trim()); P.deleteProperty('syncAt'); return Object.assign({ so: P.getProperty('so') }, locked_(() => sync_(true))); },
  syncSo(b) { admin_(b); return locked_(() => sync_(true)); },
  // tạo sổ tháng mới (26/12, anh Sơn): chép sổ đang đặt → xóa dòng dữ liệu tab đầu + tab Cong no (giữ dòng tiêu đề), giữ nguyên Bang % và % theo ngay (cả lịch sử),
  // mở sửa theo link như sổ cũ, đặt làm sổ tổng của Thu Điện. Sổ cũ không bị đụng tới.
  newSo(b) { admin_(b); const km = String(b.ky || '').trim().match(/^(\d{1,2})\/(\d{4})$/); if (!km) throw new Error('Kỳ phải dạng MM/yyyy');
    const oid = soId_(); if (!oid) throw new Error('Chưa đặt sổ tổng hiện tại để chép'); const name = 'Hoa Don T' + km[1].replace(/^0/, '') + '.' + km[2];
    return locked_(() => {
      const old = SpreadsheetApp.openById(oid); if (old.getName() === name) throw new Error('Sổ đang dùng đã tên ' + name + ' — không tạo lại');
      const nb = old.copy(name), nid = nb.getId(), tabs = nb.getSheets(), main = tabs[0], cleared = {};
      const wipe = (sh, head) => { const last = sh.getLastRow(), from = head ? 2 : 1; if (last >= from) { sh.getRange(from, 1, last - from + 1, sh.getMaxColumns()).clearContent().setBackground(null).clearNote(); cleared[sh.getName()] = last - from + 1; } };
      const b1 = String(main.getRange(1, 2).getValue()).trim(); wipe(main, !/^[A-Za-z]{2}\d{8,}/.test(b1));
      const cn = nb.getSheetByName('Cong no'); if (cn) wipe(cn, true);
      let shared = 'chưa mở quyền'; try { const f = DriveApp.getFileById(nid); f.setSharing(DriveApp.Access.ANYONE_WITH_LINK, DriveApp.Permission.EDIT); shared = 'mở sửa theo link'; } catch (e) { shared = 'chưa mở quyền: ' + String(e.message).slice(0, 80); }
      const url = 'https://docs.google.com/spreadsheets/d/' + nid + '/edit'; P.setProperty('so', url); P.deleteProperty('syncAt'); let sy = null; try { sy = sync_(true); } catch (e) { }
      return { id: nid, name, url, shared, cleared, tabs: tabs.map(t => t.getName()), sync: sy && sy.err ? sy.err : '' }; }); },
  adminInfo(b) {
    admin_(b); const bk = book_(); try { locked_(() => sync_(false)); } catch (e) { }
    const sum = agents_(true).map(a => { const v = view_(a, null, true); v.rows = v.rows.filter(r => !r.paid); const d = v.rows.filter(r => r.done);
      let pv = []; try { pv = prevRows_(a.src).filter(r => !r.done && r.amount > 0); } catch (e) { }
      const today = Utilities.formatDate(new Date(), TZ, 'dd/MM/yyyy'), td = d.filter(r => r.at.slice(0, 10) === today), ap = v.rows.filter(r => !r.done && r.appt);
      let last = null; try { last = JSON.parse(P.getProperty('last_' + a.src) || 'null'); } catch (e) { }
      return { name: a.name, src: a.src, phone: a.phone, pin: a.pin, on: a.on, ky: v.ky, n: v.rows.length, sum: v.rows.reduce((t, r) => t + r.amount, 0), dn: d.length, dsum: d.reduce((t, r) => t + r.amount, 0),
        tn: td.length, tsum: td.reduce((t, r) => t + r.amount, 0), pn: pv.length, psum: pv.reduce((t, r) => t + r.amount, 0), appt: ap.length, geoN: v.rows.filter(r => r.geo).length, last }; });
    let si = null; try { si = JSON.parse(P.getProperty('syncInfo') || 'null'); } catch (e) { }
    return { book: bk.getUrl(), name: bk.getName(), agents: sum, so: P.getProperty('so') || '', sync: si, syncErr: P.getProperty('syncErr') || '' };
  },
  agentsSet(b) {
    admin_(b);
    return locked_(() => { const s = book_().getSheetByName('Dai ly'), list = (b.agents || []).filter(x => x && (x.name || x.src));
      const pins = {}; list.forEach(x => { const p = String(x.pin || '').trim(); if (p) { if (pins[p]) throw new Error('PIN ' + p + ' bị trùng'); pins[p] = 1; } });
      if (s.getLastRow() > 1) s.getRange(2, 1, s.getLastRow() - 1, 5).clearContent();
      if (list.length) s.getRange(2, 1, list.length, 5).setValues(list.map(x => [x.name || x.src, norm_(x.src || x.name), x.phone || '', String(x.pin || ''), x.on === false ? 'Không' : 'Có']));
      s.getRange('D:D').setNumberFormat('@');
      list.forEach(x => agentTab_(norm_(x.src || x.name)));
      return API.adminInfo(b); });
  },
  // đẩy danh sách đã check cước cho 1 đại lý: rows [[mã, số tiền]]
  push(b) {
    admin_(b); const src = norm_(b.src), km = String(b.ky || '').trim().match(/^(\d{1,2})\/(\d{4})$/), ky = km ? ('0' + km[1]).slice(-2) + '/' + km[2] : '';
    if (!src || !ky) throw new Error('Thiếu nguồn hoặc kỳ (MM/yyyy)');
    return locked_(() => {
      const s = agentTab_(src), v = rows_(s), at = {}, names = {}, addrs = {}, geos = {}, RR = routes_(src);
      const fx = isFixed_(src);
      v.forEach((r, i) => { const c = String(r[1]).trim().toUpperCase(); if (!c) return; if (fx || kyTxt_(r[0]) === ky) at[c] = { i: i + 2, r };
        if (String(r[2]).trim()) names[c] = String(r[2]).trim(); if (String(r[7]).trim()) addrs[c] = String(r[7]).trim(); if (String(r[8]).trim()) geos[c] = String(r[8]).trim(); });
      let add = [], upd = 0, keep = 0;
      (b.rows || []).forEach(x => { const c = String(x[0]).trim().toUpperCase(), amt = Math.round(+x[1] || 0); if (!c || amt <= 0) return;
        const nm = String(x[2] == null ? '' : x[2]).trim(), ad = String(x[3] == null ? '' : x[3]).trim();
        const e = at[c]; if (e) { if (nm && !String(e.r[2]).trim()) s.getRange(e.i, 3).setValue(nm); if (ad && !String(e.r[7]).trim()) s.getRange(e.i, 8).setValue(ad);
          if (e.r[4] === DONE || e.r[4] === PAID) { keep++; return; } if (+e.r[3] !== amt) { s.getRange(e.i, 4).setValue(amt); upd++; } return; }
        const rr = RR[c] || {}; at[c] = 1; add.push([ky, c, names[c] || nm || rr.name || '', amt, '', '', '', addrs[c] || ad || rr.addr || '', geos[c] || '', '', '', ''].concat(Array(HEAD.length - 12).fill(''))); });
      if (add.length) s.getRange(s.getLastRow() + 1, 1, add.length, HEAD.length).setValues(add);
      mirror_(src);
      return { src, ky, added: add.length, updated: upd, keptDone: keep };
    });
  }
};

// ---------- sao lưu hằng đêm ----------
// Chép sổ "Thu tại nhà" thành 1 bản trong thư mục Drive "Sao luu Thu Dien", giữ 14 bản mới nhất.
function backupDaily() {
  const b = book_(), name = 'Thu tai nha ' + Utilities.formatDate(new Date(), TZ, 'yyyy-MM-dd HH-mm');
  const it = DriveApp.getFoldersByName('Sao luu Thu Dien'), fo = it.hasNext() ? it.next() : DriveApp.createFolder('Sao luu Thu Dien');
  DriveApp.getFileById(b.getId()).makeCopy(name, fo);
  const fs = []; const files = fo.getFiles(); while (files.hasNext()) { const f = files.next(); fs.push({ f, t: f.getDateCreated().getTime() }); }
  fs.sort((a, c) => c.t - a.t); fs.slice(14).forEach(x => x.f.setTrashed(true));
  return name;
}
// chạy 1 lần để đặt trình kích hoạt sao lưu mỗi đêm (~2 giờ sáng)
function backupSetup() {
  ScriptApp.getProjectTriggers().filter(t => t.getHandlerFunction() === 'backupDaily').forEach(t => ScriptApp.deleteTrigger(t));
  ScriptApp.newTrigger('backupDaily').timeBased().everyDays(1).atHour(2).inTimezone(TZ).create();
  Logger.log('Đã đặt sao lưu mỗi đêm; bản đầu: ' + backupDaily());
}

// ===== ĐO CHỖ CHẬM (chỉ ĐỌC, không ghi gì) — số đo 16/12 =====
//   762 ms   đọc tab Dai ly (9 đại lý)
//   408 ms   rows_ tab TRI (2147 dòng)
//   500 ms   routes_ (2147 nhà có tuyến)
//  1179 ms   view_ trọn gói (222 nhà hiện ra)
//   956 ms   sync_: đọc sổ tổng (3876 dòng)
//  3066 ms   sync_: đọc tab của TẤT CẢ 9 đại lý (6541 dòng)
// → login thường ~1,9 giây; login nào trúng lượt sync_ (5 phút/lần) ~6 giây.
function benchThu() {
  var out = [], t0 = Date.now();
  function mark(n) { out.push((Date.now() - t0) + ' ms  ' + n); t0 = Date.now(); }
  var ags = agents_().filter(function (x) { return x.on; });
  mark('doc tab Dai ly (' + ags.length + ' dai ly dang bat)');
  if (!ags.length) { Logger.log('khong co dai ly'); return; }
  var best = null, bn = -1;
  ags.forEach(function (x) { var n = agentTab_(x.src).getLastRow(); if (n > bn) { bn = n; best = x; } });
  mark('mo tab cua ' + ags.length + ' dai ly de tim tab to nhat');
  var a = best;
  out.push('--- do tren ' + a.name + ' (' + a.src + '), tab ' + bn + ' dong ---');
  t0 = Date.now();
  var s = agentTab_(a.src);  mark('agentTab_');
  var v = rows_(s);          mark('rows_ (' + v.length + ' dong)');
  var R = routes_(a.src);    mark('routes_ (' + Object.keys(R).length + ' nha co tuyen)');
  var vw = view_(a, null);   mark('view_ tron goi (' + vw.rows.length + ' nha hien ra)');
  var id = soId_();
  if (id) { var sh = SpreadsheetApp.openById(id).getSheets()[0], n2 = sh.getLastRow();
    var sv = n2 ? sh.getRange(1, 1, n2, 5).getValues() : [];
    mark('sync_: doc so tong (' + sv.length + ' dong)'); }
  var tong = 0; ags.forEach(function (x) { tong += rows_(agentTab_(x.src)).length; });
  mark('sync_: doc tab CUA TAT CA ' + ags.length + ' dai ly (' + tong + ' dong)');
  Logger.log(['BAN CAN THU DIEN'].concat(out).join(String.fromCharCode(10)));
}

// Đo đúng đường login thật. Sau khi có cache (16/12, đại lý TRI 2148 dòng):
//   lần 1 (cache lạnh) 2266 ms → 317 / 315 / 352 ms
function benchLogin() {
  var ags = agentsRaw_().filter(function (x) { return x.on; });
  var best = null, bn = -1;
  ags.forEach(function (x) { var n = agentTab_(x.src).getLastRow(); if (n > bn) { bn = n; best = x; } });
  var out = ['dai ly: ' + best.name + ' (' + best.src + '), tab ' + bn + ' dong'];
  cBump_();
  for (var i = 0; i < 4; i++) {
    var t0 = Date.now();
    var r = API.login({ pin: best.pin });
    out.push('login lan ' + (i + 1) + ': ' + (Date.now() - t0) + ' ms   (' + r.rows.length + ' nha, ky ' + r.ky + ')');
  }
  Logger.log(['DO LOGIN THU DIEN'].concat(out).join(String.fromCharCode(10)));
}
