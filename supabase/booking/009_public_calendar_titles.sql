-- 2026-12-09：前台「場地行事曆」。
-- 公開行事曆 booking_calendar 不改：只給「空間、開始、結束、狀態」，核准且 public_title = true 才附活動名稱；
-- 名字、電話、Email、單位、留言一律不出現。已核准與審核中的時段在資料庫的 slots_no_overlap 排他限制下本來就不能重複借。
-- 從這版起，前台申請表會說明「核准後活動名稱會公開在場地行事曆」並送 public_title = true；
-- 這裡新增管理者用的開關，可以逐筆切換「行事曆顯示活動名稱／只顯示已借出」。

create or replace function public.booking_admin_set_public_title(p_code text, p_public boolean)
returns jsonb language plpgsql volatile security definer set search_path = '' as $$
declare
  v_id uuid;
begin
  perform rinan_booking.require_admin();
  update rinan_booking.requests r
     set public_title = coalesce(p_public, false), updated_at = now()
   where r.code = rinan_booking.norm_code(p_code)
  returning r.id into v_id;
  if v_id is null then raise exception '找不到這筆預約。'; end if;
  return rinan_booking.request_json(v_id, true);
end $$;

revoke execute on function public.booking_admin_set_public_title(text, boolean) from public, anon;
grant execute on function public.booking_admin_set_public_title(text, boolean) to authenticated;
