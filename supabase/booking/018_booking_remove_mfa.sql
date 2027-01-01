-- Remove two-factor enforcement from booking administration (reverses 016).
-- Admin RPCs still require a signed-in account listed in rinan_booking.admins.
create or replace function rinan_booking.require_admin()
returns text language plpgsql stable security definer set search_path='' as $$
begin
 if not rinan_booking.is_admin() or auth.uid() is null then
   raise exception '需要管理員權限。' using errcode='42501';
 end if;
 return lower(auth.jwt()->>'email');
end $$;

-- Kept so already-loaded pages and the previously deployed Edge Function keep working.
create or replace function public.booking_srv_mfa_required()
returns boolean language sql stable security definer set search_path='' as $$ select false $$;
create or replace function public.booking_admin_mfa_state()
returns jsonb language sql stable security definer set search_path='' as $$
 select jsonb_build_object('is_admin',rinan_booking.is_admin(),'enrolled',false,
 'aal',coalesce(auth.jwt()->>'aal','aal1'))
$$;
