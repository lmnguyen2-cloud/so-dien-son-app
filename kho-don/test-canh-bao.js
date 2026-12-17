// Phiên otpsms chết thì đại lý phải thấy lời báo rõ ràng, không được ngồi nhìn
// "đang chờ trạm" trong khi chẳng còn trạm nào chạy.
const fs = require('fs'), path = require('path');
const env = require('./mock')();
const keys = Object.keys(env).filter(k => !['rows', 'props', 'dem'].includes(k));
const src = fs.readFileSync(path.join(__dirname, 'Code.gs'), 'utf8')
          + '\n' + fs.readFileSync(path.join(__dirname, 'otp.gs'), 'utf8');
const S = new Function(...keys, src + ';return {adminSave,adminInfo,agentInfo,otpState_,otpMarkDead_,chk_,saveChk_,P};')(...keys.map(k => env[k]));

const KEY = 'doi-ma-quan-ly';
S.adminSave(KEY, { sheet: 'https://docs.google.com/spreadsheets/d/1fvuQYbjy_IAXPupJg8Ss6RTfRZZbIgGQY8js3q4kEJI/edit', hold: 60, open: true,
  agents: [{ name: 'Phúc', d: 'phuc', pin: '1234', rate: '2' }] });

let loi = 0;
const ok = (dk, ten) => { console.log((dk ? '  OK   ' : '  LỖI  ') + ten); if (!dk) loi++; };

// 1) Chưa bật gọi thẳng thì không cảnh báo gì (đừng dọa người ta vô cớ)
ok(S.otpState_() === null, 'chưa bật OTP_DIRECT thì không có trạng thái phiên');
ok(S.agentInfo('1234').chk.dead === false, 'đại lý không thấy cảnh báo khi chưa bật gọi thẳng');

// 2) Bật gọi thẳng, phiên đang sống
env.props['OTP_DIRECT'] = '1';
env.props['OTP_COOKIE'] = 'ck=1';
env.props['OTP_ALIVE'] = JSON.stringify({ t: Date.now(), ok: true });
ok(S.otpState_().ok === true, 'phiên sống thì báo sống');
ok(S.agentInfo('1234').chk.dead === false, 'phiên sống thì đại lý không thấy cảnh báo');
ok(S.adminInfo(KEY).otp.ok === true, 'Chủ kho thấy đèn xanh');

// 3) Phiên chết
S.otpMarkDead_('otpsms: phiên hết hạn, cần dán lại OTP_COOKIE');
const st = S.otpState_();
ok(st.ok === false, 'đánh dấu chết thì báo chết');
ok(/phiên hết hạn/.test(st.e), 'giữ lại lý do để Chủ kho đọc');
ok(st.t > 0, 'ghi lại lúc phát hiện');
ok(S.agentInfo('1234').chk.dead === true, 'đại lý thấy cảnh báo ngay, không treo vô tận');
const ad = S.adminInfo(KEY);
ok(ad.otp.ok === false && /phiên hết hạn/.test(ad.otp.e), 'Chủ kho thấy đèn đỏ kèm lý do');

// 4) Dán cookie mới xong, ping lại thành công thì cảnh báo tắt
env.props['OTP_ALIVE'] = JSON.stringify({ t: Date.now(), ok: true });
ok(S.agentInfo('1234').chk.dead === false, 'phiên sống lại thì cảnh báo tự tắt');

// 5) Lỗi của một lượt check riêng lẻ cũng phải tới được tay đại lý
const c = S.chk_();
c.q.push({ id: 'x1', a: 'PHUC', codes: ['PB11070010001'], t: Date.now(), st: 'wait', err: 'otpsms: số dư không đủ' });
S.saveChk_(c);
const v = S.agentInfo('1234');
ok(/số dư không đủ/.test(v.chk.err), 'đại lý đọc được lý do lượt check hỏng');
ok(v.chk.pend === true, 'vẫn báo là đang chờ');

console.log(loi ? '\nCANH BAO FAIL (' + loi + ' lỗi)' : '\nCANH BAO OK');
process.exit(loi ? 1 : 0);
