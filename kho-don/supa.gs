// ===== SUPABASE — cầu nối cho Kho đơn (bước 1) =====
// Dán file này vào dự án Apps Script "Kho đơn Điện Sơn" (thêm file mới tên `supa`).
// Secret key KHÔNG nằm trong file này — đọc từ Script Properties `SUPA_SECRET`.
// Cài: Cài đặt dự án › Thuộc tính của tập lệnh › SUPA_SECRET = sb_secret_…

const SUPA_URL = 'https://mlakwipalnrhdkunrbjg.supabase.co';

function supaKey_() {
  const k = P.getProperty('SUPA_SECRET');
  if (!k) throw new Error('Chưa cài SUPA_SECRET trong Thuộc tính của tập lệnh');
  return k;
}

// Bật/tắt dùng Supabase. Chưa đặt = tắt → mọi thứ chạy y như cũ.
function supaOn_() { return P.getProperty('SUPA_ON') === '1'; }

function supa_(method, path, body, extraHeaders) {
  const k = supaKey_();
  const h = Object.assign({
    apikey: k,
    Authorization: 'Bearer ' + k,
    'Content-Type': 'application/json'
  }, extraHeaders || {});
  const res = UrlFetchApp.fetch(SUPA_URL + '/rest/v1/' + path, {
    method: method,
    headers: h,
    payload: body == null ? undefined : JSON.stringify(body),
    muteHttpExceptions: true
  });
  const code = res.getResponseCode(), txt = res.getContentText();
  if (code < 200 || code >= 300) throw new Error('Supabase ' + code + ': ' + txt.slice(0, 300));
  return txt ? JSON.parse(txt) : null;
}

const supaGet_  = (path)       => supa_('get', path);
const supaDel_  = (path)       => supa_('delete', path, null, { Prefer: 'return=minimal' });
// Ghi đè theo khóa chính (insert hoặc update)
const supaUp_   = (table, rows) => rows.length
  ? supa_('post', table, rows, { Prefer: 'resolution=merge-duplicates,return=minimal' })
  : null;

// ---------- map giữa tên trường Code.gs và tên cột Supabase ----------
const num_  = x => (x === '' || x == null ? null : +x);

function agentRow_(a, ownLink) {
  return {
    d: a.d, name: a.name || null, pin: String(a.pin),
    enabled: a.on !== false,
    rate: num_(a.rate), max_hold: num_(a.limit),
    amt_min: num_(a.min), amt_max: num_(a.max),
    mix: !!a.mix, sub: !!a.sub,
    hold_min: num_(a.hold),
    own_sheet: ownLink || null
  };
}
function ctvRow_(d, t) {
  return {
    agent_d: d, name: t.name, k: t.k || norm_(t.name), pin: String(t.pin),
    td: num_(t.td), vts: num_(t.vts),
    amt_min: num_(t.min), amt_max: num_(t.max),
    mix: !!t.mix, max_hold: num_(t.limit), hold_min: num_(t.hold),
    enabled: t.on !== false
  };
}

// ============================================================
// 1) THỬ KẾT NỐI — chạy hàm này trước tiên
// ============================================================
function supaTest() {
  const out = [];
  try {
    supaKey_();
    out.push('✓ Đã thấy SUPA_SECRET');
  } catch (e) { Logger.log('✗ ' + e.message); return; }

  ['kho_config', 'kho_agents', 'kho_ctv', 'kho_orders', 'kho_check_queue'].forEach(t => {
    try { const r = supaGet_(t + '?select=*&limit=1'); out.push('✓ ' + t + ' — ' + r.length + ' dòng mẫu'); }
    catch (e) { out.push('✗ ' + t + ' — ' + e.message); }
  });
  Logger.log(out.join('\n'));
}

// ============================================================
// 2) SAO LƯU property hiện tại ra Drive (chạy TRƯỚC khi chuyển)
// ============================================================
function supaBackup() {
  const all = P.getProperties();
  const name = 'kho-don-properties-' + Utilities.formatDate(new Date(), 'GMT+7', 'yyyyMMdd-HHmm') + '.json';
  const keep = {};
  Object.keys(all).forEach(k => { if (k !== 'SUPA_SECRET') keep[k] = all[k]; });  // không sao lưu key
  const f = DriveApp.createFile(name, JSON.stringify(keep, null, 2), MimeType.PLAIN_TEXT);
  Logger.log('Đã lưu ' + name + '\n' + f.getUrl() + '\n(' + Object.keys(keep).join(', ') + ')');
}

// ============================================================
// 3) ĐẨY cfg / ctv / own lên Supabase (chạy sau khi đã sao lưu)
//    Không xóa property nào — chạy lại nhiều lần được.
// ============================================================
function supaPushCfg() {
  const c = cfg_(), ctv = ctvAll_(), own = ownAll_();

  supaUp_('kho_config', [{ id: 1, sheet_link: c.sheet || null, hold: c.hold || 60, open: c.open !== false }]);

  const agents = (c.agents || []).filter(a => a && a.d);
  supaUp_('kho_agents', agents.map(a => agentRow_(a, own[a.d])));

  // CTV: xóa sạch rồi ghi lại, vì `ctv` là mảng thay toàn bộ mỗi lần lưu
  supaDel_('kho_ctv?id=gt.0');
  const rows = [];
  Object.keys(ctv).forEach(d => (ctv[d] || []).forEach(t => { if (t && t.pin) rows.push(ctvRow_(d, t)); }));
  supaUp_('kho_ctv', rows);

  Logger.log('Đã đẩy: ' + agents.length + ' đại lý · ' + rows.length + ' CTV · ' +
             Object.keys(own).length + ' kho riêng');
}

// ============================================================
// 4) ĐỌC NGƯỢC để đối chiếu
// ============================================================
function supaCheckCfg() {
  const c = cfg_(), ctv = ctvAll_();
  const nA = (c.agents || []).filter(a => a && a.d).length;
  let nC = 0; Object.keys(ctv).forEach(d => nC += (ctv[d] || []).length);

  const sA = supaGet_('kho_agents?select=d,pin,enabled'), sC = supaGet_('kho_ctv?select=agent_d,k,pin');
  const miss = (c.agents || []).filter(a => a && a.d && !sA.find(x => x.d === a.d)).map(a => a.d);

  Logger.log([
    'Apps Script : ' + nA + ' đại lý · ' + nC + ' CTV',
    'Supabase    : ' + sA.length + ' đại lý · ' + sC.length + ' CTV',
    miss.length ? '✗ Thiếu trên Supabase: ' + miss.join(', ') : '✓ Khớp đủ đại lý'
  ].join('\n'));
}

// ============================================================
// 5) CHUÔNG BÁO cho trạm check (bước 2)
//    Supabase chỉ nhận một dòng "có việc rồi": token + giờ.
//    Không có mã hóa đơn, không có tên ai trong đó.
//    Trạm nghe chuông rồi vẫn gọi chkPull / agentStationPull
//    của Apps Script như cũ — luật giành việc không đổi.
// ============================================================

// Bật/tắt riêng cho chuông. Chưa đặt = tắt → mọi thứ chạy y như cũ.
function supaBell_on_() { return P.getProperty('SUPA_BELL') === '1'; }

// Muối để băm uid thành token. Tự sinh lần đầu, sau đó giữ nguyên.
function bellSalt_() {
  let s = P.getProperty('SUPA_BELL_SALT');
  if (!s) { s = Utilities.getUuid(); P.setProperty('SUPA_BELL_SALT', s); }
  return s;
}

// uid ('DUCVENUS', 'DUCVENUS>QUYNH', hoặc 'son') → token 16 ký tự.
// Băm một chiều: ai nhặt được token cũng không suy ra được là ai.
function bellToken_(uid) {
  const b = Utilities.computeHmacSha256Signature(String(uid), bellSalt_());
  return b.map(x => ('0' + (x & 0xff).toString(16)).slice(-2)).join('').slice(0, 16);
}

// Rung chuông cho một hoặc nhiều trạm. Lỗi thì nuốt — chuông hỏng
// không được phép làm hỏng lượt check của đại lý.
function supaBell_(uids) {
  if (!supaBell_on_()) return;
  const rows = (uids || []).filter(Boolean).map(u => ({ token: bellToken_(u), kind: 'check' }));
  if (!rows.length) return;
  supaUp_('kho_bell', rows);
  // dọn chuông cũ hơn 1 giờ cho bảng khỏi phình
  try {
    const cut = new Date(Date.now() - 3600000).toISOString();
    supaDel_('kho_bell?created_at=lt.' + encodeURIComponent(cut));
  } catch (e) {}
}

// Trạm cần biết token của mình. Hàm này cho app Sổ / trang đại lý hỏi.
// Trả cả URL và publishable key để trạm tự nối Realtime.
// Key này đọc từ Thuộc tính của tập lệnh nếu có, để lúc xoay key không phải sửa code.
const SUPA_PUBLISHABLE = P.getProperty('SUPA_PUBLISHABLE') || 'sb_publishable_MYo7zZYEerknEZCQdwh40Q__pije6-L';
function bellInfo_(uid) {
  if (!supaBell_on_()) return null;
  return { url: SUPA_URL, key: SUPA_PUBLISHABLE, token: bellToken_(uid) };
}

// Chạy tay để xem token của anh (trạm app Sổ) — dán vào app nếu cần.
function supaBellTest() {
  if (!supaBell_on_()) { Logger.log('SUPA_BELL chưa bật (đặt = 1 trong Thuộc tính của tập lệnh)'); return; }
  supaBell_(['son']);
  const t = bellToken_('son');
  const r = supaGet_('kho_bell?select=id,token,created_at&token=eq.' + t + '&order=id.desc&limit=3');
  Logger.log('token trạm anh: ' + t + '\nchuông vừa ghi: ' + JSON.stringify(r));
}

// ===== ĐO TỐC ĐỘ (16/12) — giữ lại để đo lại khi cần =====
// Kết quả đo thật trên sổ T12 (3876 dòng):
//   mở sổ openById 497ms · đọc A1:H 487ms · Bang % 287ms · % theo ngay 342ms  → ~1,7 giây
//   Supabase từ Apps Script: 1453 / 1081 / 1063 ms cho 14 dòng  → CHẬM HƠN đọc sheet
//   CacheService: ghi 111ms · đọc 93ms cho cả 3876 dòng (287 KB, chia 4 mảnh)
// Kết luận: đổi nguồn dữ liệu sang Supabase mà vẫn đi qua Apps Script thì CHẬM ĐI,
// vì UrlFetchApp tốn ~1 giây mỗi lần gọi ra ngoài. Muốn nhanh thì (a) cache trong
// Apps Script, hoặc (b) trang web gọi thẳng Supabase, không qua Apps Script.
function benchKho() {
  var out = []; var t0 = Date.now();
  function mark(n) { out.push((Date.now() - t0) + ' ms  ' + n); t0 = Date.now(); }
  var b = book_();          mark('mo so (openById)');
  var s = b.getSheets()[0]; mark('lay tab dau');
  var v = readAll_(s);      mark('doc A1:H (' + v.length + ' dong)');
  var st = stock_(v);       mark('loc kho (' + st.length + ' don)');
  var rt = rates_();        mark('Bang % (' + Object.keys(rt).length + ' khach)');
  var dr = dayRates_();     mark('% theo ngay (' + Object.keys(dr).length + ' khach)');
  var rr = res_();          mark('property res (' + Object.keys(rr).length + ' ma)');
  chk_();                   mark('property chk');
  Logger.log(['BAN CAN KHO DON'].concat(out).join(String.fromCharCode(10)));
}
function benchSupa() {
  var out = [];
  for (var i = 0; i < 3; i++) {
    var t0 = Date.now();
    var r = supaGet_('kho_agents?select=*');
    out.push((Date.now() - t0) + ' ms  doc kho_agents (' + r.length + ' dong)');
  }
  var t1 = Date.now();
  supaGet_('kho_bell?select=id&limit=1');
  out.push((Date.now() - t1) + ' ms  doc kho_bell 1 dong');
  Logger.log(['DO SUPABASE TU APPS SCRIPT'].concat(out).join(String.fromCharCode(10)));
}
function benchCache() {
  var out = [], c = CacheService.getScriptCache();
  var v = readAll_(sheet_());
  var s = JSON.stringify({ v: v, t: Date.now() });
  out.push('goi du lieu: ' + Math.round(s.length / 1024) + ' KB (' + v.length + ' dong)');
  var t0 = Date.now();
  var parts = []; for (var i = 0; i < s.length; i += 90000) parts.push(s.slice(i, i + 90000));
  var o = {}; for (var k = 0; k < parts.length; k++) o['bk' + k] = parts[k];
  o['bkn'] = String(parts.length);
  c.putAll(o, 300);
  out.push((Date.now() - t0) + ' ms  GHI cache (' + parts.length + ' manh)');
  t0 = Date.now();
  var n = +c.get('bkn'), ks = []; for (var j = 0; j < n; j++) ks.push('bk' + j);
  var got = c.getAll(ks), str = ''; for (var j2 = 0; j2 < n; j2++) str += got['bk' + j2];
  var back = JSON.parse(str);
  out.push((Date.now() - t0) + ' ms  DOC cache (' + back.v.length + ' dong)');
  t0 = Date.now(); rates_(); out.push((Date.now() - t0) + ' ms  Bang % doc thang tu sheet (de so sanh)');
  Logger.log(['DO CACHESERVICE'].concat(out).join(String.fromCharCode(10)));
}

// Đo đúng đường đại lý mở trang (agentInfo). Kết quả 16/12 sau khi có cache:
//   lần 1 (cache lạnh) 2456 ms · lần 2 166 ms · lần 3 201 ms · lần 4 164 ms
function benchAgent() {
  var c = cfg_(), ds = (c.agents || []).filter(function (x) { return x.on !== false; });
  if (!ds.length) { Logger.log('khong co dai ly nao'); return; }
  var a = agentByPin_(ds[0].pin);
  var out = ['dai ly: ' + (a.name || a.d)];
  cacheDrop_('so'); cacheDrop_('rt'); cacheDrop_('dr');
  for (var i = 0; i < 4; i++) {
    var t0 = Date.now(); var L = load_(a, true); var t1 = Date.now();
    var vw = view_(a, L.s, L.v, L.r, true); var t2 = Date.now();
    out.push('lan ' + (i + 1) + ': load ' + (t1 - t0) + ' ms + view ' + (t2 - t1) + ' ms = ' + (t2 - t0) + ' ms   (kho ' + vw.stock.n + ' don)');
  }
  Logger.log(['DO AGENTINFO CO CACHE'].concat(out).join(String.fromCharCode(10)));
}

// Đo phần ĐỌC của đường GHI (lấy đơn / trả đơn), đúng thứ tự thật. KHÔNG ghi gì.
// Lưu ý: đo lúc khuya rất nhiễu — ba lần chạy liên tiếp 16/12 lúc 23:25–23:27 cho
// load_ 965 / 1870 / 1180 ms và view_ 808 / 1861 ms. Muốn có số tin được thì đo
// nhiều lần vào giờ đại lý làm việc, đừng tin một lần chạy.
function benchWrite() {
  var c = cfg_(), ds = (c.agents || []).filter(function (x) { return x.on !== false; });
  var a = agentByPin_(ds[0].pin);
  var out = ['dai ly: ' + (a.name || a.d)];
  cacheDrop_('so'); cacheDrop_('rt'); cacheDrop_('dr');
  var t0 = Date.now(); var L = load_(a, false);
  out.push((Date.now() - t0) + ' ms  1) load_ tuoi (bat buoc, khong cache duoc)');
  t0 = Date.now(); rates_(); dayRates_();
  out.push((Date.now() - t0) + ' ms  2) rates_ + dayRates_ tuoi = cai agentTake dung de chot cot I');
  t0 = Date.now(); view_(a, L.s, L.v, L.r, false);
  out.push((Date.now() - t0) + ' ms  3) view_ cuoi lenh ghi (gio lay % tu cache buoc 2)');
  Logger.log(['DO DUONG GHI KHO DON'].concat(out).join(String.fromCharCode(10)));
}
