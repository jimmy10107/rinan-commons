-- Read-time privacy guard. Does not rewrite any existing record.
CREATE OR REPLACE FUNCTION rinan_booking.safe_public_title(p_title text, p_contact_name text)
RETURNS text LANGUAGE sql IMMUTABLE SET search_path = '' AS $guard$
  SELECT CASE
    WHEN coalesce(btrim(p_title),'') = '' THEN null
    WHEN p_title ~* '[^[:space:]@]+@[^[:space:]@]+\.[^[:space:]@]+' THEN null
    WHEN p_title ~ '(\+?886[-[:space:]]?)?0?9([-[:space:]]?[0-9]){8}([^0-9]|$)|0[2-8]([-[:space:]]?[0-9]){7,8}([^0-9]|$)' THEN null
    WHEN length(btrim(coalesce(p_contact_name,''))) >= 2
      AND btrim(p_contact_name) <> '日南稻站'
      AND position(lower(btrim(p_contact_name)) in lower(p_title)) > 0 THEN null
    ELSE p_title
  END
$guard$;
REVOKE EXECUTE ON FUNCTION rinan_booking.safe_public_title(text,text) FROM PUBLIC, anon, authenticated;

CREATE OR REPLACE FUNCTION public.booking_calendar(p_from date, p_to date)
 RETURNS jsonb
 LANGUAGE plpgsql
 STABLE SECURITY DEFINER
 SET search_path TO ''
AS $function$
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
      'title', case when r.status = 'approved' and r.public_title then rinan_booking.safe_public_title(r.title, r.contact_name) end
    ) order by s.starts_at)
    from rinan_booking.slots s join rinan_booking.requests r on r.id = s.request_id
    where s.active
      and s.starts_at < ((p_to + 1)::timestamp at time zone v_tz)
      and s.ends_at > (p_from::timestamp at time zone v_tz)
  ), '[]'::jsonb);
end $function$;

CREATE OR REPLACE FUNCTION public.booking_srv_decide(p_id uuid, p_action text, p_note text)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare
  v_status text;
begin
  select r.status into v_status from rinan_booking.requests r where r.id = p_id for update;
  if v_status is null then raise exception '找不到這筆預約。'; end if;
  if v_status <> 'pending' then
    raise exception '這筆預約已經是「%」，請到管理後台調整。', rinan_booking.status_label(v_status);
  end if;
  return rinan_booking.decide(p_id, p_action, p_note, 'gmail', true);
end $function$;

