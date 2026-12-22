-- Activate per account only once that account has successfully verified a factor.
-- Existing un-enrolled admins retain login until they finish setup.
create or replace function rinan_booking.require_admin()
returns text language plpgsql stable security definer set search_path='' as $$
begin
 if not rinan_booking.is_admin() or auth.uid() is null then
   raise exception '需要管理員權限。' using errcode='42501';
 end if;
 if exists(select 1 from auth.mfa_factors f where f.user_id=auth.uid() and f.status='verified')
    and coalesce(auth.jwt()->>'aal','aal1') <> 'aal2' then
   raise exception '請完成雙因素驗證。' using errcode='42501';
 end if;
 return lower(auth.jwt()->>'email');
end $$;
