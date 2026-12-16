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
