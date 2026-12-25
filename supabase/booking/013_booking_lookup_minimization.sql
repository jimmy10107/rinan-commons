-- Preserve public lookup/cancel response shape while removing unneeded contact names. No changes to reservation data.
CREATE OR REPLACE FUNCTION public.booking_cancel(p_code text, p_contact text, p_reason text DEFAULT ''::text)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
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
  return (rinan_booking.request_json(r.id, false) || jsonb_build_object('contact_name', ''));
end $function$;

CREATE OR REPLACE FUNCTION public.booking_find(p_phone text, p_email text)
 RETURNS jsonb
 LANGUAGE plpgsql
 STABLE SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare
  v_email text := lower(btrim(coalesce(p_email, '')));
  v_phone text := rinan_booking.digits(p_phone);
begin
  if length(v_phone) < 8 or v_email !~ '^[^@\s]+@[^@\s]+\.[^@\s]+$' then
    raise exception '請填預約時留的手機和 Email。';
  end if;
  return coalesce((
    select jsonb_agg((rinan_booking.request_json(x.id, false) || jsonb_build_object('contact_name', '')) order by x.first_start desc nulls last)
    from (
      select r.id, (select min(s.starts_at) from rinan_booking.slots s where s.request_id = r.id) as first_start
      from rinan_booking.requests r
      where r.source = 'public' and r.email = v_email and rinan_booking.digits(r.phone) = v_phone
      order by r.created_at desc
      limit 20
    ) x
  ), '[]'::jsonb);
end $function$;

CREATE OR REPLACE FUNCTION public.booking_lookup(p_code text, p_contact text)
 RETURNS jsonb
 LANGUAGE plpgsql
 STABLE SECURITY DEFINER
 SET search_path TO ''
AS $function$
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
  return (rinan_booking.request_json(v_id, false) || jsonb_build_object('contact_name', ''));
end $function$;


