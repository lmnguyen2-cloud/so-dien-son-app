// Test check cước gọi thẳng otpsms: chọn server, đổi server khi hỏng, hết số dư.
const fs = require('fs');
const FORM = '<form action="/electric/CheckBill" method="post">' +
  '<input type="hidden" name="__RequestVerificationToken" value="tok1">' +
  '<input type="hidden" name="userId" value="u9">' +
  '<textarea id="CodeBill" name="CodeBill"></textarea>' +
  '<select name="Server"><option value="">-- chọn --</option><option value="1">Viettel A</option>' +
  '<option value="2">Viettel B</option><option value="3">Server dự phòng</option></select></form>';
const row = (c, rem, st) => `<tr><td>1</td><td>Ng A</td><td>${c}</td><td>x</td><td>${rem}</td><td>${st}</td></tr>`;

function chay(kichBan) {
  const props = { OTP_COOKIE: 'ck=1', OTP_DIRECT: '1' };
  const log = [];
  const ctx = {
    P: { getProperty: k => props[k] || null, setProperty: (k, v) => { props[k] = v; } },
    Utilities: { sleep() {} },
    UrlFetchApp: {
      fetch(url, o) {
        const path = url.replace(/^https?:\/\/[^/]+/, '');
        if (!o || !o.payload) return { getResponseCode: () => /CheckBill/.test(path) ? 302 : 200, getContentText: () => FORM, getAllHeaders: () => ({}) };
        const sv = o.payload.Server, codes = String(o.payload.CodeBill).split('\n');
        log.push({ sv, n: codes.length });
        const body = kichBan(sv, codes, log.length);
        return { getResponseCode: () => 200, getContentText: () => body, getAllHeaders: () => ({}) };
      }
    },
    console
  };
  const vm = require('vm'); vm.createContext(ctx);
  vm.runInContext(fs.readFileSync(__dirname + '/otp.gs', 'utf8'), ctx);
  return { ctx, props, log };
}

let loi = 0;
const ok = (dk, ten) => { console.log((dk ? '  OK   ' : '  LỖI  ') + ten); if (!dk) loi++; };

// 1) Danh sách server đọc được cả nhãn, và nhớ vào thuộc tính
{
  const { ctx, props } = chay(() => '<table></table>');
  const sv = ctx.otpServers(true);
  ok(sv.length === 3 && sv[0].v === '1' && sv[0].t === 'Viettel A' && sv[2].t === 'Server dự phòng', 'đọc 3 server kèm nhãn');
  ok(JSON.parse(props.OTP_SV).list.length === 3, 'nhớ danh sách server vào OTP_SV');
  ok(ctx.otpSvLabel_('2') === 'Viettel B', 'tra nhãn theo giá trị');
}

// 2) Dùng đúng server được chọn
{
  const { ctx, log } = chay((sv, c) => '<table>' + c.map(k => row(k, '55.000', 'Chưa thanh toán')).join('') + '</table>');
  const r = ctx.otpCheck_(['PB11070000001', 'PB11070000002'], '3');
  ok(log.length === 1 && log[0].sv === '3', 'gửi đúng server đã chọn (3)');
  ok(r.length === 2 && r[0].rem === 55000 && r[0].st === 'Chưa thanh toán', 'đọc đúng cước');
}

// 3) Server chọn sai/trống → dùng server đầu
{
  const { ctx, log } = chay((sv, c) => '<table>' + c.map(k => row(k, '0', 'Thành công')).join('') + '</table>');
  ctx.otpCheck_(['PB11070000001'], '');
  ok(log[0].sv === '1', 'để trống thì dùng server đầu');
}

// 4) Server chọn hỏng cả đợt → đổi sang server kế, và GIỮ server đó cho đợt sau
{
  const { ctx, log } = chay((sv, c) => sv === '1'
    ? '<table>' + c.map(k => row(k, '', 'Lỗi hệ thống')).join('') + '</table>'
    : '<table>' + c.map(k => row(k, '12.000', 'Chưa thanh toán')).join('') + '</table>');
  const codes = Array.from({ length: 30 }, (_, i) => 'PB1107000' + String(i).padStart(4, '0'));
  const r = ctx.otpCheck_(codes, '1');
  ok(log.length === 3, 'đợt 1 thử 2 server, đợt 2 chỉ 1 lần (tổng 3)');
  ok(log[0].sv === '1' && log[1].sv === '2' && log[2].sv === '2', 'đổi sang server 2 rồi giữ luôn');
  ok(r.length === 30 && r.every(x => x.rem === 12000), 'đủ 30 mã, đều có cước');
  ok(log[0].n === 23 && log[2].n === 7, 'chia đợt 23 mã');
}

// 5) Hỏng một phần thì KHÔNG đổi server (giống core.js: bad < cả đợt)
{
  const { ctx, log } = chay((sv, c) => '<table>' + c.map((k, i) => row(k, i ? '9.000' : '', i ? 'Chưa thanh toán' : 'Lỗi')).join('') + '</table>');
  ctx.otpCheck_(['PB11070000001', 'PB11070000002'], '1');
  ok(log.length === 1 && log[0].sv === '1', 'hỏng 1 trong 2 mã thì giữ nguyên server');
}

// 6) Mọi server đều hỏng → vẫn trả đủ mã, đánh dấu lỗi
{
  const { ctx, log } = chay(() => '<table></table>');
  const r = ctx.otpCheck_(['PB11070000001'], '1');
  ok(log.length === 3, 'thử hết 3 server');
  ok(r.length === 1 && r[0].rem === null && /Không có kết quả/.test(r[0].st), 'trả mã kèm "Không có kết quả"');
}

// 7) Hết số dư → báo lỗi rõ, không âm thầm trả 0
{
  const { ctx } = chay(() => '<div>Số dư không đủ để thực hiện</div>');
  let e = ''; try { ctx.otpCheck_(['PB11070000001'], '1'); } catch (x) { e = x.message; }
  ok(/số dư không đủ/i.test(e), 'báo "số dư không đủ"');
}

// 8) Phiên hết hạn → báo dán lại cookie
{
  const { ctx } = chay(() => '<html>chuyển tới /Account/Login</html>');
  let e = ''; try { ctx.otpCheck_(['PB11070000001'], '1'); } catch (x) { e = x.message; }
  ok(/OTP_COOKIE/.test(e), 'báo phiên hết hạn, cần dán lại cookie');
}

console.log(loi ? '\nOTP FAIL (' + loi + ' lỗi)' : '\nOTP OK');
process.exit(loi ? 1 : 0);
