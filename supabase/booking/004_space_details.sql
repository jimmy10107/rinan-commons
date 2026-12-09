-- 2026-12-09：空間加上「細節」——平常座位、加椅子能辦多少人、可以用的設備、實景照片。
-- details 欄位（jsonb），稻站夥伴可以在 Supabase Table Editor 直接改，預約頁與說明頁會自動顯示：
--   seats        平常座位上限（數字）；人數超過它，預約頁會提醒「要額外租借椅子」
--   seats_text   平常座位的說法，例如 "30–45"
--   extra_text   加椅子的說明，例如 "額外租借椅子，可以辦 60–100 人的活動"
--   gear         可以用的設備（文字陣列）
--   photos       照片 [{ "src": "/images/xxx.webp", "alt": "照片說明" }]，src 是網站上的路徑
-- capacity 改成「最多能容納的人數」（室內加椅子最多 100 人），送出預約時用它檢查人數。

alter table rinan_booking.spaces add column if not exists details jsonb not null default '{}'::jsonb;

update rinan_booking.spaces set
  capacity = 100,
  details = jsonb_build_object(
    'seats', 45,
    'seats_text', '30–45',
    'extra_text', '額外租借椅子，可以辦 60–100 人的活動',
    'gear', jsonb_build_array('投影機', '轉接頭'),
    'photos', jsonb_build_array(
      jsonb_build_object('src', '/images/commons-interior-800.webp', 'alt', '室內空間：長形的白色空間，藍綠色牆腳和大窗戶'),
      jsonb_build_object('src', '/exhibit/panels.webp', 'alt', '室內空間佈置成展覽的樣子，牆上貼滿展板')
    )
  )
where id = 'indoor';

update rinan_booking.spaces set
  details = jsonb_build_object(
    'photos', jsonb_build_array(
      jsonb_build_object('src', '/images/commons-exterior-800.webp', 'alt', '戶外休憩區：木棧板平台、長椅和樹')
    )
  )
where id = 'outdoor';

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
      select jsonb_agg(jsonb_build_object('id', s.id, 'name', s.name, 'short_name', s.short_name, 'description', s.description,
                                          'capacity', s.capacity, 'details', s.details) order by s.sort_order)
      from rinan_booking.spaces s where s.active
    ), '[]'::jsonb),
    'hours', coalesce((
      select jsonb_agg(jsonb_build_object('weekday', h.weekday, 'opens', to_char(h.opens, 'HH24:MI'), 'closes', to_char(h.closes, 'HH24:MI')) order by h.weekday)
      from rinan_booking.hours h
    ), '[]'::jsonb)
  )
$$;
