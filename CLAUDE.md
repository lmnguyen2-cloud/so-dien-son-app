# Sổ Điện Sơn

App phục vụ việc kinh doanh bán lại hóa đơn tiền điện của anh Sơn. Luôn trả lời bằng **tiếng Việt**.

## Cấu trúc
- `web/so-dien-son.html` — **nguồn chính** của app (một file HTML/JS). Chạy được 3 nơi: bản web (artifact Claude), file mở trên máy, và bên trong APK (WebView, có `window.Native`).
  Tab chính: Nhận lô · Bank khách · Đại lý · Lọc đơn · Công nợ; nút "Khác" mở Check cước · Tra mã · Cài đặt.
  Lệnh sổ tháng qua `api({action})` (Google Sheets API khi đăng nhập Google, hoặc cầu nối Apps Script): ping, check, stock, assign, insert, byname, lots, lot, settle, ledger, ledgerAdd, draft, drafts, undraft, rates, ratesSet, push (sheet đại lý con).
  Nháp: cột H sổ tháng `HT 27/11 12:10` (tên + giờ gửi), tô vàng A–D. Lọc đơn: Kiểm tra cước (bỏ 0đ, tự lọc bù ≤3 lượt) → Gửi khách & ghi nháp. Kho (Lọc đơn, Kho đơn) bỏ dòng có H. Bank khách: Lấy đơn nháp → Check cước → mã còn cước "Trả về kho" (xóa H), mã 0đ "Gửi bank & chốt" (ghi D/E/G, xanh, xóa H). Nháp quá 3 giờ chỉ nhắc trên app, không tự trả.
  % khách: tab "% khách" trong app, lưu lịch sử vào tab "Bang %" của sổ tháng (Thời gian · Khách · Tín dụng % · VTS %; dòng mới nhất = % hiện tại). Lúc giao đơn (Lọc đơn ghi nháp/ghi tên, Kho đơn đại lý lấy) chọn loại TD/VTS/Chưa rõ và chốt % vào **cột I** (`TD 1,5%`). Bank khách lấy % từng mã theo cột I; trả về kho thì xóa cả H và I.
  Công nợ lưu ở tab "Cong no" của sổ tháng (Ngày · Khách · Loại · Số tiền · Ghi chú; dương = còn phải chuyển khách).
- `web/core.js` — `SDSCore`: check cước trên trang otpsms (đợt 23 mã, chọn server, tự đổi server khi lỗi). Chạy **trong trang otpsms** (inject).
- `web/tram.js` — khung "Trạm check" (bookmarklet / nút Mở Trạm trong APK): check, tải Excel, ghi sổ, copy tin đại lý (STT · mã · tiền).
- `web/build.sh` — dựng `tram.min.js`, nhúng bookmarklet + mã cầu nối vào HTML, xuất `app/src/main/assets/{index.html,tram.js,core.js}`.
- `app/` — vỏ Android (Java, WebView). `MainActivity.java`: 2 WebView (Sổ + otpsms), cầu `Native` (copy, saveFile, shareZalo, shareFile, check, askServers, googleAuth/googleAuthChoose/googleLogout, http).
  Ký bằng `app/sds.keystore` (pass `sodienson`) — **không đổi khóa**, nếu đổi thì anh phải gỡ app mới cài được.
- `.github/workflows/build.yml` — push lên `main` là GitHub dựng APK debug và tạo Release `build-N` (file `SoDienSon.apk`). Tăng `versionCode/versionName` trong `app/build.gradle` mỗi bản.
- `apps-script/cau-noi-so-thang.gs` — cầu nối Apps Script (dự phòng cho bản web): ping/check/insert/stock/assign theo link sheet gửi lên.
- Sheet "Điện SON" (1EfdCK9PFXIjjdNJ2MXJL5Da1hyrorrjlLpqnDAUlc4g, tab data): link tự lấy đơn anh giao khách lẻ — A mã · B tiền · C % (cột "VTS") · D Tên Zalo · E Lock time · F check cước; dòng tên lô xen giữa.
- `kho-don/` — trang "Kho đơn" cho đại lý tự lấy đơn bằng PIN (Apps Script web app: `Code.gs` + `Index.html`).
  Đã triển khai 27/11 ở dự án Apps Script "Kho đơn Điện Sơn" (tài khoản lm.nguyen2@gmail.com; sổ T11 của taso.kem99 đang mở quyền sửa theo link): https://script.google.com/macros/s/AKfycbx493omj2WjKgbBqoDZY9snFKDjuiZB2epM4It4zZuHrSVbjWafgc2DSWj3tIa--GVS/exec — mã quản lý chỉ anh giữ, không ghi vào kho mã. Test: `node kho-don/test.js`, `node kho-don/test-ui.js`.
- `thu-dien/` — **Thu Điện**: đại lý đi thu tiền điện tại nhà. `Code.gs` (máy chủ Apps Script, GET `?q={json}`: login/done/undo/setName + adminInfo/agentsSet/push bằng mã quản lý), `app.html` (giao diện app đại lý, build.sh chép sang `thu/src/main/assets/index.html`), `mock.js`/`test.js`/`test-ui.js`.
  Máy chủ: dự án Apps Script "Thu Điện" (lm.nguyen2) — https://script.google.com/macros/s/AKfycbwmVB19VQ-KjOhs6zPpJwJmUi9mvgMSjIiHOn-s1nIKJqsRnOYdWQAYn_8Z6W8FsXe6gA/exec ; sheet "Thu tại nhà" 1FFIvC3JYwNxe1cVTCrgvQR4A5KVc3SQVHC-rqSKo8c8 (tab "Dai ly": Tên·Nguồn·SĐT·PIN·Bật; mỗi đại lý 1 tab tên = Nguồn: Kỳ·Mã KH·Tên KH·Số tiền·Trạng thái·Giờ thu·Ghi chú·Địa chỉ·Tọa độ nhà·Hẹn·Nơi thu; tab "Vi tri": đường đi người thu). API thêm: setLoc, setAppt, track, report, adminTrack. Tên/địa chỉ/tọa độ mang sang kỳ sau theo mã. Đối chiếu sổ tổng (`setSo`/`syncSo`, tự chạy ≤5 phút/lần khi login/adminInfo): mã ở sổ tổng có D + E (đã tính %) → Số tiền 0, Trạng thái "Đã TT (sổ)", app đại lý ẩn.
  Tuyến đi thu: tab "Tuyen" (Nguồn·Tuyến·Thứ tự·Mã KH·Tên KH·Địa chỉ), anh tự xếp; `setRoutes` (mã quản lý, theo từng nguồn, thay toàn bộ; `append` cho các đợt 150 dòng), `absent` (+1 cột "Vắng"). Sổ › Thu tại nhà › "Tuyến đi thu" nạp file Excel. App đại lý chế độ "Đi tuyến": chọn tuyến → từng nhà theo thứ tự; Đã thu → nhà kế; Vắng nhà → dời cuối tuyến (vòng 2); Hẹn lần sau → đặt nhắc, bỏ qua tới giờ hẹn. Đại lý không tự đổi thứ tự. Bấm In biên nhận mà nhà chưa có tọa độ → tự lấy vị trí (sai số ≤40 m) lưu `setLoc`. Đang đi tuyến, app định vị mỗi 25 giây (khi màn hình mở); nhà chưa thu có tọa độ trong ~40–80 m → hiện "📍 Gần anh … · Thu nhà này" (cả nhà tuyến khác), bấm là nhảy tới nhà đó, thu xong quay về thứ tự tuyến.
  ViettelPay Pro (`com.bplus.bankplusbccs`, không có API/deep link công khai): nút "💳 Chép mã & mở ViettelPay Pro" ở thẻ nhà Đi tuyến và chi tiết mã (`Native.copy` + `Native.openApp`, manifest `<queries>`); quay lại app hỏi "Đã trả — báo đã thu" / "Chưa". **Không** tự bấm/tự động hóa trong ViettelPay Pro. Nút 💳 có cả ở mã đã thu (chi tiết + từng dòng Báo cáo); "Đã trả" gọi `vtp` (cột 14 "Trả VTP" = giờ trả; chưa thu thì tính luôn đã thu). Đi tuyến có nút "⇅ Đi ngược" (đổi đầu đuôi, lưu trên máy đại lý, không đổi thứ tự sổ).
  "🚫 Không thu" (chi tiết mã + thẻ nhà Đi tuyến, chọn lý do): `skip` → Trạng thái "Không thu", Ghi chú = lý do; app bỏ khỏi Chưa thu/Đi tuyến/nhà gần, lọc riêng "Không thu"; `undo` để thu lại.
  Tab cước đại lý có thêm cột O "Tuyến" · P "Thứ tự" (chép từ tab Tuyen bằng `mirror_`, tự chạy khi push/setRoutes; `mirrorRoutes` chạy cho mọi nguồn).
  Danh sách tuyến cố định hàng tháng, chỉ cước thay đổi. TRI đã nạp đủ sổ 2.147 nhà / 22 tuyến (06/12).
  Nguồn **cố định** (property `fixed`, hiện có TRI): `fixLayout` sắp lại tab đại lý = toàn bộ tuyến theo thứ tự (bỏ dữ liệu cũ, giữ tên/địa chỉ/tọa độ), cước anh tự điền cột D; app ẩn nhà chưa có cước; `push` cập nhật tại chỗ theo mã; `newKy` (Sổ › Thu tại nhà › "🔁 Sang kỳ mới") đổi kỳ, xóa cước + trạng thái.
  Gửi lô cho anh: Báo cáo (app đại lý) › "📤 Gửi anh Sơn" gửi các mã đã thu đang lọc, chưa gửi → `send` (cột 13 "Gửi sổ" = lô + giờ; mã đã gửi không hủy "đã thu" được) → tab "Lo gui" (Thời gian·Nguồn·Lô·Mã KH·Số tiền·Đại lý·Anh nhận), lô tên `NGUỒN d.m.yy` (vd `HUNG 4.12.26`). Sổ › Nhận lô › "📥 Lô đại lý gửi" (`inbox`/`inboxAck`): Nạp vào Nhận lô (đại lý + ngày + mã, tiền theo đại lý thu coi như đã check) → Ghi vào sổ tháng (bậc F tự theo đại lý/ngày) tự đánh dấu đã nhận; Gửi sheet đại lý con như lô thường.
  Biên nhận: "BIÊN NHẬN THU HỘ TIỀN ĐIỆN", cuối ghi người thu + SĐT và "Phiếu thu hộ, không thay hóa đơn của điện lực" — **không** làm giống hóa đơn EVN.
- `thu/` — vỏ Android app Thu Điện (`vn.sodienson.thu`, cùng keystore): WebView + `Native.http/printers/print` (Bluetooth SPP, ESC/POS raster 384 điểm = giấy 58mm). 1.1: `TrackService` (dịch vụ chạy trước, vị trí 2 phút/30 m, gửi 5 phút/lần, chỉ chạy khi đại lý bấm "Bắt đầu ca" và có thông báo cố định), `AlarmReceiver` (nhắc hẹn, đặt lại sau khởi động máy), `Native.locate/trackStart/trackStop/trackInfo/schedule/unschedule/open`. Workflow build ra `ThuDien.apk` cùng release.
- Sổ Điện Sơn › Khác › "Thu tại nhà": lấy mã sổ tháng theo nguồn (cột A), check cước, `push` mã còn tiền về tab đại lý đó cho kỳ mới.
- `web/tests/` — test Playwright (t11: Thu tại nhà)  (t8: bank/đại lý/công nợ/xong lô với Sheets giả; t10: nháp cột H) với `window.Native` giả lập (t4 Nhận lô/Lọc, t5 Sheets API giả, t6 sheet đại lý con, t3 Trạm). Cần file CSV sổ tháng: `T11_CSV=... node web/tests/t4.js`.

## Quy tắc nghiệp vụ (đừng đổi khi chưa hỏi anh)
- Sổ tháng (Google Sheet "Hoa Don T11.2026", tab đầu): A lô (`HUY 20.11.26`) · B mã · C tiền · D khách làm (HOA, không dấu, liền) · E % thu · F % chi · G `=C*(E-F)` · H nháp · I loại + % chốt lúc giao.
- % khách do anh tự đặt, khác nhau theo khách, theo ngày, theo loại (Tín dụng / VTS); tính theo % đang đặt lúc anh báo khách (lúc giao đơn).
- Dòng tổng cuối: `=SUM(C1:Cn)`, `=SUM(G1:Gn)`. Ghi lô mới: chèn trước dòng tổng, xếp tiền tăng dần.
- Cột F theo bậc: Bậc 3 <400k 0,5% · 400k–<1tr 0,6% · ≥1tr 1%. Bậc 2 <400k 0,5% · ≥400k 0,6%. HUY luôn bậc 3; HUNG, TUNG bậc 2; KHA/SANG/THUAN/TRI/NAM bậc 3 ngày 1–4, bậc 2 từ ngày 5.
- Đầu mã: PB1107 + 7 số (đại lý thường), PB2005 + 7 số (HUY). Đại lý hay gửi 5 số cuối.
- Tin bank khách: `N đơn (x%)` / dòng trống / tổng (dấu chấm) / phí (2 số lẻ, dấu phẩy) / còn (làm tròn). Nhiều mức % thì liệt kê từng mã `MÃ tiền (x,x%)`. Có ứng/trừ thì thêm `Đã ứng:` / `Trừ lại:` / `Còn chuyển:`.
- Tin thanh toán đại lý: `THANH TOÁN X (n đơn)`, từng mã kèm %, dòng tổng theo bậc, rồi tổng/phí/còn.
- Sheet đại lý con "ĐIỆN A SƠN VTS": dán đơn còn cước **từ 400k**, 1 dòng tên lô (Georgia 36 đậm đỏ nền vàng) rồi Mã·Tiền, cách lô trước 1 dòng trống.
- Lọc đơn & sheet đại lý con (VTS, tab "Lay Don o day": A mã · B tiền · C check cước · D tên): mã đã có tên người khác ở D hoặc check = 0 thì Lọc bỏ qua; mã còn trên VTS mà anh giao khách (Gửi khách & ghi nháp) → tô cam A–D + D = "A SON". Trả về kho → xóa màu + tên trên VTS; mã hết cước (đã chốt) giữ cam + tên (anh duyệt 02/12).
- Khách đóng thiếu 1 mã (check còn lại < số tiền): tính bank phần đã đóng; khi chốt, dòng sổ C = phần đã đóng, chèn dòng ngay dưới cùng lô/mã với phần còn lại (về kho); trên VTS xóa màu + tên, SỐTIỀN = phần còn lại.
- Đơn giao Phúc không ghi tên lên cột D sổ tháng cho tới khi Phúc báo xong; nhưng **được ghi nháp cột H** (`PHUC dd/mm HH:MM`) như khách khác (anh duyệt 27/11).
- **Không bao giờ** tự nhập mật khẩu / đăng nhập otpsms hay Google thay anh.

## Đăng nhập Google trong APK
Dự án Google Cloud của anh, client Android: gói `vn.sodienson`, SHA-1 `A7:6C:DE:2D:34:1E:0E:C4:F3:5F:1B:C8:88:56:6D:D1:3D:D4:DA:34`. App đang ở chế độ thử nghiệm — tài khoản phải nằm trong "Người dùng thử".
