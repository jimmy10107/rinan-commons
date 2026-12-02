-- 日南稻站 場地預約系統｜Supabase（Postgres 17）
-- 資料表放在不對外公開的 rinan_booking schema；網站只能透過 public.booking_* 函式存取。
-- 已套用於 Supabase 專案 oikecalsogotyqtbivhw（migration: rinan_booking_v1）。

create extension if not exists btree_gist with schema extensions;
create extension if not exists pg_net with schema extensions;

create schema if not exists rinan_booking;
revoke all on schema rinan_booking from public, anon, authenticated;

-- ── 設定 ────────────────────────────────────────────────────────────────
create table if not exists rinan_booking.config (
  key text primary key,
  value jsonb not null,
  note text not null default ''
);

create table if not exists rinan_booking.spaces (
  id text primary key check (id ~ '^[a-z0-9-]+$'),
  name text not null,
  short_name text not null,
  description text not null default '',
  capacity int not null check (capacity > 0),
  sort_order int not null default 0,
  active boolean not null default true
);

-- 每週可預約時間（0 = 週日）。沒有列在表中的星期不開放線上預約。
create table if not exists rinan_booking.hours (
  weekday smallint primary key check (weekday between 0 and 6),
  opens time not null,
  closes time not null,
  check (closes > opens)
);

create table if not exists rinan_booking.admins (
  email text primary key check (email = lower(email)),
  display_name text not null default '',
  created_at timestamptz not null default now()
);

-- ── 預約 ────────────────────────────────────────────────────────────────
create table if not exists rinan_booking.requests (
  id uuid primary key default gen_random_uuid(),
  code text not null unique,
  status text not null default 'pending' check (status in ('pending', 'approved', 'rejected', 'cancelled')),
  source text not null check (source in ('public', 'admin')),
  title text not null check (length(title) between 1 and 80),
  category text not null,
  attendees int not null check (attendees between 1 and 500),
  contact_name text not null check (length(contact_name) between 1 and 40),
  phone text not null default '',
  email text not null default '',
  organization text not null default '',
  notes text not null default '' check (length(notes) <= 1000),
  nl_input text not null default '' check (length(nl_input) <= 300),
  public_title boolean not null default false,
  decision_note text not null default '',
  cancel_reason text not null default '',
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  decided_at timestamptz,
  decided_by text,
  cancelled_at timestamptz
);
create index if not exists requests_status_created on rinan_booking.requests (status, created_at desc);

-- 一筆申請可包含多個時段；待審核與已核准的時段都會「卡住」，同一空間不能重疊。
create table if not exists rinan_booking.slots (
  id uuid primary key default gen_random_uuid(),
  request_id uuid not null references rinan_booking.requests (id) on delete cascade,
  space_id text not null references rinan_booking.spaces (id),
  starts_at timestamptz not null,
  ends_at timestamptz not null,
  active boolean not null default true,
  check (ends_at > starts_at),
  constraint slots_no_overlap exclude using gist (
    space_id with =,
    tstzrange(starts_at, ends_at, '[)') with &&
  ) where (active)
);
create index if not exists slots_request on rinan_booking.slots (request_id);
create index if not exists slots_range on rinan_booking.slots (starts_at, ends_at) where active;

-- Gmail 通知佇列：每一封信一列，可追蹤成功、失敗與重寄。
create table if not exists rinan_booking.notifications (
  id bigint generated always as identity primary key,
  request_id uuid not null references rinan_booking.requests (id) on delete cascade,
  kind text not null check (kind in ('admin_new', 'admin_cancel', 'applicant_decision')),
  status text not null default 'queued' check (status in ('queued', 'sending', 'sent', 'failed')),
  attempts int not null default 0,
  last_error text,
  recipient text,
  created_at timestamptz not null default now(),
  sent_at timestamptz
);
create index if not exists notifications_request on rinan_booking.notifications (request_id);

alter table rinan_booking.config enable row level security;
alter table rinan_booking.spaces enable row level security;
alter table rinan_booking.hours enable row level security;
alter table rinan_booking.admins enable row level security;
alter table rinan_booking.requests enable row level security;
alter table rinan_booking.slots enable row level security;
alter table rinan_booking.notifications enable row level security;

-- ── 初始資料（可在 Supabase 後台直接修改）──────────────────────────────
insert into rinan_booking.config (key, value, note) values
  ('timezone', '"Asia/Taipei"', '所有日期時間以臺灣時間計算'),
  ('slot_minutes', '60', '時段單位（分鐘）'),
  ('min_notice_hours', '48', '線上申請最晚需在活動前幾小時送出'),
  ('max_days_ahead', '120', '開放多少天內的預約'),
  ('max_slots_per_request', '8', '一筆申請最多幾個時段'),
  ('categories', '["講座／分享會","工作坊／課程","放映／讀書會","會議／共同工作","團體參訪／導覽","拍攝／採訪","市集／展演","聚會／其他"]', '活動類型'),
  ('regular_hours', '[{"weekday":1,"opens":"14:00","closes":"22:00"},{"weekday":3,"opens":"14:00","closes":"22:00"}]', '固定開放時段（與網站公告一致）'),
  ('notify_to', '"rinancommons@gmail.com"', '新預約通知寄送對象'),
  ('site_url', '"https://www.rinancommons.com"', '信件內連結使用的網站網址'),
  ('location', '"日南稻站｜437 臺中市大甲區孟春里中山路二段 6 號"', '行事曆地點'),
  ('function_url', '"https://oikecalsogotyqtbivhw.supabase.co/functions/v1/rinan-booking"', 'Edge Function 網址（寄信）')
on conflict (key) do nothing;

insert into rinan_booking.spaces (id, name, short_name, description, capacity, sort_order) values
  ('indoor', '室內空間', '室內', '展覽、講座、小型放映、讀書會與共同工作。', 30, 1),
  ('outdoor', '戶外休憩區', '戶外', '車站旁的戶外座位區，適合市集、野餐、團體集合與導覽出發。', 60, 2)
on conflict (id) do nothing;

insert into rinan_booking.hours (weekday, opens, closes)
select d, time '09:00', time '22:00' from generate_series(0, 6) d
on conflict (weekday) do nothing;

insert into rinan_booking.admins (email, display_name) values
  ('rinancommons@rinancommons.com', '日南稻站'),
  ('rinancommons@gmail.com', '日南稻站 Gmail')
on conflict (email) do nothing;

-- ── 內部函式 ────────────────────────────────────────────────────────────
create or replace function rinan_booking.cfg(p_key text)
returns jsonb language sql stable set search_path = '' as $$
  select c.value from rinan_booking.config c where c.key = p_key
$$;

create or replace function rinan_booking.cfg_int(p_key text, p_default int)
returns int language sql stable set search_path = '' as $$
  select coalesce((rinan_booking.cfg(p_key) #>> '{}')::int, p_default)
$$;

create or replace function rinan_booking.tz()
returns text language sql stable set search_path = '' as $$
  select coalesce(rinan_booking.cfg('timezone') #>> '{}', 'Asia/Taipei')
$$;

create or replace function rinan_booking.digits(p text)
returns text language sql immutable set search_path = '' as $$
  select regexp_replace(coalesce(p, ''), '\D', '', 'g')
$$;

create or replace function rinan_booking.status_label(p text)
returns text language sql immutable set search_path = '' as $$
  select case p when 'pending' then '審核中' when 'approved' then '已核准' when 'rejected' then '未核准' when 'cancelled' then '已取消' else p end
$$;

create or replace function rinan_booking.is_admin()
returns boolean language sql stable security definer set search_path = '' as $$
  select exists (
    select 1 from rinan_booking.admins a
    where a.email = lower(coalesce(auth.jwt() ->> 'email', ''))
  )
$$;

create or replace function rinan_booking.require_admin()
returns text language plpgsql stable security definer set search_path = '' as $$
begin
  if not rinan_booking.is_admin() then
    raise exception '需要管理員權限，請重新登入。' using errcode = '42501';
  end if;
  return lower(auth.jwt() ->> 'email');
end $$;

create or replace function rinan_booking.new_code(p_day date)
returns text language plpgsql volatile set search_path = '' as $$
declare
  alphabet constant text := 'ABCDEFGHJKMNPQRSTUVWXYZ23456789';
  v_code text;
  i int;
begin
  loop
    v_code := 'RN' || to_char(p_day, 'MMDD') || '-';
    for i in 1..4 loop
      v_code := v_code || substr(alphabet, 1 + floor(random() * length(alphabet))::int, 1);
    end loop;
    exit when not exists (select 1 from rinan_booking.requests r where r.code = v_code);
  end loop;
  return v_code;
end $$;

-- 把 [{space_id, date, start, end}] 轉成時間區間並檢查規則；管理者不受開放時間與提前天數限制。
create or replace function rinan_booking.parse_slots(p_slots jsonb, p_admin boolean)
returns table (space_id text, starts_at timestamptz, ends_at timestamptz)
language plpgsql stable set search_path = '' as $$
declare
  v_tz text := rinan_booking.tz();
  v_slot int := rinan_booking.cfg_int('slot_minutes', 60);
  v_notice int := rinan_booking.cfg_int('min_notice_hours', 48);
  v_ahead int := rinan_booking.cfg_int('max_days_ahead', 120);
  v_max int := rinan_booking.cfg_int('max_slots_per_request', 8);
  v_today date := (now() at time zone rinan_booking.tz())::date;
  s jsonb;
  v_space text;
  v_day date;
  v_t1 time;
  v_t2 time;
  v_open time;
  v_close time;
begin
  if p_slots is null or jsonb_typeof(p_slots) <> 'array' or jsonb_array_length(p_slots) = 0 then
    raise exception '請至少選擇一個時段。';
  end if;
  if jsonb_array_length(p_slots) > v_max * 2 and not p_admin then
    raise exception '一次最多可申請 % 個時段，請分次送出。', v_max;
  end if;
  for s in select value from jsonb_array_elements(p_slots) loop
    begin
      v_space := s ->> 'space_id';
      v_day := (s ->> 'date')::date;
      v_t1 := (s ->> 'start')::time;
      v_t2 := (s ->> 'end')::time;
    exception when others then
      raise exception '時段格式不正確。';
    end;
    if v_t2 = time '00:00' and (s ->> 'end') like '24%' then v_t2 := time '24:00'; end if;
    if not exists (select 1 from rinan_booking.spaces x where x.id = v_space and x.active) then
      raise exception '找不到這個空間：%', coalesce(v_space, '（空白）');
    end if;
    if v_t2 <= v_t1 then
      raise exception '結束時間需晚於開始時間。';
    end if;
    if ((extract(hour from v_t1) * 60 + extract(minute from v_t1))::int % v_slot) <> 0
       or ((extract(hour from v_t2) * 60 + extract(minute from v_t2))::int % v_slot) <> 0 then
      raise exception '時段需以 % 分鐘為單位。', v_slot;
    end if;
    if not p_admin then
      select h.opens, h.closes into v_open, v_close from rinan_booking.hours h where h.weekday = extract(dow from v_day)::int;
      if not found then
        raise exception '% 不開放線上預約。', to_char(v_day, 'MM/DD');
      end if;
      if v_t1 < v_open or v_t2 > v_close then
        raise exception '可預約時間為 %–%。', to_char(v_open, 'HH24:MI'), to_char(v_close, 'HH24:MI');
      end if;
      if ((v_day + v_t1) at time zone v_tz) < now() + make_interval(hours => v_notice) then
        raise exception '線上預約需在活動 % 小時前送出；較急的需求請來信 rinancommons@gmail.com。', v_notice;
      end if;
      if v_day > v_today + v_ahead then
        raise exception '目前開放 % 天內的預約。', v_ahead;
      end if;
    end if;
    space_id := v_space;
    starts_at := (v_day + v_t1) at time zone v_tz;
    ends_at := (v_day + v_t2) at time zone v_tz;
    return next;
  end loop;
end $$;

create or replace function rinan_booking.request_json(p_id uuid, p_private boolean)
returns jsonb language sql stable set search_path = '' as $$
  select jsonb_build_object(
      'code', r.code,
      'status', r.status,
      'source', r.source,
      'title', r.title,
      'category', r.category,
      'attendees', r.attendees,
      'contact_name', r.contact_name,
      'public_title', r.public_title,
      'decision_note', r.decision_note,
      'created_at', r.created_at,
      'decided_at', r.decided_at,
      'cancelled_at', r.cancelled_at,
      'slots', coalesce((
        select jsonb_agg(jsonb_build_object(
          'space_id', s.space_id, 'space', sp.name, 'starts_at', s.starts_at, 'ends_at', s.ends_at, 'active', s.active
        ) order by s.starts_at, sp.sort_order)
        from rinan_booking.slots s join rinan_booking.spaces sp on sp.id = s.space_id
        where s.request_id = r.id
      ), '[]'::jsonb)
    ) || case when p_private then jsonb_build_object(
      'id', r.id,
      'phone', r.phone,
      'email', r.email,
      'organization', r.organization,
      'notes', r.notes,
      'nl_input', r.nl_input,
      'cancel_reason', r.cancel_reason,
      'decided_by', r.decided_by,
      'updated_at', r.updated_at,
      'notifications', coalesce((
        select jsonb_agg(jsonb_build_object(
          'id', n.id, 'kind', n.kind, 'status', n.status, 'attempts', n.attempts,
          'last_error', n.last_error, 'recipient', n.recipient, 'created_at', n.created_at, 'sent_at', n.sent_at
        ) order by n.id)
        from rinan_booking.notifications n where n.request_id = r.id
      ), '[]'::jsonb)
    ) else '{}'::jsonb end
  from rinan_booking.requests r
  where r.id = p_id
$$;

-- 建立一封信件並交給 Edge Function 寄送（pg_net 會在交易提交後才送出請求）。
create or replace function rinan_booking.enqueue(p_request uuid, p_kind text)
returns bigint language plpgsql volatile security definer set search_path = '' as $$
declare
  v_id bigint;
begin
  insert into rinan_booking.notifications (request_id, kind) values (p_request, p_kind) returning id into v_id;
  perform rinan_booking.dispatch(v_id);
  return v_id;
end $$;

create or replace function rinan_booking.dispatch(p_notification bigint)
returns void language plpgsql volatile security definer set search_path = '' as $$
declare
  v_url text := rinan_booking.cfg('function_url') #>> '{}';
begin
  if coalesce(v_url, '') = '' then return; end if;
  perform net.http_post(
    url := v_url,
    body := jsonb_build_object('type', 'notify', 'notification_id', p_notification),
    headers := jsonb_build_object('Content-Type', 'application/json'),
    timeout_milliseconds := 30000
  );
end $$;

create or replace function rinan_booking.decide(p_id uuid, p_action text, p_note text, p_by text, p_notify boolean)
returns jsonb language plpgsql volatile security definer set search_path = '' as $$
declare
  r rinan_booking.requests;
  v_new text;
begin
  select * into r from rinan_booking.requests x where x.id = p_id for update;
  if not found then raise exception '找不到這筆預約。'; end if;
  v_new := case p_action when 'approve' then 'approved' when 'reject' then 'rejected' when 'cancel' then 'cancelled' end;
  if v_new is null then raise exception '不支援的操作：%', p_action; end if;
  if r.status = v_new then return rinan_booking.request_json(p_id, true); end if;
  if (p_action = 'approve' and r.status not in ('pending', 'rejected'))
     or (p_action = 'reject' and r.status <> 'pending')
     or (p_action = 'cancel' and r.status not in ('pending', 'approved')) then
    raise exception '這筆預約目前為「%」，無法執行這個動作。', rinan_booking.status_label(r.status);
  end if;
  update rinan_booking.slots set active = (v_new = 'approved') where request_id = p_id;
  update rinan_booking.requests set
    status = v_new,
    decision_note = left(btrim(coalesce(p_note, '')), 1000),
    decided_at = now(),
    decided_by = p_by,
    cancelled_at = case when v_new = 'cancelled' then now() else cancelled_at end,
    updated_at = now()
  where id = p_id;
  if p_notify and r.source = 'public' and r.email <> '' then
    perform rinan_booking.enqueue(p_id, 'applicant_decision');
  end if;
  return rinan_booking.request_json(p_id, true);
exception
  when exclusion_violation then
    raise exception '這個時段已被其他預約佔用，無法核准。';
end $$;

-- ── 公開 API（anon）─────────────────────────────────────────────────────
create or replace function public.booking_config()
returns jsonb language sql stable security definer set search_path = '' as $$
  select jsonb_build_object(
    'now', now(),
    'timezone', rinan_booking.tz(),
    'slot_minutes', rinan_booking.cfg_int('slot_minutes', 60),
    'min_notice_hours', rinan_booking.cfg_int('min_notice_hours', 48),
    'max_days_ahead', rinan_booking.cfg_int('max_days_ahead', 120),
    'max_slots_per_request', rinan_booking.cfg_int('max_slots_per_request', 8),
    'categories', rinan_booking.cfg('categories'),
    'regular_hours', coalesce(rinan_booking.cfg('regular_hours'), '[]'::jsonb),
    'contact_email', rinan_booking.cfg('notify_to'),
    'location', rinan_booking.cfg('location'),
    'spaces', coalesce((
      select jsonb_agg(jsonb_build_object('id', s.id, 'name', s.name, 'short_name', s.short_name, 'description', s.description, 'capacity', s.capacity) order by s.sort_order)
      from rinan_booking.spaces s where s.active
    ), '[]'::jsonb),
    'hours', coalesce((
      select jsonb_agg(jsonb_build_object('weekday', h.weekday, 'opens', to_char(h.opens, 'HH24:MI'), 'closes', to_char(h.closes, 'HH24:MI')) order by h.weekday)
      from rinan_booking.hours h
    ), '[]'::jsonb)
  )
$$;

-- 行事曆只公開「哪個空間、哪段時間被卡住」，不含任何個資；核准且同意公開者才顯示活動名稱。
create or replace function public.booking_calendar(p_from date, p_to date)
returns jsonb language plpgsql stable security definer set search_path = '' as $$
declare
  v_tz text := rinan_booking.tz();
begin
  if p_from is null or p_to is null or p_to < p_from or p_to - p_from > 100 then
    raise exception '查詢區間不正確。';
  end if;
  return coalesce((
    select jsonb_agg(jsonb_build_object(
      'space_id', s.space_id,
      'starts_at', s.starts_at,
      'ends_at', s.ends_at,
      'state', case r.status when 'approved' then 'booked' else 'pending' end,
      'title', case when r.status = 'approved' and r.public_title then r.title end
    ) order by s.starts_at)
    from rinan_booking.slots s join rinan_booking.requests r on r.id = s.request_id
    where s.active
      and s.starts_at < ((p_to + 1)::timestamp at time zone v_tz)
      and s.ends_at > (p_from::timestamp at time zone v_tz)
  ), '[]'::jsonb);
end $$;

create or replace function public.booking_submit(p jsonb)
returns jsonb language plpgsql volatile security definer set search_path = '' as $$
declare
  v_name text := btrim(coalesce(p ->> 'contact_name', ''));
  v_phone text := btrim(coalesce(p ->> 'phone', ''));
  v_email text := lower(btrim(coalesce(p ->> 'email', '')));
  v_title text := btrim(coalesce(p ->> 'title', ''));
  v_category text := btrim(coalesce(p ->> 'category', ''));
  v_org text := left(btrim(coalesce(p ->> 'organization', '')), 80);
  v_notes text := left(btrim(coalesce(p ->> 'notes', '')), 1000);
  v_nl text := left(btrim(coalesce(p ->> 'nl_input', '')), 300);
  v_attendees int;
  v_id uuid;
  v_capacity int;
begin
  if coalesce(p ->> 'website', '') <> '' then raise exception '送出失敗，請重新整理後再試。'; end if;
  if coalesce(p ->> 'consent', 'false') <> 'true' then raise exception '請先閱讀並同意個人資料使用說明。'; end if;
  if length(v_name) not between 1 and 40 then raise exception '請填寫聯絡人姓名。'; end if;
  if length(rinan_booking.digits(v_phone)) not between 8 and 15 then raise exception '請填寫可以聯絡到你的電話。'; end if;
  if v_email !~ '^[^@\s]+@[^@\s]+\.[^@\s]+$' then raise exception '電子郵件格式不正確。'; end if;
  if length(v_title) not between 2 and 80 then raise exception '請用一句話寫下活動名稱或用途。'; end if;
  if not coalesce(rinan_booking.cfg('categories') ? v_category, false) then raise exception '請選擇活動類型。'; end if;
  begin
    v_attendees := (p ->> 'attendees')::int;
  exception when others then
    v_attendees := null;
  end;
  if v_attendees is null or v_attendees not between 1 and 500 then raise exception '請填寫預估人數。'; end if;

  if (select count(*) from rinan_booking.requests r
      where r.status = 'pending' and r.created_at > now() - interval '24 hours'
        and (r.email = v_email or rinan_booking.digits(r.phone) = rinan_booking.digits(v_phone))) >= 3 then
    raise exception '同一聯絡方式 24 小時內最多 3 筆待審核申請，請等候回覆或來信 rinancommons@gmail.com。';
  end if;

  insert into rinan_booking.requests (code, status, source, title, category, attendees, contact_name, phone, email, organization, notes, nl_input, public_title)
  values (rinan_booking.new_code((now() at time zone rinan_booking.tz())::date), 'pending', 'public', v_title, v_category, v_attendees,
          v_name, v_phone, v_email, v_org, v_notes, v_nl, coalesce(p ->> 'public_title', 'false') = 'true')
  returning id into v_id;

  insert into rinan_booking.slots (request_id, space_id, starts_at, ends_at)
  select v_id, x.space_id, x.starts_at, x.ends_at from rinan_booking.parse_slots(p -> 'slots', false) x;

  select sum(sp.capacity) into v_capacity from rinan_booking.spaces sp
  where sp.id in (select s.space_id from rinan_booking.slots s where s.request_id = v_id);
  if v_attendees > v_capacity then
    raise exception '預估 % 人超過所選空間的建議容量（約 % 人），可改選包場或來信討論。', v_attendees, v_capacity;
  end if;

  perform rinan_booking.enqueue(v_id, 'admin_new');
  return rinan_booking.request_json(v_id, false);
exception
  when exclusion_violation then
    raise exception '你選的時段剛剛被其他申請佔用了，請重新整理後改選其他時段。';
end $$;

create or replace function public.booking_lookup(p_code text, p_contact text)
returns jsonb language plpgsql stable security definer set search_path = '' as $$
declare
  v_id uuid;
begin
  select r.id into v_id from rinan_booking.requests r
  where r.code = upper(btrim(coalesce(p_code, '')))
    and r.source = 'public'
    and (r.email = lower(btrim(coalesce(p_contact, '')))
         or (length(rinan_booking.digits(p_contact)) >= 8 and rinan_booking.digits(r.phone) = rinan_booking.digits(p_contact)));
  if v_id is null then
    raise exception '查無資料，請確認預約編號與 Email／電話。';
  end if;
  return rinan_booking.request_json(v_id, false);
end $$;

create or replace function public.booking_cancel(p_code text, p_contact text, p_reason text default '')
returns jsonb language plpgsql volatile security definer set search_path = '' as $$
declare
  r rinan_booking.requests;
begin
  select * into r from rinan_booking.requests x
  where x.code = upper(btrim(coalesce(p_code, '')))
    and x.source = 'public'
    and (x.email = lower(btrim(coalesce(p_contact, '')))
         or (length(rinan_booking.digits(p_contact)) >= 8 and rinan_booking.digits(x.phone) = rinan_booking.digits(p_contact)))
  for update;
  if not found then raise exception '查無資料，請確認預約編號與 Email／電話。'; end if;
  if r.status not in ('pending', 'approved') then
    raise exception '這筆預約目前為「%」，不需要取消。', rinan_booking.status_label(r.status);
  end if;
  if exists (select 1 from rinan_booking.slots s where s.request_id = r.id and s.starts_at <= now()) then
    raise exception '活動時段已開始，請直接聯繫稻站。';
  end if;
  update rinan_booking.slots set active = false where request_id = r.id;
  update rinan_booking.requests set status = 'cancelled', cancelled_at = now(), updated_at = now(),
    cancel_reason = left(btrim(coalesce(p_reason, '')), 300)
  where id = r.id;
  perform rinan_booking.enqueue(r.id, 'admin_cancel');
  return rinan_booking.request_json(r.id, false);
end $$;

-- ── 管理者 API（需登入，且 email 在 rinan_booking.admins）──────────────────
create or replace function public.booking_admin_me()
returns jsonb language sql stable security definer set search_path = '' as $$
  select jsonb_build_object('email', auth.jwt() ->> 'email', 'is_admin', rinan_booking.is_admin())
$$;

create or replace function public.booking_admin_list(p_status text default null, p_from date default null, p_to date default null, p_q text default null)
returns jsonb language plpgsql stable security definer set search_path = '' as $$
declare
  v_tz text := rinan_booking.tz();
  v_q text := nullif(btrim(coalesce(p_q, '')), '');
begin
  perform rinan_booking.require_admin();
  return coalesce((
    select jsonb_agg(rinan_booking.request_json(x.id, true) order by x.first_start nulls last, x.created_at)
    from (
      select r.id, r.created_at, (select min(s.starts_at) from rinan_booking.slots s where s.request_id = r.id) as first_start
      from rinan_booking.requests r
      where (p_status is null or r.status = p_status)
        and (p_from is null or exists (select 1 from rinan_booking.slots s where s.request_id = r.id and s.ends_at > (p_from::timestamp at time zone v_tz)))
        and (p_to is null or exists (select 1 from rinan_booking.slots s where s.request_id = r.id and s.starts_at < ((p_to + 1)::timestamp at time zone v_tz)))
        and (v_q is null or r.code ilike '%' || v_q || '%' or r.title ilike '%' || v_q || '%' or r.contact_name ilike '%' || v_q || '%'
             or r.email ilike '%' || v_q || '%' or r.organization ilike '%' || v_q || '%'
             or (length(rinan_booking.digits(v_q)) >= 4 and rinan_booking.digits(r.phone) like '%' || rinan_booking.digits(v_q) || '%'))
      order by r.created_at desc
      limit 500
    ) x
  ), '[]'::jsonb);
end $$;

create or replace function public.booking_admin_decide(p_code text, p_action text, p_note text default '', p_notify boolean default true)
returns jsonb language plpgsql volatile security definer set search_path = '' as $$
declare
  v_admin text := rinan_booking.require_admin();
  v_id uuid;
begin
  select r.id into v_id from rinan_booking.requests r where r.code = upper(btrim(p_code));
  if v_id is null then raise exception '找不到這筆預約。'; end if;
  return rinan_booking.decide(v_id, p_action, p_note, v_admin, p_notify);
end $$;

-- 管理者建立的預約直接核准、直接上行事曆，不寄審核信。
create or replace function public.booking_admin_create(p jsonb)
returns jsonb language plpgsql volatile security definer set search_path = '' as $$
declare
  v_admin text := rinan_booking.require_admin();
  v_title text := btrim(coalesce(p ->> 'title', ''));
  v_category text := coalesce(nullif(btrim(coalesce(p ->> 'category', '')), ''), '聚會／其他');
  v_attendees int;
  v_id uuid;
begin
  if length(v_title) not between 1 and 80 then raise exception '請填寫活動名稱。'; end if;
  begin
    v_attendees := coalesce(nullif(p ->> 'attendees', '')::int, 1);
  exception when others then
    v_attendees := 1;
  end;
  insert into rinan_booking.requests (code, status, source, title, category, attendees, contact_name, phone, email, organization, notes, nl_input, public_title, decided_at, decided_by)
  values (rinan_booking.new_code((now() at time zone rinan_booking.tz())::date), 'approved', 'admin', v_title, left(v_category, 40),
          greatest(1, least(500, v_attendees)),
          left(coalesce(nullif(btrim(coalesce(p ->> 'contact_name', '')), ''), '日南稻站'), 40),
          left(btrim(coalesce(p ->> 'phone', '')), 30), lower(left(btrim(coalesce(p ->> 'email', '')), 120)),
          left(btrim(coalesce(p ->> 'organization', '')), 80), left(btrim(coalesce(p ->> 'notes', '')), 1000),
          left(btrim(coalesce(p ->> 'nl_input', '')), 300), coalesce(p ->> 'public_title', 'true') = 'true', now(), v_admin)
  returning id into v_id;
  insert into rinan_booking.slots (request_id, space_id, starts_at, ends_at)
  select v_id, x.space_id, x.starts_at, x.ends_at from rinan_booking.parse_slots(p -> 'slots', true) x;
  return rinan_booking.request_json(v_id, true);
exception
  when exclusion_violation then
    raise exception '時段與既有預約重疊，請先調整或取消原本的預約。';
end $$;

create or replace function public.booking_admin_retry(p_notification bigint)
returns jsonb language plpgsql volatile security definer set search_path = '' as $$
begin
  perform rinan_booking.require_admin();
  update rinan_booking.notifications set status = 'queued', attempts = 0, last_error = null where id = p_notification;
  if not found then raise exception '找不到這封通知。'; end if;
  perform rinan_booking.dispatch(p_notification);
  return jsonb_build_object('ok', true);
end $$;

create or replace function public.booking_admin_feed()
returns jsonb language plpgsql volatile security definer set search_path = '' as $$
declare
  v_token text;
begin
  perform rinan_booking.require_admin();
  v_token := rinan_booking.cfg('ics_token') #>> '{}';
  if v_token is null then
    v_token := encode(extensions.gen_random_bytes(18), 'hex');
    insert into rinan_booking.config (key, value, note) values ('ics_token', to_jsonb(v_token), 'Google 日曆訂閱用的私密金鑰')
    on conflict (key) do update set value = excluded.value;
  end if;
  return jsonb_build_object('url', (rinan_booking.cfg('function_url') #>> '{}') || '?feed=' || v_token);
end $$;

-- ── Edge Function 專用（service_role）──────────────────────────────────
create or replace function public.booking_srv_claim(p_notification bigint)
returns jsonb language plpgsql volatile security definer set search_path = '' as $$
declare
  n rinan_booking.notifications;
begin
  update rinan_booking.notifications x set status = 'sending', attempts = x.attempts + 1
  where x.id = p_notification and x.status in ('queued', 'failed') and x.attempts < 5
  returning * into n;
  if not found then return null; end if;
  return jsonb_build_object(
    'notification', jsonb_build_object('id', n.id, 'kind', n.kind),
    'request', rinan_booking.request_json(n.request_id, true),
    'notify_to', rinan_booking.cfg('notify_to'),
    'site_url', rinan_booking.cfg('site_url'),
    'location', rinan_booking.cfg('location')
  );
end $$;

create or replace function public.booking_srv_finish(p_notification bigint, p_ok boolean, p_error text, p_recipient text)
returns void language sql volatile security definer set search_path = '' as $$
  update rinan_booking.notifications set
    status = case when p_ok then 'sent' else 'failed' end,
    sent_at = case when p_ok then now() else sent_at end,
    last_error = case when p_ok then null else left(p_error, 500) end,
    recipient = p_recipient
  where id = p_notification
$$;

create or replace function public.booking_srv_request(p_id uuid)
returns jsonb language sql stable security definer set search_path = '' as $$
  select rinan_booking.request_json(p_id, true) || jsonb_build_object('location', rinan_booking.cfg('location'))
$$;

create or replace function public.booking_srv_decide(p_id uuid, p_action text, p_note text)
returns jsonb language plpgsql volatile security definer set search_path = '' as $$
declare
  v_status text;
begin
  select r.status into v_status from rinan_booking.requests r where r.id = p_id;
  if v_status is null then raise exception '找不到這筆預約。'; end if;
  if v_status <> 'pending' then
    raise exception '這筆預約已經是「%」，請到管理後台調整。', rinan_booking.status_label(v_status);
  end if;
  return rinan_booking.decide(p_id, p_action, p_note, 'gmail', true);
end $$;

create or replace function public.booking_srv_feed(p_token text)
returns jsonb language plpgsql stable security definer set search_path = '' as $$
begin
  if coalesce(p_token, '') = '' or p_token <> coalesce(rinan_booking.cfg('ics_token') #>> '{}', '') then
    return null;
  end if;
  return jsonb_build_object(
    'location', rinan_booking.cfg('location'),
    'events', coalesce((
      select jsonb_agg(jsonb_build_object(
        'uid', s.id, 'code', r.code, 'title', r.title, 'category', r.category, 'space', sp.name,
        'starts_at', s.starts_at, 'ends_at', s.ends_at, 'attendees', r.attendees,
        'contact_name', r.contact_name, 'phone', r.phone, 'organization', r.organization, 'updated_at', r.updated_at
      ) order by s.starts_at)
      from rinan_booking.slots s
      join rinan_booking.requests r on r.id = s.request_id
      join rinan_booking.spaces sp on sp.id = s.space_id
      where s.active and r.status = 'approved' and s.ends_at > now() - interval '60 days'
    ), '[]'::jsonb)
  );
end $$;

-- ── 權限 ────────────────────────────────────────────────────────────────
revoke execute on all functions in schema rinan_booking from public, anon, authenticated;

revoke execute on function public.booking_config() from public, anon, authenticated;
revoke execute on function public.booking_calendar(date, date) from public, anon, authenticated;
revoke execute on function public.booking_submit(jsonb) from public, anon, authenticated;
revoke execute on function public.booking_lookup(text, text) from public, anon, authenticated;
revoke execute on function public.booking_cancel(text, text, text) from public, anon, authenticated;
grant execute on function public.booking_config() to anon, authenticated;
grant execute on function public.booking_calendar(date, date) to anon, authenticated;
grant execute on function public.booking_submit(jsonb) to anon, authenticated;
grant execute on function public.booking_lookup(text, text) to anon, authenticated;
grant execute on function public.booking_cancel(text, text, text) to anon, authenticated;

revoke execute on function public.booking_admin_me() from public, anon;
revoke execute on function public.booking_admin_list(text, date, date, text) from public, anon;
revoke execute on function public.booking_admin_decide(text, text, text, boolean) from public, anon;
revoke execute on function public.booking_admin_create(jsonb) from public, anon;
revoke execute on function public.booking_admin_retry(bigint) from public, anon;
revoke execute on function public.booking_admin_feed() from public, anon;
grant execute on function public.booking_admin_me() to authenticated;
grant execute on function public.booking_admin_list(text, date, date, text) to authenticated;
grant execute on function public.booking_admin_decide(text, text, text, boolean) to authenticated;
grant execute on function public.booking_admin_create(jsonb) to authenticated;
grant execute on function public.booking_admin_retry(bigint) to authenticated;
grant execute on function public.booking_admin_feed() to authenticated;

revoke execute on function public.booking_srv_claim(bigint) from public, anon, authenticated;
revoke execute on function public.booking_srv_finish(bigint, boolean, text, text) from public, anon, authenticated;
revoke execute on function public.booking_srv_request(uuid) from public, anon, authenticated;
revoke execute on function public.booking_srv_decide(uuid, text, text) from public, anon, authenticated;
revoke execute on function public.booking_srv_feed(text) from public, anon, authenticated;
grant execute on function public.booking_srv_claim(bigint) to service_role;
grant execute on function public.booking_srv_finish(bigint, boolean, text, text) to service_role;
grant execute on function public.booking_srv_request(uuid) to service_role;
grant execute on function public.booking_srv_decide(uuid, text, text) to service_role;
grant execute on function public.booking_srv_feed(text) to service_role;
