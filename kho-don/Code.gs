// ===== KHO ĐƠN — trang cho đại lý tự lấy đơn (Sổ Điện Sơn) =====
// Cài: script.google.com → Dự án mới → dán file này vào Code.gs, thêm file HTML tên "Index" và dán Index.html.
// Đổi MA_QUAN_LY thành mã riêng của anh. Triển khai → Ứng dụng web → Thực thi: Tôi · Truy cập: Bất kỳ ai.
const MA_QUAN_LY = 'doi-ma-quan-ly';

const P = PropertiesService.getScriptProperties();
function cfg_() {
  const c = JSON.parse(P.getProperty('cfg') || '{}');
  return Object.assign({ sheet: '', hold: 60, open: true, sv: '', agents: [] }, c);
}
function saveCfg_(c) { P.setProperty('cfg', JSON.stringify(c)); }
// ----- Server check cước: riêng từng đại lý (property svu) đè lên mặc định cfg.sv -----
function svu_() { try { return JSON.parse(P.getProperty('svu') || '{}'); } catch (e) { return {}; } }
function saveSvu_(o) { P.setProperty('svu', JSON.stringify(o)); }
function svFor_(uid) { const u = svu_(); if (u[uid] != null && u[uid] !== '') return u[uid]; return cfg_().sv || ''; }
function svList_() { return typeof otpSvList_ === 'function' ? otpSvList_() : []; }

function res_() { return JSON.parse(P.getProperty('res') || '{}'); }
function saveRes_(r) { P.setProperty('res', JSON.stringify(r)); if (typeof cacheDrop_ === 'function') cacheDrop_('so'); }

const APP_FNS = ['agentInfo', 'agentTake', 'agentDone', 'agentReturn', 'agentFinish', 'agentUndoDone', 'agentCheck', 'agentCheckView', 'agentStationPull', 'agentStationPush', 'agentCtvSave', 'agentOwnSave', 'agentSvSave'];
const appFn_ = n => ({ agentInfo, agentTake, agentDone, agentReturn, agentFinish, agentUndoDone, agentCheck, agentCheckView, agentStationPull, agentStationPush, agentCtvSave, agentOwnSave })[n];
function doGet(e) {
  if (e && e.parameter && e.parameter.q) { let out;   // API JSON cho app Sổ (trạm check) — cần mã quản lý
    try { const b = JSON.parse(e.parameter.q);
      if (b.fn) { if (APP_FNS.indexOf(b.fn) < 0) throw new Error('Lệnh không hợp lệ'); out = { ok: true, r: appFn_(b.fn).apply(null, b.args || []) }; }   // app Kho Đơn (điện thoại): chỉ lệnh đại lý, cần PIN
      else { admin_(b.key); out = Object.assign({ ok: true }, api_(b)); } } catch (err) { out = { ok: false, err: err.message }; }
    return ContentService.createTextOutput(JSON.stringify(out)).setMimeType(ContentService.MimeType.JSON); }
  return HtmlService.createHtmlOutputFromFile('Index').setTitle('Kho đơn Điện Sơn')
    .addMetaTag('viewport', 'width=device-width, initial-scale=1');
}

// ---------- sổ tháng ----------
function book_() {
  const c = cfg_(); const m = String(c.sheet || '').match(/\/d\/([a-zA-Z0-9_-]{20,})/) || String(c.sheet || '').match(/^([a-zA-Z0-9_-]{20,})$/);
  if (!m) throw new Error('Chủ kho chưa cài link sổ tháng');
  return SpreadsheetApp.openById(m[1]);
}
function sheet_() { return book_().getSheets()[0]; }
// % khách theo tab "Bang %" (Thời gian · Khách · Tín dụng % · VTS %) — dòng mới nhất của mỗi khách
const norm_ = x => String(x || '').trim().toUpperCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/Đ/g, 'D').replace(/\s+/g, '');
// Cột E "Từ mệnh giá": nhiều dòng cùng khách + cùng Thời gian = 1 bộ mức theo mệnh giá (dòng cuối của khách quyết định bộ nào đang dùng)
function rates_(mayCache) { if (mayCache) { const hit = cacheGet_('rt'); if (hit) return hit; }
  const o2 = ratesRaw_(); cachePut_('rt', o2); return o2; }   // đọc tươi thì nạp luôn vào cache
function ratesRaw_() { const s = book_().getSheetByName('Bang %'), o = {}; if (!s || s.getLastRow() < 2) return o;
  const tk = x => x instanceof Date ? x.getTime() : String(x), num = x => x === '' || x == null ? null : +x;
  const v = s.getRange(2, 1, s.getLastRow() - 1, Math.max(4, Math.min(5, s.getLastColumn()))).getValues(), last = {};
  v.forEach(r => { const k = norm_(r[1]); if (k) last[k] = tk(r[0]); });
  v.forEach(r => { const k = norm_(r[1]); if (!k || tk(r[0]) !== last[k]) return; const t = { from: +r[4] || 0, td: num(r[2]), vts: num(r[3]) };
    const x = o[k] = o[k] || { tiers: [] }; x.tiers = x.tiers.filter(y => y.from !== t.from).concat([t]).sort((a, b) => a.from - b.from); });
  Object.keys(o).forEach(k => { const b = o[k].tiers[0]; o[k].td = b.td; o[k].vts = b.vts; }); return o; }
// % theo NGÀY LÔ (tab "% theo ngay" của sổ): hàng = khách, cột = ngày d/m của lô (vd 4/12). Ô: "1,3%" · "1,2/1,3" (TD/VTS) · "1,2; 400k 1,3; 700k 1,4/2" (theo mệnh giá). Ô trống = dùng Bang %.
function parseDayCell_(x) { const t = String(x == null ? '' : x).trim(); if (!t) return null;
  const pc = z => { const n = parseFloat(String(z).replace('%', '').replace(',', '.')); return isNaN(n) ? null : n; };
  const isAmt = z => /^\d+(?:[.,]\d+)?(?:k|tr|triệu|trieu|m)$/i.test(z) || /^\d{4,}(?:\.\d{3})*$/.test(z), tiers = [];
  t.split(/[;|]/).reduce((L, p) => L.concat(p.split(/\s+(?=\d+(?:[.,]\d+)?(?:k|tr|triệu|trieu|m)(?:\s|$))/i)), []).forEach(part => { part = part.trim(); if (!part || isAmt(part)) return; let from = 0, rate = part; const m = part.match(/^(\S+)\s+(.+)$/); if (m && isAmt(m[1])) { from = amt_(m[1]); rate = m[2]; }
    const ab = rate.split('/'), td = pc(ab[0]), vts = ab.length > 1 ? pc(ab[1]) : td; if (td == null && vts == null) return; tiers.push({ from: from, td: td, vts: vts }); });
  if (!tiers.length) return null; tiers.sort((a, b) => a.from - b.from); return { tiers: tiers, td: tiers[0].td, vts: tiers[0].vts }; }
function dayRates_(mayCache) { if (mayCache) { const hit = cacheGet_('dr'); if (hit) return hit; }
  const o2 = dayRatesRaw_(); cachePut_('dr', o2); return o2; }
function dayRatesRaw_() { const s = book_().getSheetByName('% theo ngay'), o = {}; if (!s || s.getLastRow() < 2) return o;
  const v = s.getDataRange().getDisplayValues(), cols = {};
  (v[0] || []).forEach((h, j) => { const m = String(h).match(/^\s*(\d{1,2})\s*[\/.\-]\s*(\d{1,2})(?:\s*[\/.\-]\s*\d{2,4})?\s*$/), d1 = String(h).match(/^\s*(\d{1,2})\s*$/); if (j > 0) { if (m) cols[j] = (+m[1]) + '/' + (+m[2]); else if (d1) cols[j] = (+d1[1]) + '/' + todayKey_().split('/')[1]; } });
  for (let i = 1; i < v.length; i++) { const k = norm_(v[i][0]); if (!k) continue; Object.keys(cols).forEach(j => { const t = parseDayCell_(v[i][j]); if (t) (o[k] = o[k] || {})[cols[j]] = t; }); }
  return o; }
const todayKey_ = () => { const p = Utilities.formatDate(new Date(), 'Asia/Ho_Chi_Minh', 'dd/MM').split('/'); return (+p[0]) + '/' + (+p[1]); };
const lotAge_ = lot => { const m = String(lot || '').match(/(\d{1,2})\.(\d{1,2})\.(\d{2,4})/); if (!m) return 99999999; const y = +m[3] < 100 ? 2000 + (+m[3]) : +m[3]; return y * 10000 + (+m[2]) * 100 + (+m[1]); };
const dayKey_ = lot => { const m = String(lot || '').match(/(\d{1,2})\.(\d{1,2})\.\d{2,4}/); return m ? (+m[1]) + '/' + (+m[2]) : ''; };
// % theo loại + mệnh giá đơn: lấy bậc có "từ" lớn nhất ≤ số tiền
function rateAt_(rt, ty, amount) { if (!rt || !ty) return null; let p = null; (rt.tiers || []).forEach(t => { if (amount >= t.from && t[ty.toLowerCase()] != null) p = t[ty.toLowerCase()]; }); return p; }
const pctTxt_ = n => String(Math.round(n * 100) / 100).replace('.', ',');
function clearDI_(s, i) { s.getRange(i + 1, 4).setValue(''); s.getRange(i + 1, 9).setValue(''); s.getRange(i + 1, 10).setValue(''); s.getRange(i + 1, 11).setValue(''); }
function readAll_(s) { const last = s.getLastRow(); return last ? s.getRange(1, 1, last, 8).getValues() : []; }

// đơn trong kho: mã PB…, tiền > 0, cột D trống, cột H (nháp) trống
// "200k", "1tr", "700.000" → số đồng (0 = không chặn)
function amt_(x) { const t = String(x == null ? '' : x).trim().toLowerCase().replace(/\s/g, ''); if (!t) return 0;
  const m = t.match(/^(\d+(?:[.,]\d+)?)(k|tr|trieu|triệu|m)?$/); if (m && m[2]) return Math.round(+m[1].replace(',', '.') * (m[2] === 'k' ? 1e3 : 1e6));
  return +t.replace(/[^\d]/g, '') || 0; }
// khóa mức nhận đơn từng đại lý (Từ – Đến)
const inBand_ = (a, x) => (!a.min || x >= a.min) && (!a.max || x <= a.max);
// ---- lấy trộn (bật từng đại lý ở Chủ kho): mức = khoảng giữa các mốc % trong Bang % (vd dưới 400k · từ 400k);
// mỗi mức có đơn trong lượt lấy thì phải có đủ các loại trăm nghìn của mức đó còn trong kho (2xx·3xx | 4xx·5xx·6xx). Tiền ít thì gom đủ loại nhất có thể.
const cuts_ = (rt, dr) => { const set = {}; ((rt && rt.tiers) || []).forEach(t => { if (+t.from > 0) set[+t.from] = 1; }); Object.keys(dr || {}).forEach(k => (dr[k].tiers || []).forEach(t => { if (+t.from > 0) set[+t.from] = 1; })); return Object.keys(set).map(Number).sort((x, y) => x - y); };
const brk_ = (cuts, x) => cuts.filter(c => x >= c).length, grp_ = x => Math.floor(x / 100000);
function mixText_(a, rt) { const cuts = cuts_(rt), out = [];
  for (let b = 0; b <= cuts.length; b++) { const lo = Math.max(b ? cuts[b - 1] : 0, a.min || 0), hi = b < cuts.length ? cuts[b] : (a.max ? a.max : 0);
    if (hi && hi <= lo) continue; if (a.max && lo > a.max) continue; const g0 = Math.max(grp_(lo), 1), g1 = hi ? grp_(hi - 1) : g0 + 2, gs = [];
    for (let g = g0; g <= g1 && gs.length < 10; g++) gs.push(g + 'xx'); out.push(gs.join('·') + (hi ? '' : '…')); }
  return out.join(' | '); }
// VTS lấy trộn (17/12, anh duyệt): đơn từ 0 tới 2.000k ghép thoải mái mọi mệnh giá, không bắt đủ bộ; đơn trên 2.000k vẫn theo luật trộn cũ
const VTS_FREE_MAX = 2000000;
function vtsMix_(pool, target, cuts, k) {
  const low = pool.filter(o => o.amount <= VTS_FREE_MAX), high = pool.filter(o => o.amount > VTS_FREE_MAX);
  const f = low.length ? pickSet_(low, target, k) : [];
  if (f.length || !high.length) return f;
  return mixPick_(high, target, cuts, k);
}
function mixPick_(pool, target, cuts, k) {
  const sum = x => x.reduce((t, o) => t + o.amount, 0), by = {};
  pool.forEach(o => { const b = brk_(cuts, o.amount), g = grp_(o.amount); ((by[b] = by[b] || {})[g] = by[b][g] || []).push(o); });
  Object.keys(by).forEach(b => Object.keys(by[b]).forEach(g => by[b][g].sort((x, y) => x.amount - y.amount)));
  const B = Object.keys(by).map(Number);
  // nâng đơn mồi lên đơn lớn hơn cùng loại cho sát số tiền
  const up = (sel, avail) => { let moved = true; for (let it = 0; moved && it < 50; it++) { moved = false;
    for (let i = 0; i < sel.length; i++) { const gap = target - sum(sel), x = sel[i], g = grp_(x.amount);
      let bj = -1; avail.forEach((o, j) => { if (grp_(o.amount) === g && o.amount > x.amount && o.amount - x.amount <= gap && (bj < 0 || o.amount > avail[bj].amount)) bj = j; });
      if (bj >= 0) { sel[i] = avail.splice(bj, 1)[0]; avail.push(x); moved = true; } } } return sel; };
  let best = null;
  for (let m = 1; m < (1 << B.length); m++) {
    const bs = B.filter((b, i) => m & (1 << i)), seed = [];
    bs.forEach(b => Object.keys(by[b]).forEach(g => seed.push(by[b][g][0])));
    if (sum(seed) > target || (k && seed.length > k)) continue;
    const S = new Set(seed), rest = pool.filter(o => bs.indexOf(brk_(cuts, o.amount)) >= 0 && !S.has(o));
    const fill = k ? (k > seed.length ? pickSet_(rest, target - sum(seed), k - seed.length) : []) : pickSet_(rest, target - sum(seed), 0), F = new Set(fill);
    if (k && seed.length + fill.length !== k) continue;
    const sel = up(seed.concat(fill), rest.filter(o => !F.has(o)));
    if (!best || sum(sel) > sum(best)) best = sel;
  }
  if (best) return best;
  // không đủ tiền cho 1 mức trọn bộ: lấy loại thấp trước, chỉ thêm đơn cùng loại đã có
  let fb = [];
  B.forEach(b => { const gs = Object.keys(by[b]).map(Number).sort((x, y) => x - y), sel = [];
    gs.forEach(g => { if (sum(sel) + by[b][g][0].amount <= target && (!k || sel.length < k)) sel.push(by[b][g][0]); });
    if (!sel.length) return; const G = new Set(sel.map(o => grp_(o.amount))), S = new Set(sel);
    const rest = pool.filter(o => brk_(cuts, o.amount) === b && G.has(grp_(o.amount)) && !S.has(o));
    const fill = k ? (k > sel.length ? pickSet_(rest, target - sum(sel), k - sel.length) : []) : pickSet_(rest, target - sum(sel), 0), F = new Set(fill), out = up(sel.concat(fill), rest.filter(o => !F.has(o)));
    if (k && out.length !== k) return;
    if (out.length && (!fb.length || new Set(out.map(o => grp_(o.amount))).size > new Set(fb.map(o => grp_(o.amount))).size || sum(out) > sum(fb) && new Set(out.map(o => grp_(o.amount))).size === new Set(fb.map(o => grp_(o.amount))).size)) fb = out; });
  return fb;
}
function stock_(v) {
  const out = [];
  v.forEach((r, i) => { const c = String(r[1]).trim().toUpperCase(); if (/^[A-Z]{2}\d{8,}/.test(c) && +r[2] > 0 && String(r[3]).trim() === '' && String(r[7] == null ? '' : r[7]).trim() === '') out.push({ row: i + 1, lot: String(r[0]), code: c, amount: +r[2] }); });
  return out;
}

// trả lại đơn giữ quá hạn
function expire_(s, v) {
  const c = cfg_(), r = res_(), now = Date.now(); let changed = false;
  Object.keys(r).forEach(code => {
    const x = r[code]; if (x.src === 'o') return;   // đơn kho riêng của đại lý: expOwn_ lo
    if (x.s === 'hold' && now - x.t > (x.h || c.hold || 60) * 60000) {
      const i = v.findIndex(row => String(row[1]).trim().toUpperCase() === code);
      if (i >= 0 && String(v[i][3]).trim().toUpperCase() === x.a) { clearDI_(s, i); v[i][3] = ''; }
      delete r[code]; changed = true;
    } else if (x.s === 'done' && now - x.t > 3 * 86400000) { delete r[code]; changed = true; }
  });
  if (changed) saveRes_(r);
  return r;
}

// ---------- Kho riêng của đại lý có CTV (vd Võ Nguyệt): sheet riêng A lô · B mã · C tiền; chỉ đại lý + CTV của họ thấy ----------
// property 'own' = { D_ĐẠI_LÝ: link sheet }. Lấy đơn ưu tiên kho anh Sơn trước, thiếu mới lấy kho riêng; mã trùng sổ anh thì bỏ.
// Đơn kho riêng: ghi lên sheet đại lý (D = người lấy, I = loại + % CTV, J = KD xong, K = CTV), không đụng sổ anh.
let OW_ = null;
function ownAll_() { return JSON.parse(P.getProperty('own') || '{}'); }
function openOwn_(u) { const m = String(u).match(/\/d\/([a-zA-Z0-9-_]{20,})/) || String(u).trim().match(/^([a-zA-Z0-9-_]{20,})$/); if (!m) throw new Error('Link sheet kho riêng không đúng'); return SpreadsheetApp.openById(m[1]).getSheets()[0]; }
function expOwn_(r) { if (!OW_ || !OW_.s) return false; const c = cfg_(), now = Date.now(); let ch = false;
  Object.keys(r).forEach(code => { const x = r[code]; if (x.src !== 'o' || x.od !== OW_.d) return;
    if (x.s === 'hold' && now - x.t > (x.h || c.hold || 60) * 60000) { const i = OW_.v.findIndex(row => String(row[1]).trim().toUpperCase() === code); if (i >= 0 && String(OW_.v[i][3]).trim()) { clearDI_(OW_.s, i); OW_.v[i][3] = ''; } delete r[code]; ch = true; }
    else if (x.s === 'done' && now - x.t > 3 * 86400000) { delete r[code]; ch = true; } });
  return ch; }
// ===== Cache đọc sổ (15 giây) =====
// Đọc sổ mất ~1 giây (mở sổ 0,5s + đọc 3876 dòng 0,5s), đọc cache mất 0,09s.
// CHỈ dùng cho đường chỉ xem (agentInfo). Mọi đường có ghi — lấy đơn, trả đơn,
// chốt, khóa mã — vẫn đọc sổ tươi trong khóa, nếu không thì chỉ số dòng có thể
// lệch (anh chèn lô mới) và clearDI_ xóa nhầm dòng người khác.
// Tắt khẩn cấp: đặt thuộc tính CACHE_OFF = 1.
const CACHE_S = 15;
function cacheOn_() { return P.getProperty('CACHE_OFF') !== '1'; }
function bookId_() { const c = cfg_(), m = String(c.sheet || '').match(/\/d\/([a-zA-Z0-9_-]{20,})/) || String(c.sheet || '').match(/^([a-zA-Z0-9_-]{20,})$/); return m ? m[1].slice(-12) : 'x'; }
function cKey_(id) { return 'c3_' + bookId_() + '_' + id; }
function cachePut_(id, data) {
  if (!cacheOn_()) return;
  try { const str = JSON.stringify(data), c = CacheService.getScriptCache(), o = {}; let n = 0;
    for (let i = 0; i < str.length; i += 90000) { o[cKey_(id) + '_' + n] = str.slice(i, i + 90000); n++; }
    if (n > 10) return;   // quá to thì bỏ qua, khỏi nhét đầy cache
    o[cKey_(id) + '_n'] = String(n);
    c.putAll(o, CACHE_S);
  } catch (e) {}
}
function cacheGet_(id) {
  if (!cacheOn_()) return null;
  try { const c = CacheService.getScriptCache(), n = +c.get(cKey_(id) + '_n'); if (!n) return null;
    const ks = []; for (let i = 0; i < n; i++) ks.push(cKey_(id) + '_' + i);
    const g = c.getAll(ks); let str = '';
    for (let i = 0; i < n; i++) { if (g[ks[i]] == null) return null; str += g[ks[i]]; }   // thiếu mảnh = bỏ
    return JSON.parse(str);
  } catch (e) { return null; }
}
function cacheDrop_(id) { try { CacheService.getScriptCache().remove(cKey_(id) + '_n'); } catch (e) {} }
// Có đơn nào tới hạn tự trả về kho / hết đời chưa? Có thì phải đọc sổ tươi,
// vì expire_ còn phải xóa tên ở cột D.
function expireDue_() {
  const c = cfg_(), r = res_(), now = Date.now();
  return Object.keys(r).some(k => { const x = r[k];
    return (x.s === 'hold' && now - x.t > (x.h || c.hold || 60) * 60000) || (x.s === 'done' && now - x.t > 3 * 86400000); });
}

// s = null khi ăn cache: mở sổ (openById) mất nửa giây mà đường chỉ xem không
// cần tới nó — view_ chỉ dùng v và r. expOwn_ tự bỏ qua khi OW_.s rỗng, và
// expireDue_ đã bảo đảm không có đơn nào tới hạn cần ghi.
function load_(a, mayCache) { let s = null, v = null, r = null;
  if (mayCache && !expireDue_()) { const cv = cacheGet_('so'); if (cv) { v = cv; r = res_(); } }
  if (!v) { s = sheet_(); v = readAll_(s); r = expire_(s, v); cachePut_('so', v); }
  OW_ = null;
  if (a.ctv || a.sub) { const u = ownAll_()[a.d]; if (u) { try {
    let ov = mayCache ? cacheGet_('ow' + a.d) : null, os = null;
    if (!ov) { os = openOwn_(u); ov = readAll_(os); cachePut_('ow' + a.d, ov); }
    OW_ = { s: os, v: ov, d: a.d, u: u }; if (expOwn_(r)) saveRes_(r); } catch (e) { OW_ = { err: e.message, d: a.d, u: u }; } } }
  return { s, v, r }; }
function stockO_(v) { if (!OW_ || !OW_.v) return []; const son = new Set(v.map(row => String(row[1]).trim().toUpperCase()));
  return stock_(OW_.v).filter(o => !son.has(o.code)).map(o => Object.assign(o, { src: 'o' })); }
const sum_ = x => x.reduce((t, o) => t + o.amount, 0);

// ---------- CTV (cộng tác viên) dưới 1 đại lý: đại lý được bật "CTV" ở Chủ kho tự tạo CTV + đặt % riêng ----------
// property 'ctv' = { D_ĐẠI_LÝ: [{ name, k, pin, td, vts, min, max, mix, limit, on }] }. Đơn CTV lấy: cột D = đại lý (anh tính bank với đại lý), cột K = tên CTV.
function ctvAll_() { return JSON.parse(P.getProperty('ctv') || '{}'); }
const owner_ = x => x.u || x.a;   // ai đang giữ đơn: đại lý = D, CTV = D>TÊN
function ctvAgent_(p, t) { const lo = Math.max(p.min || 0, t.min || 0), hi = p.max && t.max ? Math.min(p.max, t.max) : (p.max || t.max || 0);
  return { name: t.name, d: p.d, uid: p.d + '>' + t.k, ctv: t.name, parent: p.name || p.d, min: lo, max: hi, mix: !!(p.mix || t.mix), limit: +t.limit || 0, hold: +t.hold || 0, cap: +p.hold || 0, own: { td: t.td, vts: t.vts }, on: true }; }
function agentByPin_(pin) {
  pin = String(pin).trim(); const c = cfg_(), a = c.agents.find(x => String(x.pin) === pin && x.on !== false);
  if (a) return Object.assign({}, a, { uid: a.d });
  const all = ctvAll_();
  for (const pd of Object.keys(all)) { const p = c.agents.find(x => x.d === pd && x.on !== false && x.sub); if (!p) continue;
    const t = (all[pd] || []).find(x => String(x.pin) === pin && x.on !== false); if (t) return ctvAgent_(p, t); }
  Utilities.sleep(800); throw new Error('Mã PIN không đúng hoặc đã bị khóa');
}

// ---------- chọn bộ đơn: tổng sát nhất, không vượt ----------
function pickSet_(items, target, k) {
  const A = items.filter(r => r.amount <= target).sort((a, b) => a.amount - b.amount); if (!A.length) return [];
  const sum = s => s.reduce((t, r) => t + r.amount, 0);
  if (k === 1) { let b = null; A.forEach(r => { if (r.amount <= target) b = r; }); return b ? [b] : []; }
  if (k === 2 || k === 3) {
    let best = null, bs = -1; const n = A.length;
    const two = (lo, cap, pre) => { let i = lo, j = n - 1; while (i < j) { const s = A[i].amount + A[j].amount; if (s > cap) { j--; continue; } const tot = s + (pre ? pre.amount : 0); if (tot > bs) { bs = tot; best = pre ? [pre, A[i], A[j]] : [A[i], A[j]]; } i++; } };
    if (k === 2) two(0, target, null); else for (let a = 0; a < n - 2; a++) { if (A[a].amount * 3 > target) break; two(a + 1, target - A[a].amount, A[a]); }
    return best || [];
  }
  let sel = [], unused = A.slice();
  if (k) {
    for (let i = 0; i < k && unused.length; i++) {
      const want = (target - sum(sel)) / (k - i), room = target - sum(sel) - (k - i - 1) * unused[0].amount;
      let bi = -1, bd = Infinity; unused.forEach((r, j) => { if (r.amount > room) return; const d = Math.abs(r.amount - want); if (d < bd) { bd = d; bi = j; } });
      if (bi < 0) break; sel.push(unused.splice(bi, 1)[0]);
    }
    if (sel.length < k) return [];
  } else {
    let s = 0; A.slice().reverse().forEach(r => { if (s + r.amount <= target) { sel.push(r); s += r.amount; } });
    const S = new Set(sel); unused = A.filter(r => !S.has(r));
  }
  const ub = (arr, v) => { let lo = 0, hi = arr.length; while (lo < hi) { const m = (lo + hi) >> 1; if (arr[m].amount <= v) lo = m + 1; else hi = m; } return lo - 1; };
  for (let it = 0; it < 400; it++) {
    const gap = target - sum(sel); if (gap <= 0) break; let gain = 0, mv = null;
    if (!k) { const j = ub(unused, gap); if (j >= 0 && unused[j].amount > gain) { gain = unused[j].amount; mv = ['add', j]; } }
    sel.forEach((s, si) => { const j = ub(unused, s.amount + gap); if (j >= 0) { const g = unused[j].amount - s.amount; if (g > gain) { gain = g; mv = ['swap', j, si]; } } });
    if (!mv) break;
    if (mv[0] === 'add') sel.push(unused.splice(mv[1], 1)[0]);
    else { const u = unused.splice(mv[1], 1)[0], s = sel[mv[2]]; sel[mv[2]] = u; unused.splice(ub(unused, s.amount) + 1, 0, s); }
  }
  return sel;
}

// ---------- API cho đại lý ----------
function mine_(r, a) { return Object.keys(r).filter(c => owner_(r[c]) === a.uid).map(c => Object.assign({ code: c }, r[c], a.ctv ? { p: r[c].pc } : {})).sort((x, y) => x.amount - y.amount); }
// danh sách % theo ngày lô của đại lý (hiện trên trang đại lý), mới nhất trước
function dayList_(a) { try { if (a.ctv) return []; const dr = dayRates_(true)[a.d] || {}; return Object.keys(dr).sort((x, y) => { const p = z => z.split('/').map(Number); const A = p(x), B = p(y); return (B[1] * 100 + B[0]) - (A[1] * 100 + A[0]); }).slice(0, 8).map(k => ({ d: k, tiers: dr[k].tiers })); } catch (e) { return []; } }
function view_(a, s, v, r, mayCache) {
  const c = cfg_(), so = stockO_(v).filter(o => inBand_(a, o.amount)), st = stock_(v).filter(o => inBand_(a, o.amount)).concat(so);
  const bands = [[0, 500000, '≤500K'], [500000, 1000000, '500K–1Tr'], [1000000, 2000000, '1Tr–2Tr'], [2000000, 4000000, '2Tr–4Tr'], [4000000, 1e12, '>4Tr']]
    .map(b => { const x = st.filter(o => o.amount >= b[0] && o.amount < b[1]); return { t: b[2], n: x.length, sum: x.reduce((t, o) => t + o.amount, 0) }; });
  // rt chỉ để hiện lên màn hình; % chốt vào cột I do agentTake tự đọc tươi
  // trong tagOf. Nên lấy từ cache được, kể cả ở cuối một lệnh có ghi.
  const rt0 = (a.ctv ? null : (dayRates_(true)[a.d] || {})[todayKey_()]) || rates_(true)[a.d] || {}, rt = a.ctv ? { td: a.own.td, vts: a.own.vts, tiers: [{ from: 0, td: a.own.td, vts: a.own.vts }] } : rt0;
  const sub = !a.ctv && a.sub ? { ownLink: OW_ ? OW_.u : '', ownErr: OW_ && OW_.err ? OW_.err : '', ctvs: (ctvAll_()[a.d] || []), ctvOrders: Object.keys(r).filter(k => r[k].a === a.d && owner_(r[k]) !== a.d).map(k => Object.assign({ code: k, ctv: r[k].cn || String(owner_(r[k])).split('>')[1] }, r[k])).sort((x, y) => (x.ctv > y.ctv ? 1 : x.ctv < y.ctv ? -1 : x.amount - y.amount)) } : {};
  const bell_ = (typeof bellInfo_ === 'function' ? bellInfo_(a.uid) : null);
  return Object.assign({ bell: bell_, svList: svList_(), sv: svu_()[a.uid] || '', svDirect: typeof otpDirectOn_ === 'function' && otpDirectOn_(), name: a.name || a.d, d: a.d, ctv: !!a.ctv, parent: a.parent || '', sub: !a.ctv && !!a.sub, rate: +a.rate || 0, td: rt.td, vts: rt.vts, tiers: rt.tiers || [], limit: +a.limit || 0, min: a.min || 0, max: a.max || 0, mix: !!a.mix, mixTxt: a.mix ? mixText_(a, rt0) : '', chk: chkView_(a), open: c.open !== false, hold: a.ctv ? (a.hold || a.cap || c.hold || 60) : (a.hold || c.hold || 60), days: [],
    stock: { n: st.length, sum: sum_(st), bands, own: so.length ? { n: so.length, sum: sum_(so) } : null }, mine: mine_(r, a), now: Date.now(), undoMs: UNDO_MS }, sub);
}
function agentInfo(pin) {
  const a = agentByPin_(pin), { s, v, r } = load_(a, true);   // true = được đọc cache
  return view_(a, s, v, r, true);
}
function agentTake(pin, q) {
  const a = agentByPin_(pin), c = cfg_();
  if (c.open === false) throw new Error('Kho đang tạm đóng, anh/chị liên hệ chủ kho.');
  const target = Math.round(+q.target || 0), k = Math.round(+q.k || 0), mn = +q.min || 0, mx = +q.max || 0, ty = q.ty === 'TD' || q.ty === 'VTS' ? q.ty : '';
  const rt = rates_()[a.d] || {}, dr = dayRates_()[a.d] || {}, tagOf = (amt) => { const dt = dr[todayKey_()]; let p = dt ? rateAt_(dt, ty, amt) : null; if (p == null) p = rateAt_(rt, ty, amt); return { p: p, t: p != null ? ty + ' ' + pctTxt_(p) + '%' : (ty || '') }; };
  if (!(target > 0)) throw new Error('Nhập số tiền cần lấy');
  const lock = LockService.getScriptLock(); lock.waitLock(30000);
  try {
    const { s, v, r } = load_(a);
    const holding = mine_(r, a).filter(x => x.s === 'hold').reduce((t, x) => t + x.amount, 0);
    if (a.limit && holding + target > +a.limit) throw new Error('Vượt giới hạn giữ đơn (' + Number(a.limit).toLocaleString('vi-VN') + 'đ). Đang giữ ' + holding.toLocaleString('vi-VN') + 'đ.');
    let lo = mn, hi = mx; const cuts = cuts_(rt, dr[todayKey_()] ? { t: dr[todayKey_()] } : {});
    if (a.mix) { // lấy trộn: dải tự chọn nới ra trọn mức
      if (lo) { const b = brk_(cuts, lo); lo = b ? cuts[b - 1] : 0; } if (hi) { const b = brk_(cuts, hi); hi = b < cuts.length ? cuts[b] - 1 : 0; } }
    const okO = o => !r[o.code] && inBand_(a, o.amount) && (!lo || o.amount >= lo) && (!hi || o.amount <= hi);
    const pool = stock_(v).filter(okO), opool = stockO_(v).filter(okO), pk0 = (P1, T, K) => !a.mix ? pickSet_(P1, T, K) : String(ty || '').toUpperCase() === 'VTS' ? vtsMix_(P1, T, cuts, K) : mixPick_(P1, T, cuts, K), pk = (P1, T, K) => { // ưu tiên đơn lô ngày cũ: gộp dần từng ngày lô từ cũ tới mới, lấy nhóm cũ nhất cho được bộ tốt như cả kho
      const full = pk0(P1, T, K), best = sum_(full); if (!full.length) return full; const ages = Array.from(new Set(P1.map(o => lotAge_(o.lot)))).sort((x, y) => x - y); if (ages.length < 2) return full;
      for (let i = 0; i < ages.length - 1; i++) { const sub = pk0(P1.filter(o => lotAge_(o.lot) <= ages[i]), T, K); if (sub.length && sum_(sub) >= best) return sub; } return full; };
    let pick = pk(pool, target, k);   // ưu tiên kho anh Sơn
    if (opool.length) { if (k) { if (!pick.length) pick = pk(pool.concat(opool), target, k); }
      else { const rem = target - sum_(pick); if (rem > 0) pick = pick.concat(pk(opool, rem, 0)); } }
    if (!pick.length) throw new Error('Kho không còn bộ đơn phù hợp — thử số tiền khác hoặc nới dải tiền.');
    const now = Date.now();
    const pc = a.ctv && ty ? (a.own[ty.toLowerCase()] == null ? null : +a.own[ty.toLowerCase()]) : null;
    const gh = a.cap || c.hold || 60, hk = a.ctv ? (a.hold ? Math.min(a.hold, gh) : (a.cap || 0)) : (a.hold || 0), ho = a.hold || 0;   // giờ giữ riêng CTV (kho anh không vượt giờ chung)
    pick.forEach(o => { const cx = a.ctv ? { u: a.uid, cn: a.ctv, pc: pc } : {};
      if (o.src === 'o') { OW_.s.getRange(o.row, 4).setValue(a.ctv || a.name || a.d); const t2 = ty ? ty + (pc != null ? ' ' + pctTxt_(pc) + '%' : '') : ''; if (t2) OW_.s.getRange(o.row, 9).setValue(t2); if (a.ctv) OW_.s.getRange(o.row, 11).setValue('CTV ' + a.ctv);
        r[o.code] = Object.assign({ a: a.d, src: 'o', od: a.d, t: now, s: 'hold', amount: o.amount, lot: o.lot, ty: ty, p: null }, cx, ho ? { h: ho } : {}); OW_.v[o.row - 1][3] = 'x'; return; }
      const g = tagOf(o.amount); s.getRange(o.row, 4).setValue(a.d); if (g.t) s.getRange(o.row, 9).setValue(g.t); if (a.ctv) s.getRange(o.row, 11).setValue('CTV ' + a.ctv);
      r[o.code] = Object.assign({ a: a.d, t: now, s: 'hold', amount: o.amount, lot: o.lot, ty: ty, p: g.p }, cx, hk ? { h: hk } : {}); v[o.row - 1][3] = a.d; });
    saveRes_(r);
    return Object.assign(view_(a, s, v, r), { picked: pick.map(o => o.code) });
  } finally { lock.releaseLock(); }
}
// báo xong: giữ trong danh sách + ghi cột J sổ tháng "KD xong dd/MM HH:mm" (app Sổ › Bank khách lấy theo cột này)
function doneImpl_(a, s, v, r, codes) { const now = Date.now(), tag = 'KD xong ' + Utilities.formatDate(new Date(now), 'Asia/Ho_Chi_Minh', 'dd/MM HH:mm');
  (codes || []).forEach(c => { if (r[c] && owner_(r[c]) === a.uid && r[c].s === 'hold') { r[c].s = 'done'; r[c].t = now;
    const S2 = r[c].src === 'o' ? OW_ && OW_.s ? OW_ : null : { s, v }; if (!S2) return; const i = S2.v.findIndex(row => String(row[1]).trim().toUpperCase() === c); if (i >= 0) S2.s.getRange(i + 1, 10).setValue(tag); } }); }
function retImpl_(a, s, v, r, codes) { (codes || []).forEach(c => { const x = r[c]; if (!x || owner_(x) !== a.uid || x.s !== 'hold') return;
  if (x.src === 'o') { if (OW_ && OW_.s) { const j = OW_.v.findIndex(row => String(row[1]).trim().toUpperCase() === c); if (j >= 0 && String(OW_.v[j][3]).trim()) { clearDI_(OW_.s, j); OW_.v[j][3] = ''; } } delete r[c]; return; }
  const i = v.findIndex(row => String(row[1]).trim().toUpperCase() === c);
  if (i >= 0 && String(v[i][3]).trim().toUpperCase() === a.d) { clearDI_(s, i); v[i][3] = ''; }
  delete r[c]; }); }
function agentDone(pin, codes) {
  const a = agentByPin_(pin), lock = LockService.getScriptLock(); lock.waitLock(30000);
  try { const { s, v, r } = load_(a); doneImpl_(a, s, v, r, codes); saveRes_(r); return view_(a, s, v, r); }
  finally { lock.releaseLock(); }
}
// xong phần đã chọn, trả hết phần còn lại đang giữ
function agentFinish(pin, codes) {
  const a = agentByPin_(pin), lock = LockService.getScriptLock(); lock.waitLock(30000);
  try { const { s, v, r } = load_(a), want = (codes || []).map(c => String(c).trim().toUpperCase());
    const rest = Object.keys(r).filter(c => owner_(r[c]) === a.uid && r[c].s === 'hold' && want.indexOf(c) < 0);
    doneImpl_(a, s, v, r, want); retImpl_(a, s, v, r, rest); saveRes_(r); return Object.assign(view_(a, s, v, r), { returned: rest.length });
  } finally { lock.releaseLock(); }
}
// hoàn tác "báo xong" trong 10 phút (bấm nhầm): trả về trạng thái đang giữ, xóa "KD xong" ở cột J. Anh Sơn đã lấy đơn đó rồi (cột D đổi) thì không hoàn tác được.
const UNDO_MS = 10 * 60000;
function agentUndoDone(pin, codes) {
  const a = agentByPin_(pin), lock = LockService.getScriptLock(); lock.waitLock(30000);
  try { const { s, v, r } = load_(a), now = Date.now(); let n = 0, late = 0, taken = 0;
    (codes || []).map(c => String(c).trim().toUpperCase()).forEach(c => { const x = r[c]; if (!x || owner_(x) !== a.uid || x.s !== 'done') return;
      if (now - (x.t || 0) > UNDO_MS) { late++; return; }
      const own = x.src === 'o', S2 = own ? (OW_ && OW_.s ? OW_ : null) : { s, v }; if (!S2) return;
      const i = S2.v.findIndex(row => String(row[1]).trim().toUpperCase() === c);
      if (!own && (i < 0 || String(S2.v[i][3]).trim().toUpperCase() !== a.d)) { taken++; return; }
      if (i >= 0) { const j = S2.s.getRange(i + 1, 10); if (/^KD xong/.test(String(j.getValue()))) j.setValue(''); }
      x.s = 'hold'; x.t = now; n++; });
    if (!n) throw new Error(late ? 'Quá 10 phút, không hoàn tác được nữa — liên hệ anh Sơn.' : taken ? 'Anh Sơn đã lấy đơn này rồi, không hoàn tác được.' : 'Không có đơn nào để hoàn tác.');
    saveRes_(r); return Object.assign(view_(a, s, v, r), { undone: n });
  } finally { lock.releaseLock(); }
}
// ---------- Trạm check cước: app Sổ của anh (đã đăng nhập otpsms) kéo yêu cầu về check rồi gửi kết quả ----------
function chk_() { return JSON.parse(P.getProperty('chk') || '{"q":[],"seen":0}'); }
function saveChk_(c) { const now = Date.now(); c.q = c.q.filter(x => now - x.t < 6 * 3600e3).slice(-80); P.setProperty('chk', JSON.stringify(c)); }
function chkView_(a) { const c = chk_(), res = {}; let pend = false;
  c.q.filter(x => x.a === a.uid).sort((x, y) => x.t - y.t).forEach(x => { if (x.st !== 'done') { pend = true; x.codes.forEach(k => res[k] = { wait: 1 }); } else Object.keys(x.rows || {}).forEach(k => res[k] = Object.assign({ t: x.dt }, x.rows[k])); });
  const rr = res_(); Object.keys(rr).forEach(k => { const x = rr[k]; if (owner_(x) !== a.uid || x.cr == null) return; if (!res[k] || (res[k].t || 0) < (x.ct || 0)) res[k] = { t: x.ct, rem: x.cr, st: x.cr === 0 ? 'Hết cước' : 'Còn cước', by: 'son' }; });
  const mine = c.q.filter(x => x.a === a.uid && x.st !== 'done');
  const err = mine.length ? (mine[mine.length - 1].err || '') : '';
  const ot = typeof otpState_ === 'function' ? otpState_() : null;
  return { on: Date.now() - (c.seen || 0) < 90000 || Date.now() - ((c.sa || {})[a.uid] || 0) < 90000, own: Date.now() - ((c.sa || {})[a.uid] || 0) < 90000, seen: c.seen || 0, pend: pend, err: err, dead: !!(ot && !ot.ok), res: res }; }
function agentCheck(pin, codes) {
  const a = agentByPin_(pin), lock = LockService.getScriptLock(); lock.waitLock(30000);
  let out, direct = null;
  try { const r = res_(), want = (codes || []).map(c => String(c).trim().toUpperCase()).filter(c => r[c] && owner_(r[c]) === a.uid).slice(0, 60);
    if (!want.length) throw new Error('Chọn đơn của anh/chị để check cước');
    const c = chk_(); if (c.q.some(x => x.a === a.uid && x.st !== 'done')) throw new Error('Đang có lượt check chờ trạm, đợi xong rồi check tiếp');
    const it = { id: Utilities.getUuid().slice(0, 8), a: a.uid, codes: want, t: Date.now(), st: 'wait' };
    c.q.push(it);
    // Gọi thẳng otpsms từ máy chủ: đánh dấu đang chạy để trạm không giành mất.
    if (typeof otpDirectOn_ === 'function' && otpDirectOn_()) { it.st = 'run'; it.rt = Date.now(); direct = it; }
    saveChk_(c);
    out = chkView_(a);
  } finally { lock.releaseLock(); }

  // Check ngay tại đây, NGOÀI khóa (một đợt 23 mã mất vài giây, giữ khóa
  // lâu sẽ chặn đại lý khác). Hỏng thì trả về 'wait' cho trạm cũ nhặt.
  if (direct) {
    let rows = null, loi = '';
    try { rows = otpCheck_(direct.codes, svFor_(a.uid)); } catch (e) { loi = String(e && e.message || e);
      // Phiên otpsms chết: đánh dấu ngay để đại lý và Chủ kho thấy cảnh báo,
      // thay vì ngồi nhìn "đang chờ trạm" trong khi chẳng còn trạm nào chạy.
      if (/phiên hết hạn|OTP_COOKIE|cookie/i.test(loi) && typeof otpMarkDead_ === 'function') otpMarkDead_(loi);
    }
    lock.waitLock(30000);
    try { const c2 = chk_(), x = c2.q.find(y => y.id === direct.id);
      if (x) { if (rows && rows.length) chkDone_(c2, x, rows, Date.now()); else { x.st = 'wait'; delete x.rt; x.err = loi.slice(0, 120); } saveChk_(c2); }
    } finally { lock.releaseLock(); }
    if (rows && rows.length) return chkView_(a);   // có kết quả ngay trong lượt này
  }

  // Chưa bật gọi thẳng, hoặc gọi hỏng → rung chuông cho trạm nhặt như cũ.
  try { if (typeof supaBell_ === 'function') supaBell_([a.uid, 'son']); } catch (e) {}
  return chkView_(a);
}
function agentCheckView(pin) { return chkView_(agentByPin_(pin)); }
// Trạm của chính đại lý/CTV trên web: bookmarklet chạy trong trang otpsms (đã tự đăng nhập), kéo yêu cầu của riêng mình về check rồi gửi kết quả
function chkDone_(c, x, rows, now) { const o = {}; (rows || []).forEach(r => { const q = Array.isArray(r) ? { code: r[0], rem: r[1], st: r[2] } : r, k = String(q.code || '').trim().toUpperCase();
    if (x.codes.indexOf(k) >= 0) o[k] = { rem: q.rem == null ? null : +q.rem, st: String(q.st || '').slice(0, 60) }; });
  x.rows = o; x.st = 'done'; x.dt = now; return Object.keys(o).length; }
function agentStationPull(pin) {
  const a = agentByPin_(pin), lock = LockService.getScriptLock(); if (!lock.tryLock(10000)) return { busy: true };
  try { const c = chk_(), now = Date.now(); c.sa = c.sa || {}; c.sa[a.uid] = now;
    const x = c.q.find(y => y.a === a.uid && (y.st === 'wait' || (y.st === 'run' && now - y.rt > 5 * 60000)));
    if (x) { x.st = 'run'; x.rt = now; } saveChk_(c);
    const bl = (typeof bellInfo_ === 'function' ? bellInfo_(a.uid) : null);
    return x ? { id: x.id, codes: x.codes, name: a.name || a.d, bell: bl } : { name: a.name || a.d, bell: bl };
  } finally { lock.releaseLock(); }
}
function agentStationPush(pin, id, rows) {
  const a = agentByPin_(pin), lock = LockService.getScriptLock(); lock.waitLock(30000);
  try { const c = chk_(), now = Date.now(), x = c.q.find(y => y.id === id && y.a === a.uid); if (!x) return { gone: true };
    c.sa = c.sa || {}; c.sa[a.uid] = now; const n = chkDone_(c, x, rows, now); saveChk_(c); return { n };
  } finally { lock.releaseLock(); }
}
function api_(b) {
  const lock = LockService.getScriptLock();
  if (!lock.tryLock(10000)) { if (b.a === 'chkPull') return { reqs: [], busy: true }; throw new Error('Kho đang bận, thử lại'); }
  try { const c = chk_(), now = Date.now();
    if (b.a === 'chkPull') { c.seen = now; const reqs = c.q.filter(x => (x.st === 'wait' || (x.st === 'run' && now - x.rt > 5 * 60000)) && !(now - ((c.sa || {})[x.a] || 0) < 90000));
      reqs.forEach(x => { x.st = 'run'; x.rt = now; }); saveChk_(c); return { reqs: reqs.map(x => ({ id: x.id, a: x.a, codes: x.codes })) }; }
    if (b.a === 'chkPush') { const x = c.q.find(y => y.id === b.id); if (!x) return { gone: true };
      const rows = {}; (b.rows || []).forEach(o => { const k = String(o.code || '').trim().toUpperCase(); if (x.codes.indexOf(k) >= 0) rows[k] = { rem: o.rem == null ? null : +o.rem, st: String(o.st || '').slice(0, 60) }; });
      x.rows = rows; x.st = 'done'; x.dt = now; c.seen = now; saveChk_(c); return { n: Object.keys(rows).length }; }
    if (b.a === 'chkNote') { // anh check ở app Sổ → ghi kết quả cho các đơn đang có trên Kho đơn
      const r = res_(); let n = 0;
      (b.rows || []).forEach(o => { const k = String(o.code || '').trim().toUpperCase(); if (!r[k] || o.rem == null) return; const v = +o.rem; if (isNaN(v)) return; r[k].cr = v; r[k].ct = now; n++; });
      if (n) saveRes_(r); return { n: n }; }
    if (b.a === 'cookie') {   // app Sổ gửi cookie phiên otpsms của anh lên (cần mã quản lý)
      const ck = String(b.cookie || '').trim();
      if (ck.length < 20) throw new Error('Cookie rỗng — mở tab Check cước đăng nhập otpsms trước');
      P.setProperty('OTP_COOKIE', ck);
      let alive = false, loi = '';   // KHÔNG đặt tên 'ok': trùng vỏ bọc {ok:true} của api_
      try { if (typeof otpKeepAlive === 'function') { otpKeepAlive(); alive = (JSON.parse(P.getProperty('OTP_ALIVE') || '{}').ok === true); } }
      catch (e) { loi = String(e && e.message || e); }
      return { alive: alive, ckErr: loi, n: ck.length };
    }
    if (b.a === 'bell') { return { bell: (typeof bellInfo_ === 'function' ? bellInfo_('son') : null) }; }  // chuông Realtime cho trạm anh
    if (b.a === 'ping') { c.seen = now; saveChk_(c); return {}; }
    throw new Error('Lệnh không hợp lệ');
  } finally { lock.releaseLock(); }
}
function agentReturn(pin, codes) {
  const a = agentByPin_(pin), lock = LockService.getScriptLock(); lock.waitLock(30000);
  try { const { s, v, r } = load_(a); retImpl_(a, s, v, r, codes); saveRes_(r); return view_(a, s, v, r); }
  finally { lock.releaseLock(); }
}

// đại lý (được bật CTV) lưu danh sách CTV của mình: tên, PIN, % TD/VTS, mức đơn (trong phạm vi của đại lý), lấy trộn, giữ tối đa, bật
function agentSvSave(pin, sv) {
  const a = agentByPin_(pin), u = svu_();
  const v = String(sv == null ? '' : sv).trim().slice(0, 20);
  if (!v) delete u[a.uid]; else u[a.uid] = v;
  saveSvu_(u);
  return { sv: v };
}
function agentCtvSave(pin, list) {
  const a = agentByPin_(pin); if (a.ctv || !a.sub) throw new Error('Tài khoản này không được tạo CTV');
  const lock = LockService.getScriptLock(); lock.waitLock(30000);
  try { const c = cfg_(), all = ctvAll_(), pc = x => { const t = String(x == null ? '' : x).trim().replace(',', '.'); return t === '' ? null : +t; };
    const out = (list || []).filter(t => String(t.name || '').trim() || String(t.pin || '').trim()).map(t => {
      const name = String(t.name || '').trim(), p = String(t.pin || '').trim();
      if (!name) throw new Error('CTV thiếu tên'); if (!/^\d{4,8}$/.test(p)) throw new Error('PIN của ' + name + ' phải là 4–8 chữ số');
      const td = pc(t.td), vts = pc(t.vts); if ([td, vts].some(x => x != null && (isNaN(x) || x < 0 || x > 10))) throw new Error('% của ' + name + ' không hợp lệ');
      return { name, k: norm_(name), pin: p, td, vts, min: amt_(t.min), max: amt_(t.max), mix: !!t.mix, limit: amt_(t.limit), hold: Math.max(0, Math.min(24 * 60, Math.round(+String(t.hold || '').replace(/[^\d]/g, '') || 0))), on: t.on !== false }; });
    const ks = out.map(t => t.k); if (new Set(ks).size !== ks.length) throw new Error('Hai CTV trùng tên');
    const used = new Set(c.agents.map(x => String(x.pin))); Object.keys(all).forEach(pd => { if (pd !== a.d) (all[pd] || []).forEach(t => used.add(String(t.pin))); });
    const ps = out.map(t => t.pin); if (new Set(ps).size !== ps.length) throw new Error('Hai CTV trùng PIN');
    const bad = out.find(t => used.has(t.pin)); if (bad) throw new Error('PIN của ' + bad.name + ' đã có người dùng, chọn PIN khác');
    all[a.d] = out; P.setProperty('ctv', JSON.stringify(all));
    const { s, v, r } = load_(a); return view_(a, s, v, r);
  } finally { lock.releaseLock(); }
}

// đại lý có CTV lưu link sheet kho riêng (trống = bỏ). Sheet phải chia sẻ quyền sửa cho tài khoản chạy Kho đơn.
function agentOwnSave(pin, link) {
  const a = agentByPin_(pin); if (a.ctv || !a.sub) throw new Error('Tài khoản này không được gắn kho riêng');
  const lock = LockService.getScriptLock(); lock.waitLock(30000);
  try { const u = String(link || '').trim(), all = ownAll_();
    if (u) { let os; try { os = openOwn_(u); os.getLastRow(); } catch (e) { throw new Error('Không mở được sheet kho riêng — kiểm tra link và chia sẻ quyền sửa cho ' + Session.getEffectiveUser().getEmail()); } all[a.d] = u; }
    else delete all[a.d];
    P.setProperty('own', JSON.stringify(all)); const { s, v, r } = load_(a); return view_(a, s, v, r);
  } finally { lock.releaseLock(); }
}

// ---------- API cho chủ kho ----------
function admin_(key) { if (key !== MA_QUAN_LY) { Utilities.sleep(800); throw new Error('Sai mã quản lý'); } }
function adminInfo(key) {
  admin_(key); const c = cfg_(); let name = '', r = res_(), st = null;
  try { const b = book_(); name = b.getName(); const s = b.getSheets()[0], v = readAll_(s); r = expire_(s, v); const x = stock_(v); st = { n: x.length, sum: x.reduce((t, o) => t + o.amount, 0) }; } catch (e) { name = 'Lỗi: ' + e.message; }
  let locked = []; try { const s2 = sheet_(), v2 = readAll_(s2); locked = v2.filter(r => /^KHOA /.test(String(r[7] || ''))).map(r => ({ code: String(r[1]).trim().toUpperCase(), amount: +r[2] || 0, at: String(r[7]).slice(5) })); } catch (e) { }
  return { cfg: c, otp: typeof otpState_ === 'function' ? otpState_() : null, svList: svList_(), svu: svu_(), svDirect: typeof otpDirectOn_ === 'function' && otpDirectOn_(), sheetName: name, stock: st, locked, res: Object.keys(r).filter(k => r[k].src !== 'o').map(k => Object.assign({ code: k }, r[k])).sort((a, b) => b.t - a.t), now: Date.now() };
}
function adminSvRefresh(key) {
  admin_(key);
  if (typeof otpServers !== 'function') throw new Error('Chưa cài otp.gs');
  return { list: otpServers(true) };
}
function adminSave(key, c) {
  if (typeof cacheDrop_ === 'function') { cacheDrop_('so'); cacheDrop_('rt'); cacheDrop_('dr'); }
  admin_(key);
  const agents = (c.agents || []).filter(a => a.d && a.pin).map(a => ({ name: String(a.name || a.d).trim(), d: String(a.d).trim().toUpperCase().normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/đ/gi, 'D').replace(/\s+/g, ''), pin: String(a.pin).trim(), rate: +String(a.rate).replace(',', '.') || 0, limit: +String(a.limit || 0).replace(/[^\d]/g, '') || 0, min: amt_(a.min), max: amt_(a.max), mix: !!a.mix, sub: !!a.sub, hold: (h => h && h < 5 ? 5 : Math.min(h, 1440))(Math.round(+String(a.hold || '').replace(/[^\d]/g, '') || 0)), on: a.on !== false }));
  const pins = agents.map(a => a.pin); if (new Set(pins).size !== pins.length) throw new Error('Hai đại lý trùng mã PIN');
  const cp = new Set(); Object.values(ctvAll_()).forEach(l => (l || []).forEach(t => cp.add(String(t.pin)))); const dup = agents.find(a => cp.has(a.pin)); if (dup) throw new Error('PIN của ' + dup.name + ' trùng PIN một CTV');
  saveCfg_({ sheet: String(c.sheet || '').trim(), hold: Math.max(5, +c.hold || 60), open: c.open !== false, sv: String(c.sv == null ? '' : c.sv).trim().slice(0, 20), agents });
  return adminInfo(key);
}
// xóa hẳn 1 đại lý (cột D = d): chặn nếu còn đơn đang giữ; dọn luôn CTV + kho riêng của đại lý đó
function adminDelete(key, d) {
  admin_(key); const lock = LockService.getScriptLock(); lock.waitLock(30000);
  try { const c = cfg_(), k = norm_(d), ag = (c.agents || []).find(a => norm_(a.d) === k); if (!ag) throw new Error('Không thấy đại lý này (đã lưu chưa?)');
    const r = res_(), hold = Object.keys(r).filter(x => r[x].a === ag.d && r[x].s === 'hold' && r[x].src !== 'o');
    if (hold.length) throw new Error(ag.name + ' còn ' + hold.length + ' đơn đang giữ — thu hồi hoặc chờ báo xong rồi xóa');
    c.agents = c.agents.filter(a => a !== ag); saveCfg_(c);
    const cv = ctvAll_(); if (cv[ag.d]) { delete cv[ag.d]; P.setProperty('ctv', JSON.stringify(cv)); }
    const ow = ownAll_(); if (ow[ag.d]) { delete ow[ag.d]; P.setProperty('own', JSON.stringify(ow)); }
    return adminInfo(key);
  } finally { if (typeof cacheDrop_ === 'function') cacheDrop_('so'); lock.releaseLock(); }
}
function adminRelease(key, codes) {
  admin_(key); const lock = LockService.getScriptLock(); lock.waitLock(30000);
  try { const s = sheet_(), v = readAll_(s), r = res_();
    (codes || []).forEach(c => { const x = r[c]; if (!x || x.src === 'o') return; if (x.s === 'hold') { const i = v.findIndex(row => String(row[1]).trim().toUpperCase() === c); if (i >= 0 && String(v[i][3]).trim().toUpperCase() === x.a) clearDI_(s, i); } delete r[c]; });
    saveRes_(r); return adminInfo(key);
  } finally { lock.releaseLock(); }
}

// khóa mã khỏi kho: ghi "KHOA dd/MM HH:mm" vào cột H (kho bỏ dòng có H). Chỉ khóa mã còn trống (D, H trống). Nhập mã đầy đủ hoặc 5 số cuối.
function adminLock(key, codes) {
  admin_(key); const lock = LockService.getScriptLock(); lock.waitLock(30000);
  try { const s = sheet_(), v = readAll_(s), tag = 'KHOA ' + Utilities.formatDate(new Date(), 'Asia/Ho_Chi_Minh', 'dd/MM HH:mm'), ok = [], bad = [];
    const want = Array.from(new Set((codes || []).map(c => String(c).replace(/[^0-9A-Za-z]/g, '').toUpperCase()).filter(Boolean)));
    want.forEach(w => { const hit = []; v.forEach((r, i) => { const c = String(r[1]).trim().toUpperCase(); if (/^[A-Z]{2}\d{8,}/.test(c) && (c === w || (w.length >= 4 && w.length < c.length && c.endsWith(w)))) hit.push(i); });
      if (!hit.length) { bad.push(w + ' (không có trong sổ)'); return; } if (hit.length > 1) { bad.push(w + ' (trùng ' + hit.length + ' mã, nhập đầy đủ hơn)'); return; }
      const i = hit[0], r = v[i]; if (String(r[3]).trim()) { bad.push(String(r[1]).trim() + ' (đã có tên ở cột D)'); return; } if (String(r[7] == null ? '' : r[7]).trim()) { bad.push(String(r[1]).trim() + ' (cột H đã có: ' + String(r[7]).trim() + ')'); return; }
      s.getRange(i + 1, 8).setValue(tag); v[i][7] = tag; ok.push(String(r[1]).trim().toUpperCase()); });
    return Object.assign(adminInfo(key), { lockOk: ok, lockBad: bad });
  } finally { if (typeof cacheDrop_ === 'function') cacheDrop_('so'); lock.releaseLock(); }
}
function adminUnlock(key, codes) {
  admin_(key); const lock = LockService.getScriptLock(); lock.waitLock(30000);
  try { const s = sheet_(), v = readAll_(s), set = new Set((codes || []).map(c => String(c).trim().toUpperCase()));
    v.forEach((r, i) => { const c = String(r[1]).trim().toUpperCase(); if (set.has(c) && /^KHOA /.test(String(r[7] || ''))) s.getRange(i + 1, 8).setValue(''); });
    return adminInfo(key);
  } finally { lock.releaseLock(); }
}
