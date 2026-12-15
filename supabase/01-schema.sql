-- ============================================================
-- Sổ Điện Sơn — schema Supabase (bước 1–3)
-- Dán toàn bộ file này vào SQL Editor của project rồi bấm Run.
-- Chạy lại nhiều lần được (dùng IF NOT EXISTS).
-- ============================================================

-- ---------- 1. Cấu hình chung (thay property `cfg` phần gốc) ----------
create table if not exists kho_config (
  id          int primary key default 1,
  sheet_link  text,                       -- link sổ tháng
  hold        int  not null default 60,    -- giờ giữ đơn chung (phút)
  open        bool not null default true,  -- mở/đóng kho
  updated_at  timestamptz not null default now(),
  constraint kho_config_one_row check (id = 1)
);
insert into kho_config (id) values (1) on conflict (id) do nothing;

-- ---------- 2. Đại lý (thay cfg.agents + property `own`) ----------
create table if not exists kho_agents (
  d           text primary key,            -- tên cột D trong sổ, vd 'DUCVENUS'
  name        text,                        -- tên hiển thị
  pin         text not null,
  td_pct      numeric,                     -- % Tín dụng
  vts_pct     numeric,                     -- % VTS
  from_amt    bigint,                      -- Đơn từ (trống = không chặn)
  to_amt      bigint,                      -- Đơn đến
  mix         bool not null default false, -- Lấy trộn
  sub         bool not null default false, -- Cho tạo CTV
  hold        int,                         -- Giữ (phút), trống = dùng giờ chung
  own_sheet   text,                        -- link kho riêng
  enabled     bool not null default true,  -- Bật
  updated_at  timestamptz not null default now()
);
create unique index if not exists kho_agents_pin on kho_agents (pin);

-- ---------- 3. CTV dưới đại lý (thay property `ctv`) ----------
create table if not exists kho_ctv (
  id          bigserial primary key,
  agent_d     text not null references kho_agents (d) on delete cascade,
  name        text not null,
  pin         text not null,
  td_pct      numeric,
  vts_pct     numeric,
  from_amt    bigint,
  to_amt      bigint,
  mix         bool not null default false,
  hold        int,                         -- Giữ (phút) của CTV
  max_hold    int,                         -- Giữ tối đa (số đơn)
  enabled     bool not null default true,
  updated_at  timestamptz not null default now(),
  unique (agent_d, name)
);
create unique index if not exists kho_ctv_pin on kho_ctv (pin);
create index if not exists kho_ctv_agent on kho_ctv (agent_d);

-- PIN không được trùng giữa đại lý và CTV
create or replace function kho_pin_unique() returns trigger language plpgsql as $$
begin
  if tg_table_name = 'kho_agents' then
    if exists (select 1 from kho_ctv where pin = new.pin) then
      raise exception 'PIN % đã có người dùng (CTV)', new.pin;
    end if;
  else
    if exists (select 1 from kho_agents where pin = new.pin) then
      raise exception 'PIN % đã có người dùng (đại lý)', new.pin;
    end if;
  end if;
  return new;
end $$;
drop trigger if exists kho_agents_pin_chk on kho_agents;
create trigger kho_agents_pin_chk before insert or update of pin on kho_agents
  for each row execute function kho_pin_unique();
drop trigger if exists kho_ctv_pin_chk on kho_ctv;
create trigger kho_ctv_pin_chk before insert or update of pin on kho_ctv
  for each row execute function kho_pin_unique();

-- ---------- 4. Đơn — bản sao làm việc của sổ tháng (bước 3) ----------
-- Cột map đúng sổ tháng: A lô · B mã · C tiền · D khách · E % thu · F % chi
--                        H nháp · I loại+% · J KD xong · K CTV
create table if not exists kho_orders (
  code        text primary key,            -- B
  lot         text,                        -- A
  amount      bigint,                      -- C
  customer_d  text,                        -- D
  pct_collect numeric,                     -- E
  pct_pay     numeric,                     -- F
  draft       text,                        -- H (nháp / KHOA)
  tag         text,                        -- I, vd 'TD 1,2%'
  kd_done     text,                        -- J, vd 'KD xong 14/12 09:30'
  ctv_name    text,                        -- K
  src         char(1) not null default 's',-- 's' kho anh · 'o' kho riêng
  holder_uid  text,                        -- ai đang giữ ('D' hoặc 'D>TÊN')
  hold_until  timestamptz,
  hold_min    int,                         -- `h` lưu trên từng đơn
  sheet_row   int,                         -- dòng trong sổ, để ghi ngược
  synced_at   timestamptz not null default now()
);
create index if not exists kho_orders_free   on kho_orders (amount) where customer_d is null and draft is null;
create index if not exists kho_orders_holder on kho_orders (holder_uid) where holder_uid is not null;
create index if not exists kho_orders_lot    on kho_orders (lot);

-- ---------- 5. % khách (thay đọc tab "Bang %") ----------
create table if not exists kho_rates (
  id          bigserial primary key,
  customer    text not null,               -- đã chuẩn hóa: HOA không dấu, liền
  at          timestamptz not null,        -- cùng `at` = 1 bộ mức
  from_amount bigint not null default 0,   -- cột E, 0 = mức gốc
  td_pct      numeric,
  vts_pct     numeric,
  unique (customer, at, from_amount)
);
create index if not exists kho_rates_cust on kho_rates (customer, at desc);

-- ---------- 6. % theo ngày lô (thay đọc tab "% theo ngay") ----------
create table if not exists kho_day_rates (
  customer    text not null,
  day         date not null,               -- ngày của tên lô
  spec        text not null,               -- chuỗi gốc '1,2; 400k 1,3; 700k 1,4/2'
  primary key (customer, day)
);

-- ---------- 7. Hàng đợi check cước (thay property `chk`) ----------
create table if not exists kho_check_queue (
  id            bigserial primary key,
  requester_uid text not null,             -- 'D' hoặc 'D>TÊN'
  agent_d       text,
  codes         jsonb not null,            -- ["PB1107...", ...] tối đa 60
  status        text not null default 'cho', -- cho · dang_chay · xong · loi
  result        jsonb,                     -- [[mã, còn, trạng thái], ...]
  station       text,                      -- 'anh' | 'rieng' — ai nhận
  note          text,
  created_at    timestamptz not null default now(),
  picked_at     timestamptz,
  done_at       timestamptz
);
create index if not exists kho_check_cho on kho_check_queue (created_at) where status = 'cho';
create unique index if not exists kho_check_mot_yeu_cau
  on kho_check_queue (requester_uid) where status in ('cho', 'dang_chay');

-- ---------- 8. Trạm đang mở (thay property `sa`) ----------
create table if not exists kho_stations (
  uid         text primary key,            -- 'D' hoặc 'D>TÊN', 'anh' = trạm anh Sơn
  kind        text not null,               -- 'anh' | 'rieng'
  last_seen   timestamptz not null default now()
);

-- ---------- 9. Chỗ chứa tạm các property còn lại ----------
create table if not exists kho_kv (
  k           text primary key,
  v           jsonb,
  updated_at  timestamptz not null default now()
);

-- ============================================================
-- Phân quyền: bật RLS, CHƯA mở policy nào.
-- => chỉ secret key (sb_secret_) đọc/ghi được. Publishable key
--    không thấy gì cả. Đúng cho bước 1–3, vì lúc này chỉ
--    Apps Script (máy chủ) gọi vào.
--    Bước 4 mới thêm policy cho đại lý/CTV.
-- ============================================================
alter table kho_config      enable row level security;
alter table kho_agents      enable row level security;
alter table kho_ctv         enable row level security;
alter table kho_orders      enable row level security;
alter table kho_rates       enable row level security;
alter table kho_day_rates   enable row level security;
alter table kho_check_queue enable row level security;
alter table kho_stations    enable row level security;
alter table kho_kv          enable row level security;

-- Realtime cho hàng đợi check (bước 2)
alter publication supabase_realtime add table kho_check_queue;
