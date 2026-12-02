// ===== THU ĐIỆN — máy chủ cho app đại lý đi thu tiền điện tại nhà (Sổ Điện Sơn) =====
// Cài: script.google.com → Dự án mới → dán file này. Đổi MA_QUAN_LY.
// Triển khai → Ứng dụng web → Thực thi: Tôi · Truy cập: Bất kỳ ai.
// Lần chạy đầu tự tạo Google Sheet "Thu tại nhà": tab "Dai ly" (Tên · Nguồn · SĐT · PIN · Bật)
// và mỗi đại lý một tab tên = Nguồn (Kỳ · Mã KH · Tên KH · Số tiền · Trạng thái · Giờ thu · Ghi chú).
const MA_QUAN_LY = 'doi-ma-quan-ly';
const P = PropertiesService.getScriptProperties();
const TZ = 'Asia/Ho_Chi_Minh';
const HEAD = ['Kỳ', 'Mã KH', 'Tên KH', 'Số tiền', 'Trạng thái', 'Giờ thu', 'Ghi chú'];
const DONE = 'Đã thu';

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
    return out_(Object.assign({ ok: true }, f(b)));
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
function agents_() {
  const s = book_().getSheetByName('Dai ly'), n = s.getLastRow();
  if (n < 2) return [];
  return s.getRange(2, 1, n - 1, 5).getValues().filter(r => r[1] !== '' || r[0] !== '').map(r => ({
    name: String(r[0]).trim(), src: norm_(r[1] || r[0]), phone: String(r[2]).trim(), pin: String(r[3]).trim(),
    on: !(r[4] === false || /^(khong|tat|off|0|false)$/i.test(norm_(r[4])))
  }));
}
function agentTab_(src) {
  const b = book_(); let s = b.getSheetByName(src);
  if (!s) {
    s = b.insertSheet(src);
    s.getRange(1, 1, 1, HEAD.length).setValues([HEAD]).setFontWeight('bold');
    s.setFrozenRows(1); s.getRange('A:C').setNumberFormat('@'); s.getRange('D:D').setNumberFormat('#,##0');
  }
  return s;
}
function rows_(s) { const n = s.getLastRow(); return n < 2 ? [] : s.getRange(2, 1, n - 1, HEAD.length).getValues(); }
const kyTxt_ = v => v instanceof Date ? Utilities.formatDate(v, TZ, 'MM/yyyy') : String(v).trim();
const now_ = () => Utilities.formatDate(new Date(), TZ, 'dd/MM/yyyy HH:mm');
function curKy_(v) { let k = ''; v.forEach(r => { const x = kyTxt_(r[0]); if (x && kyKey_(x) > kyKey_(k)) k = x; }); return k; }
function kyKey_(k) { const m = String(k).match(/(\d{1,2})\/(\d{4})/); return m ? +m[2] * 100 + +m[1] : 0; }

function agentByPin_(pin) {
  pin = String(pin || '').trim();
  if (!pin) throw new Error('Nhập mã PIN');
  const a = agents_().find(x => x.pin === pin);
  if (!a || !a.on) throw new Error('Mã PIN không đúng hoặc đã bị khóa');
  return a;
}
function view_(a, ky) {
  const s = agentTab_(a.src), v = rows_(s); ky = ky || curKy_(v);
  const list = [];
  v.forEach((r, i) => { if (kyTxt_(r[0]) === ky && String(r[1]).trim()) list.push({ row: i + 2, code: String(r[1]).trim(), name: String(r[2]), amount: +r[3] || 0, done: r[4] === DONE, at: r[5] instanceof Date ? Utilities.formatDate(r[5], TZ, 'dd/MM/yyyy HH:mm') : String(r[5]), note: String(r[6]) }); });
  return { agent: { name: a.name, src: a.src, phone: a.phone }, ky, rows: list };
}
function findRow_(s, ky, code) {
  const v = rows_(s); code = String(code).trim().toUpperCase();
  for (let i = 0; i < v.length; i++) if (kyTxt_(v[i][0]) === ky && String(v[i][1]).trim().toUpperCase() === code) return { i: i + 2, r: v[i] };
  throw new Error('Không thấy mã ' + code);
}
function locked_(fn) { const l = LockService.getScriptLock(); l.waitLock(20000); try { return fn(); } finally { l.releaseLock(); } }
function admin_(b) { if (String(b.key || '') !== MA_QUAN_LY) throw new Error('Sai mã quản lý'); }

const API = {
  // ----- đại lý -----
  login(b) { return view_(agentByPin_(b.pin), b.ky); },
  done(b) {
    const a = agentByPin_(b.pin);
    return locked_(() => { const s = agentTab_(a.src), x = findRow_(s, b.ky, b.code);
      if (x.r[4] !== DONE) s.getRange(x.i, 5, 1, 2).setValues([[DONE, now_()]]);
      if (b.name != null && String(b.name).trim() && !String(x.r[2]).trim()) s.getRange(x.i, 3).setValue(String(b.name).trim());
      return view_(a, b.ky); });
  },
  undo(b) {
    const a = agentByPin_(b.pin);
    return locked_(() => { const s = agentTab_(a.src), x = findRow_(s, b.ky, b.code);
      s.getRange(x.i, 5, 1, 2).setValues([['', '']]);
      s.getRange(x.i, 7).setValue(String(x.r[6] ? x.r[6] + ' · ' : '') + 'Hủy thu ' + now_());
      return view_(a, b.ky); });
  },
  setName(b) {
    const a = agentByPin_(b.pin);
    return locked_(() => { const s = agentTab_(a.src), x = findRow_(s, b.ky, b.code);
      s.getRange(x.i, 3).setValue(String(b.name || '').trim()); return view_(a, b.ky); });
  },
  // ----- chủ -----
  adminInfo(b) {
    admin_(b); const bk = book_();
    const sum = agents_().map(a => { const v = view_(a); const d = v.rows.filter(r => r.done);
      return { name: a.name, src: a.src, phone: a.phone, pin: a.pin, on: a.on, ky: v.ky, n: v.rows.length, sum: v.rows.reduce((t, r) => t + r.amount, 0), dn: d.length, dsum: d.reduce((t, r) => t + r.amount, 0) }; });
    return { book: bk.getUrl(), name: bk.getName(), agents: sum };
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
      const s = agentTab_(src), v = rows_(s), at = {}, names = {};
      v.forEach((r, i) => { const c = String(r[1]).trim().toUpperCase(); if (!c) return; if (kyTxt_(r[0]) === ky) at[c] = { i: i + 2, r }; if (String(r[2]).trim()) names[c] = String(r[2]).trim(); });
      let add = [], upd = 0, keep = 0;
      (b.rows || []).forEach(x => { const c = String(x[0]).trim().toUpperCase(), amt = Math.round(+x[1] || 0); if (!c || amt <= 0) return;
        const nm = String(x[2] == null ? '' : x[2]).trim();
        const e = at[c]; if (e) { if (nm && !String(e.r[2]).trim()) s.getRange(e.i, 3).setValue(nm); if (e.r[4] === DONE) { keep++; return; } if (+e.r[3] !== amt) { s.getRange(e.i, 4).setValue(amt); upd++; } return; }
        at[c] = 1; add.push([ky, c, nm || names[c] || '', amt, '', '', '']); });
      if (add.length) s.getRange(s.getLastRow() + 1, 1, add.length, HEAD.length).setValues(add);
      return { src, ky, added: add.length, updated: upd, keptDone: keep };
    });
  }
};
