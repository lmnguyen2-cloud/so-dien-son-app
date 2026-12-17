// ===== THỬ GỌI THẲNG otpsms TỪ MÁY CHỦ (chưa dùng thật) =====
//
// Ý tưởng: trạm check không làm gì bí ẩn — nó POST danh sách mã tới
// /electric/CheckBill kèm cookie phiên đăng nhập, rồi đọc bảng HTML.
// Nếu Apps Script gọi thẳng được thì bỏ hẳn trạm: không điện thoại,
// không trình duyệt, không app nào phải sống.
//
// ẨN SỐ: Apps Script chạy trên máy chủ Google (Mỹ). Nếu otpsms gắn phiên
// với IP hoặc trình duyệt thì cookie sẽ bị từ chối. File này chỉ để TRẢ LỜI
// câu đó, chưa đụng vào nghiệp vụ.
//
// Cài: Cài đặt dự án › Thuộc tính của tập lệnh › OTP_COOKIE = chuỗi cookie
// chép từ F12 › Application › Cookies trên máy đã đăng nhập otpsms.
// Dạng: ten1=gia_tri_1; ten2=gia_tri_2

const OTP_BASE = 'https://otpsms.pro';
const OTP_UA = 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 ' +
               '(KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36';

function otpCookie_() {
  const c = P.getProperty('OTP_COOKIE');
  if (!c) throw new Error('Chưa cài OTP_COOKIE trong Thuộc tính của tập lệnh');
  return c;
}

function otpFetch_(path, payload) {
  const o = {
    method: payload ? 'post' : 'get',
    headers: {
      Cookie: otpCookie_(),
      'User-Agent': OTP_UA,
      'Accept-Language': 'vi,en;q=0.9',
      Referer: OTP_BASE + '/electric/index'
    },
    followRedirects: false,
    muteHttpExceptions: true
  };
  if (payload) o.payload = payload;
  return UrlFetchApp.fetch(OTP_BASE + path, o);
}

// Trang nào có ô nhập mã? Thử vài đường quen thuộc.
const OTP_PAGES = ['/electric/CheckBill', '/electric/index', '/electric/Check', '/electric'];

// ============================================================
// 1) THỬ ĐĂNG NHẬP — chạy hàm này trước, chưa check mã nào
// ============================================================
function otpTest() {
  const out = [];
  try { otpCookie_(); out.push('✓ Đã thấy OTP_COOKIE'); }
  catch (e) { Logger.log('✗ ' + e.message); return; }

  OTP_PAGES.forEach(p => {
    try {
      const r = otpFetch_(p);
      const code = r.getResponseCode();
      const loc = r.getAllHeaders()['Location'] || r.getAllHeaders()['location'] || '';
      const html = (code >= 200 && code < 300) ? r.getContentText() : '';
      const coLogin = /account\/login/i.test(loc) || /account\/login/i.test(html);
      const coO = /id=["']CodeBill["']/i.test(html);
      out.push(p + ' → ' + code +
        (loc ? ' chuyển tới ' + loc : '') +
        (coLogin ? '  ✗ BỊ ĐÁ VỀ TRANG LOGIN' : '') +
        (coO ? '  ✓ CÓ Ô NHẬP MÃ' : (html ? '  (không thấy ô nhập mã)' : '')));
    } catch (e) { out.push(p + ' → lỗi: ' + e.message); }
  });

  out.push('');
  out.push('Có dòng "CÓ Ô NHẬP MÃ" = cookie dùng được từ máy chủ Google → đi tiếp được.');
  out.push('Toàn "BỊ ĐÁ VỀ TRANG LOGIN" = otpsms chặn theo IP/trình duyệt → dừng, quay về phương án A.');
  Logger.log(out.join('\n'));
}

// ============================================================
// 2) THỬ CHECK THẬT 1–2 MÃ — chỉ chạy khi hàm trên đã xanh
//    Sửa MA_THU bên dưới thành mã thật rồi chạy.
// ============================================================
const MA_THU = ['PB11070055929'];

function otpCheckTest() {
  // tìm trang có ô nhập mã
  let page = null, html = '';
  for (const p of OTP_PAGES) {
    const r = otpFetch_(p);
    if (r.getResponseCode() === 200) {
      const h = r.getContentText();
      if (/id=["']CodeBill["']/i.test(h)) { page = p; html = h; break; }
    }
  }
  if (!page) { Logger.log('Không tìm thấy trang có ô nhập mã — chạy otpTest() trước.'); return; }

  // Đích POST là `action` của chính form chứa ô nhập mã, không phải trang
  // đang mở — /electric/index là trang, /electric/CheckBill mới là nơi nhận.
  const iCode = html.search(/id=["']CodeBill["']/i);
  const before = html.slice(0, iCode);
  const iForm = before.toLowerCase().lastIndexOf('<form');
  const formTag = iForm >= 0 ? html.slice(iForm, html.indexOf('>', iForm) + 1) : '';
  let act = (formTag.match(/action=["']([^"']*)["']/i) || [])[1] || '/electric/CheckBill';
  if (!act) act = '/electric/CheckBill';
  if (!/^\//.test(act)) act = '/' + act.replace(/^https?:\/\/[^/]+/i, '').replace(/^\/*/, '');

  // gom mọi input ẩn trong form (gồm cả mã chống giả mạo nếu có)
  const fd = {};
  const re = /<input[^>]*>/gi; let m;
  while ((m = re.exec(html))) {
    const tag = m[0];
    const n = (tag.match(/name=["']([^"']+)["']/i) || [])[1];
    const v = (tag.match(/value=["']([^"']*)["']/i) || [])[1];
    const t = (tag.match(/type=["']([^"']+)["']/i) || [])[1] || 'text';
    if (n && t.toLowerCase() === 'hidden') fd[n] = v || '';
  }
  // server: lấy lựa chọn đầu tiên
  const sel = html.match(/<select[^>]*name=["']([^"']+)["'][\s\S]*?<\/select>/i);
  if (sel) {
    const first = sel[0].match(/<option[^>]*value=["']([^"']*)["']/i);
    if (first) fd[sel[1]] = first[1];
  }
  fd['CodeBill'] = MA_THU.join('\n');

  // POST rồi đi theo chuyển hướng — kết quả nằm ở trang được chuyển tới,
  // không nằm trong phản hồi 302. (core.js dùng fetch mặc định nên tự đi theo.)
  let r = otpFetch_(act, fd);
  let code = r.getResponseCode();
  let loc = r.getAllHeaders()['Location'] || r.getAllHeaders()['location'] || '';
  let msg = '';
  if (code >= 300 && code < 400 && loc) {
    const q = loc.indexOf('message=');
    if (q >= 0) { try { msg = decodeURIComponent(loc.slice(q + 8).split('&')[0].replace(/\+/g, ' ')); } catch (e) { msg = loc.slice(q + 8); } }
    const path = loc.replace(/^https?:\/\/[^/]+/i, '');
    r = otpFetch_(path);
    code = r.getResponseCode();
  }
  const body = (code >= 200 && code < 300) ? r.getContentText() : '';

  // bảng kết quả: mỗi dòng một mã, cột 5 = còn lại, cột 6 = trạng thái (như core.js)
  const rows = [];
  const trRe = /<tr[\s\S]*?<\/tr>/gi; let tr;
  while ((tr = trRe.exec(body))) {
    const cells = [];
    const tdRe = /<t[dh][^>]*>([\s\S]*?)<\/t[dh]>/gi; let td;
    while ((td = tdRe.exec(tr[0]))) cells.push(td[1].replace(/<[^>]*>/g, '').replace(/&nbsp;/g, ' ').trim());
    const ci = cells.findIndex(c => /^[A-Z]{2}\d{8,}$/.test(c));
    if (ci >= 0) rows.push({ ma: cells[ci], con: cells[4] != null ? cells[4] : '', tt: cells[5] != null ? cells[5] : cells[cells.length - 1] });
  }

  Logger.log([
    'trang form: ' + page + '   →   POST ' + act + ' → ' + code,
    'các trường gửi đi: ' + Object.keys(fd).join(', '),
    msg ? 'otpsms báo: ' + msg : '(không có thông điệp)',
    /account\/login/i.test(body) ? '✗ BỊ ĐÁ VỀ LOGIN' : '✓ không bị đá về login',
    'số mã đọc được từ bảng: ' + rows.length,
    rows.length ? JSON.stringify(rows.slice(0, 5)) : '(bảng trống)',
    '',
    rows.length ? '>>> CHẠY ĐƯỢC. Gọi thẳng otpsms từ máy chủ OK, bỏ được trạm. <<<'
                : '>>> POST ok nhưng chưa đọc được bảng — gửi log này cho Claude. <<<'
  ].join('\n'));
}

// ============================================================
// 3) CHẠY THẬT — check cước thẳng từ máy chủ, không cần trạm
// ============================================================

// Bật/tắt. Chưa đặt = tắt → agentCheck xếp hàng chờ trạm y như cũ.
function otpDirectOn_() { return P.getProperty('OTP_DIRECT') === '1' && !!P.getProperty('OTP_COOKIE'); }

// Mở trang có ô nhập mã, lấy sẵn: đích POST, các trường ẩn, danh sách server.
function otpForm_() {
  let page = null, html = '';
  for (const p of OTP_PAGES) {
    const r = otpFetch_(p);
    if (r.getResponseCode() === 200) {
      const h = r.getContentText();
      if (/id=["']CodeBill["']/i.test(h)) { page = p; html = h; break; }
    }
  }
  if (!page) throw new Error('otpsms: không mở được trang check (cookie hết hạn?)');

  const iCode = html.search(/id=["']CodeBill["']/i);
  const iForm = html.slice(0, iCode).toLowerCase().lastIndexOf('<form');
  const formTag = iForm >= 0 ? html.slice(iForm, html.indexOf('>', iForm) + 1) : '';
  let act = (formTag.match(/action=["']([^"']*)["']/i) || [])[1] || '/electric/CheckBill';
  if (!/^\//.test(act)) act = '/' + act.replace(/^https?:\/\/[^/]+/i, '').replace(/^\/*/, '');

  const fd = {};
  const re = /<input[^>]*>/gi; let m;
  while ((m = re.exec(html))) {
    const tag = m[0];
    const n = (tag.match(/name=["']([^"']+)["']/i) || [])[1];
    const v = (tag.match(/value=["']([^"']*)["']/i) || [])[1];
    const t = (tag.match(/type=["']([^"']+)["']/i) || [])[1] || 'text';
    if (n && t.toLowerCase() === 'hidden') fd[n] = v || '';
  }
  let selName = '', servers = [];
  const sel = html.match(/<select[^>]*name=["']([^"']+)["'][\s\S]*?<\/select>/i);
  if (sel) {
    selName = sel[1];
    const o = /<option[^>]*value=["']([^"']*)["'][^>]*>([\s\S]*?)<\/option>/gi; let x;
    while ((x = o.exec(sel[0]))) if (x[1] !== '') servers.push({ v: x[1], t: x[2].replace(/<[^>]*>/g, '').replace(/&nbsp;/g, ' ').trim() || x[1] });
  }
  // Nhớ lại để trang Chủ kho / đại lý đổ ô chọn mà không phải mở otpsms.
  try { P.setProperty('OTP_SV', JSON.stringify({ t: Date.now(), list: servers })); } catch (e) {}
  return { act: act, fd: fd, selName: selName, servers: servers };
}

// Danh sách server đã nhớ (không gọi mạng). force = mở otpsms lấy lại.
function otpServers(force) {
  if (!force) { try { const o = JSON.parse(P.getProperty('OTP_SV') || '{}'); if (o.list && o.list.length) return o.list; } catch (e) {} }
  return otpForm_().servers;
}
function otpSvList_() { try { const o = JSON.parse(P.getProperty('OTP_SV') || '{}'); return o.list || []; } catch (e) { return []; } }
function otpSvLabel_(v) { const o = otpSvList_().find(x => String(x.v) === String(v)); return o ? o.t : String(v == null ? '' : v); }
// Dòng hỏng: không đọc được cước, hoặc trạng thái báo lỗi (giống kind() trong core.js)
function otpBad_(x) { return x.rem == null || (/lỗi|không|sai|error|fail/i.test(x.st) && !/thành công/i.test(x.st)); }

// Gửi một đợt mã, trả về { rows: [{code, rem, st}], poor: hết số dư }
function otpPost_(f, batch, server) {
  const fd = Object.assign({}, f.fd);
  if (f.selName && server != null) fd[f.selName] = server;
  fd['CodeBill'] = batch.join('\n');

  let r = otpFetch_(f.act, fd), code = r.getResponseCode();
  const loc = r.getAllHeaders()['Location'] || r.getAllHeaders()['location'] || '';
  if (code >= 300 && code < 400 && loc) {
    r = otpFetch_(loc.replace(/^https?:\/\/[^/]+/i, ''));
    code = r.getResponseCode();
  }
  const body = (code >= 200 && code < 300) ? r.getContentText() : '';
  if (/account\/login/i.test(body)) throw new Error('otpsms: phiên hết hạn, cần dán lại OTP_COOKIE');

  const out = [];
  const trRe = /<tr[\s\S]*?<\/tr>/gi; let tr;
  while ((tr = trRe.exec(body))) {
    const cells = [];
    const tdRe = /<t[dh][^>]*>([\s\S]*?)<\/t[dh]>/gi; let td;
    while ((td = tdRe.exec(tr[0]))) cells.push(td[1].replace(/<[^>]*>/g, '').replace(/&nbsp;/g, ' ').trim());
    const ci = cells.findIndex(c => /^[A-Z]{2}\d{8,}$/.test(c));
    if (ci < 0 || batch.indexOf(cells[ci]) < 0) continue;
    const raw = cells[4] != null ? String(cells[4]).replace(/[^\d-]/g, '') : '';
    out.push({ code: cells[ci], rem: raw === '' ? null : +raw, st: cells[5] != null ? cells[5] : cells[cells.length - 1] });
  }
  const txt = body.replace(/<[^>]*>/g, ' ');
  // Luôn trả đủ một dòng cho mỗi mã (như core.js): đợt trả về rỗng phải đếm là
  // hỏng cả đợt, nếu không thì otpCheck_ tưởng xong và không đổi server.
  const rows = batch.map(k => out.find(x => x.code === k) || { code: k, rem: null, st: 'Không có kết quả' });
  return { rows: rows, poor: !out.length && /không đủ số dư|số dư không đủ|insufficient/i.test(txt) };
}

// Check cả danh sách. Chia đợt 23 mã như core.js.
// server: server muốn dùng ('' = để máy chủ tự chọn). Đợt nào hỏng gần hết thì
// thử server kế, server nào chạy được thì giữ luôn cho các đợt sau.
function otpCheck_(codes, server) {
  const f = otpForm_(), sv = f.servers.map(o => o.v);
  let cur = (server != null && server !== '' && sv.indexOf(String(server)) >= 0) ? String(server)
          : (sv.length ? sv[0] : null);
  const all = [];
  for (let i = 0; i < codes.length; i += 23) {
    const batch = codes.slice(i, i + 23);
    const tries = [cur].concat(sv.filter(v => v !== cur));
    let got = null;
    for (let k = 0; k < tries.length; k++) {
      const r = otpPost_(f, batch, tries[k]);
      if (r.poor) throw new Error('otpsms: số dư không đủ — nạp thêm rồi check lại');
      const bad = r.rows.filter(otpBad_).length;
      if (bad < batch.length || k === tries.length - 1) { got = r.rows; if (k > 0) cur = tries[k]; break; }
      Utilities.sleep(500);
    }
    batch.forEach(k => all.push((got || []).find(x => x.code === k) || { code: k, rem: null, st: 'Không có kết quả' }));
  }
  return all;
}

// ---------- Giữ phiên sống: chạy otpSetupKeepAlive() MỘT LẦN ----------
function otpKeepAlive() {
  try { const r = otpFetch_('/electric/index');
    const ok = r.getResponseCode() === 200 && /id=["']CodeBill["']/i.test(r.getContentText());
    P.setProperty('OTP_ALIVE', JSON.stringify({ t: Date.now(), ok: ok }));
  } catch (e) { P.setProperty('OTP_ALIVE', JSON.stringify({ t: Date.now(), ok: false, e: String(e).slice(0, 120) })); }
}
function otpSetupKeepAlive() {
  ScriptApp.getProjectTriggers().forEach(t => { if (t.getHandlerFunction() === 'otpKeepAlive') ScriptApp.deleteTrigger(t); });
  ScriptApp.newTrigger('otpKeepAlive').timeBased().everyMinutes(15).create();
  otpKeepAlive();
  Logger.log('Đã đặt ping giữ phiên 15 phút/lần.\n' + P.getProperty('OTP_ALIVE'));
}
// Đánh dấu phiên chết NGAY khi một lượt check vấp phải trang đăng nhập, không
// đợi tới nhịp ping 15 phút. Nhờ vậy đại lý và Chủ kho thấy cảnh báo tức thì.
function otpMarkDead_(msg) {
  try { P.setProperty('OTP_ALIVE', JSON.stringify({ t: Date.now(), ok: false, e: String(msg || '').slice(0, 120) })); } catch (e) {}
}
// Phiên đang sống hay chết, kèm lúc phát hiện. Dùng cho cảnh báo trên màn hình.
function otpState_() {
  if (typeof otpDirectOn_ !== 'function' || !otpDirectOn_()) return null;
  try { const o = JSON.parse(P.getProperty('OTP_ALIVE') || '{}'); return { ok: o.ok !== false, t: o.t || 0, e: o.e || '' }; }
  catch (e) { return null; }
}
// Xem phiên còn sống không
function otpAlive() { Logger.log(P.getProperty('OTP_ALIVE') || '(chưa ping lần nào)'); }
