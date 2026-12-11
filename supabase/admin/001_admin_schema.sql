
create schema if not exists rinan_admin;
revoke all on schema rinan_admin from public, anon, authenticated;

-- 數據牆後台的成員與權限：role = admin（可加人改權限）／editor（可改資料）／viewer（只能看）
-- walls 為 null 表示全部牆；否則只看得到列出的牆號（1–12）
create table rinan_admin.members (
  email text primary key check (email = lower(btrim(email)) and email like '%_@_%'),
  display_name text not null default '',
  role text not null check (role in ('admin', 'editor', 'viewer')),
  walls smallint[] check (walls is null or (cardinality(walls) between 1 and 12 and walls <@ array[1,2,3,4,5,6,7,8,9,10,11,12]::smallint[])),
  active boolean not null default true,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  updated_by text
);

-- 數據牆的手動資料集（原本放在 Claude 數據牆裡的整理檔）。wall = 0 表示依每一列的 wall 欄位分牆（metrics）
create table rinan_admin.datasets (
  id text primary key check (id ~ '^[a-z_]{2,32}$'),
  wall smallint not null check (wall between 0 and 12),
  title text not null,
  rows jsonb not null check (jsonb_typeof(rows) = 'array'),
  updated_at timestamptz not null default now(),
  updated_by text
);

-- 設定：Apps Script 資料接口網址與金鑰
create table rinan_admin.settings (
  key text primary key,
  value text not null,
  updated_at timestamptz not null default now(),
  updated_by text
);

create table rinan_admin.audit (
  id bigint generated always as identity primary key,
  at timestamptz not null default now(),
  actor text not null,
  action text not null,
  target text,
  detail jsonb
);

alter table rinan_admin.members enable row level security;
alter table rinan_admin.datasets enable row level security;
alter table rinan_admin.settings enable row level security;
alter table rinan_admin.audit enable row level security;
revoke all on all tables in schema rinan_admin from public, anon, authenticated;

-- 第一位管理者（場地預約後台既有的登入帳號）；其他成員在 /admin 的「成員與權限」新增
insert into rinan_admin.members (email, display_name, role, walls, updated_by)
values ('rinancommons@rinancommons.com', '日南稻站', 'admin', null, 'migration');
-- datasets 的初始內容（原 Claude 數據牆的整理檔）與 settings 的接口金鑰只寫進資料庫，不放公開 repo。
