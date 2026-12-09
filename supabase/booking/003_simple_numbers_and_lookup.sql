-- 2026-12-09：預約號碼改成簡單的流水號（1001、1002…），查詢改成兩種方式。
-- 1. 只輸入號碼就能查狀態：booking_status 只回傳公開資訊（狀態、時間、空間、活動類型），不含姓名與聯絡資料。
--    因為流水號容易被猜到，要看完整資料或取消，仍需加上預約時的 Email 或電話（booking_lookup／booking_cancel）。
-- 2. 忘記號碼：booking_find 用「手機＋Email」兩個都對才列出自己的預約。
-- 號碼輸入容錯：去掉空白、#、全形以外的符號，大小寫不分。

create sequence if not exists rinan_booking.request_no as bigint start with 1001 minvalue 1001;
revoke all on sequence rinan_booking.request_no from public, anon, authenticated;

-- 沿用原本的函式名稱與參數，booking_submit／booking_admin_create 不用改
create or replace function rinan_booking.new_code(p_day date)
returns text language plpgsql volatile set search_path = '' as $$
declare
  v_code text;
begin
  loop
    v_code := nextval('rinan_booking.request_no')::text;
    exit when not exists (select 1 from rinan_booking.requests r where r.code = v_code);
  end loop;
  return v_code;
end $$;

create or replace function rinan_booking.norm_code(p text)
returns text language sql immutable set search_path = '' as $$
  select regexp_replace(upper(translate(coalesce(p, ''), '０１２３４５６７８９', '0123456789')), '[^A-Z0-9-]', '', 'g')
$$;
revoke execute on function rinan_booking.norm_code(text) from public, anon, authenticated;

-- 只用號碼查：公開資訊
create or replace function public.booking_status(p_code text)
returns jsonb language plpgsql stable security definer set search_path = '' as $$
declare
  v jsonb;
begin
  select jsonb_build_object(
      'code', r.code,
      'status', r.status,
      'category', r.category,
      'slots', coalesce((
        select jsonb_agg(jsonb_build_object('space_id', s.space_id, 'space', sp.name, 'starts_at', s.starts_at, 'ends_at', s.ends_at, 'active', s.active)
                         order by s.starts_at, sp.sort_order)
        from rinan_booking.slots s join rinan_booking.spaces sp on sp.id = s.space_id
        where s.request_id = r.id
      ), '[]'::jsonb))
    into v
  from rinan_booking.requests r
  where r.code = rinan_booking.norm_code(p_code) and r.source = 'public';
  if v is null then
    raise exception '找不到這個預約號碼，請再看一下號碼。';
  end if;
  return v;
end $$;

-- 忘記號碼：手機＋Email 都對才列出
create or replace function public.booking_find(p_phone text, p_email text)
returns jsonb language plpgsql stable security definer set search_path = '' as $$
declare
  v_email text := lower(btrim(coalesce(p_email, '')));
  v_phone text := rinan_booking.digits(p_phone);
begin
  if length(v_phone) < 8 or v_email !~ '^[^@\s]+@[^@\s]+\.[^@\s]+$' then
    raise exception '請填預約時留的手機和 Email。';
  end if;
  return coalesce((
    select jsonb_agg(rinan_booking.request_json(x.id, false) order by x.first_start desc nulls last)
    from (
      select r.id, (select min(s.starts_at) from rinan_booking.slots s where s.request_id = r.id) as first_start
      from rinan_booking.requests r
      where r.source = 'public' and r.email = v_email and rinan_booking.digits(r.phone) = v_phone
      order by r.created_at desc
      limit 20
    ) x
  ), '[]'::jsonb);
end $$;

-- 查詢與取消：號碼輸入容錯（其餘邏輯與 001 相同）
create or replace function public.booking_lookup(p_code text, p_contact text)
returns jsonb language plpgsql stable security definer set search_path = '' as $$
declare
  v_id uuid;
begin
  select r.id into v_id from rinan_booking.requests r
  where r.code = rinan_booking.norm_code(p_code)
    and r.source = 'public'
    and (r.email = lower(btrim(coalesce(p_contact, '')))
         or (length(rinan_booking.digits(p_contact)) >= 8 and rinan_booking.digits(r.phone) = rinan_booking.digits(p_contact)));
  if v_id is null then
    raise exception '查無資料，請確認預約號碼與 Email／電話。';
  end if;
  return rinan_booking.request_json(v_id, false);
end $$;

create or replace function public.booking_cancel(p_code text, p_contact text, p_reason text default '')
returns jsonb language plpgsql volatile security definer set search_path = '' as $$
declare
  r rinan_booking.requests;
begin
  select * into r from rinan_booking.requests x
  where x.code = rinan_booking.norm_code(p_code)
    and x.source = 'public'
    and (x.email = lower(btrim(coalesce(p_contact, '')))
         or (length(rinan_booking.digits(p_contact)) >= 8 and rinan_booking.digits(x.phone) = rinan_booking.digits(p_contact)))
  for update;
  if not found then raise exception '號碼和 Email／電話對不起來，請再看一下。'; end if;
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

revoke execute on function public.booking_status(text) from public, anon, authenticated;
revoke execute on function public.booking_find(text, text) from public, anon, authenticated;
grant execute on function public.booking_status(text) to anon, authenticated;
grant execute on function public.booking_find(text, text) to anon, authenticated;
