-- Keep the public submission contract; bound payload and make existing quota atomic.
CREATE OR REPLACE FUNCTION public.booking_submit(p jsonb)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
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
  v_lock_email bigint;
  v_lock_phone bigint;
begin
  if p is null or jsonb_typeof(p) <> 'object' or octet_length(p::text)>65536 then raise exception '申請內容格式不正確或過長。'; end if;
  if coalesce(p ->> 'website', '') <> '' then raise exception '送出失敗，請重新整理後再試。'; end if;
  if coalesce(p ->> 'consent', 'false') <> 'true' then raise exception '請先閱讀並同意個人資料使用說明。'; end if;
  if length(v_name) not between 1 and 40 then raise exception '請填寫聯絡人姓名。'; end if;
  if length(rinan_booking.digits(v_phone)) not between 8 and 15 then raise exception '請填寫可以聯絡到你的電話。'; end if;
  if length(v_email)>254 or v_email !~ '^[^@\s]+@[^@\s]+\.[^@\s]+$' then raise exception '電子郵件格式不正確。'; end if;
  if length(v_title) not between 2 and 80 then raise exception '請用一句話寫下活動名稱或用途。'; end if;
  if not coalesce(rinan_booking.cfg('categories') ? v_category, false) then raise exception '請選擇活動類型。'; end if;
  begin
    v_attendees := (p ->> 'attendees')::int;
  exception when others then
    v_attendees := null;
  end;
  if v_attendees is null or v_attendees not between 1 and 500 then raise exception '請填寫預估人數。'; end if;

  -- Serialize the existing per-contact pending quota without touching request data.
  v_lock_email:=pg_catalog.hashtextextended('rinan_booking_email:'||v_email,0);
  v_lock_phone:=pg_catalog.hashtextextended('rinan_booking_phone:'||rinan_booking.digits(v_phone),0);
  perform pg_catalog.pg_advisory_xact_lock(least(v_lock_email,v_lock_phone));
  if v_lock_email<>v_lock_phone then perform pg_catalog.pg_advisory_xact_lock(greatest(v_lock_email,v_lock_phone)); end if;
  if (select count(*) from rinan_booking.requests r
      where r.status = 'pending' and r.created_at > now() - interval '24 hours'
        and (r.email = v_email or rinan_booking.digits(r.phone) = rinan_booking.digits(v_phone))) >= 3 then
    raise exception '同一聯絡方式 24 小時內最多 3 筆待審核申請，請等候回覆或來信 rinancommons@gmail.com。';
  end if;

  insert into rinan_booking.requests (code, status, source, title, category, attendees, contact_name, phone, email, organization, notes, nl_input, public_title)
  values (rinan_booking.new_code((now() at time zone rinan_booking.tz())::date), 'pending', 'public', v_title, v_category, v_attendees,
          v_name, v_phone, v_email, v_org, v_notes, v_nl, (coalesce(p -> 'public_title', 'false'::jsonb) = 'true'::jsonb and coalesce(p -> 'public_title_consent', 'false'::jsonb) = 'true'::jsonb))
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
end $function$
;

