-- ============================================================
-- Sửa 2 bảng cho khớp đúng tên trường trong kho-don/Code.gs
-- (đọc từ cfg.agents[] và property `ctv`)
-- Chưa có dữ liệu nên xóa tạo lại cho gọn.
-- Dán vào SQL Editor rồi Run.
-- ============================================================

drop table if exists kho_ctv    cascade;
drop table if exists kho_agents cascade;

-- ---------- Đại lý: cfg.agents[] ----------
-- Trong Code.gs: { d, name, pin, on, rate, limit, min, max, mix, sub, hold }
-- `on`, `limit`, `min`, `max` là từ khóa SQL nên đổi tên, map lại trong supa.gs.
create table kho_agents (
  d           text primary key,            -- d        (tên cột D trong sổ)
  name        text,                        -- name
  pin         text not null,
  enabled     bool not null default true,  -- on
  rate        numeric,                     -- rate
  max_hold    int,                         -- limit    (giữ tối đa, số đơn)
  amt_min     bigint,                      -- min      (Đơn từ)
  amt_max     bigint,                      -- max      (Đơn đến)
  mix         bool not null default false, -- mix      (Lấy trộn)
  sub         bool not null default false, -- sub      (Cho tạo CTV)
  hold_min    int,                         -- hold     (Giữ, phút)
  own_sheet   text,                        -- property `own`[d]
  updated_at  timestamptz not null default now()
);
create unique index kho_agents_pin on kho_agents (pin);

-- ---------- CTV: property `ctv` = { D_ĐẠI_LÝ: [...] } ----------
-- Trong Code.gs: { name, k, pin, td, vts, min, max, mix, limit, hold, on }
-- CTV CÓ td/vts riêng (đại lý thì không — % đại lý lấy từ tab "Bang %").
create table kho_ctv (
  id          bigserial primary key,
  agent_d     text not null references kho_agents (d) on delete cascade,
  name        text not null,               -- name
  k           text not null,               -- k (tên đã chuẩn hóa, dùng cho uid 'D>K')
  pin         text not null,
  td          numeric,                     -- td
  vts         numeric,                     -- vts
  amt_min     bigint,                      -- min
  amt_max     bigint,                      -- max
  mix         bool not null default false, -- mix
  max_hold    int,                         -- limit
  hold_min    int,                         -- hold
  enabled     bool not null default true,  -- on
  updated_at  timestamptz not null default now(),
  unique (agent_d, k)
);
create unique index kho_ctv_pin on kho_ctv (pin);
create index kho_ctv_agent on kho_ctv (agent_d);

-- PIN không trùng giữa đại lý và CTV (giống kiểm tra trong agentCtvSave)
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
create trigger kho_agents_pin_chk before insert or update of pin on kho_agents
  for each row execute function kho_pin_unique();
create trigger kho_ctv_pin_chk before insert or update of pin on kho_ctv
  for each row execute function kho_pin_unique();

alter table kho_agents enable row level security;
alter table kho_ctv    enable row level security;
