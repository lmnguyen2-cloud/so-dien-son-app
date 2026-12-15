-- ============================================================
-- Chuông báo Realtime cho trạm check (bước 2)
--
-- Ý tưởng: Supabase KHÔNG giữ hàng đợi. Nó chỉ giữ một dòng
-- "có việc rồi" không chứa mã hóa đơn, không chứa tên ai.
-- Trạm nghe chuông → gọi đúng chkPull / agentStationPull của
-- Apps Script như hiện nay để nhận việc. Toàn bộ luật giành
-- việc (khóa, 90 giây, 5 phút) giữ nguyên, không đụng tới.
--
-- Nhờ vậy trạm bỏ được kiểu hỏi 8–15 giây/lần.
-- ============================================================

create table if not exists kho_bell (
  id          bigserial primary key,
  token       text not null,               -- mã trạm, không đoán ngược ra được là ai
  kind        text not null default 'check',
  created_at  timestamptz not null default now()
);
create index if not exists kho_bell_token on kho_bell (token, id desc);

alter table kho_bell enable row level security;

-- Trạm dùng publishable key nên cần quyền đọc để nhận realtime.
-- Dòng chuông chỉ có token + giờ, không có mã đơn, không có tên,
-- nên cho đọc hết cũng không lộ gì.
drop policy if exists kho_bell_doc on kho_bell;
create policy kho_bell_doc on kho_bell for select to anon, authenticated using (true);

-- Ghi chuông chỉ qua secret key (Apps Script) — không có policy insert
-- nghĩa là publishable key không ghi được.

alter publication supabase_realtime add table kho_bell;
