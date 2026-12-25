-- Apply only after the production lookup UI and email delivery have been verified.
revoke execute on function public.booking_status(text) from public,anon,authenticated;
revoke execute on function public.booking_lookup(text,text) from public,anon,authenticated;
revoke execute on function public.booking_find(text,text) from public,anon,authenticated;
revoke execute on function public.booking_cancel(text,text,text) from public,anon,authenticated;
grant execute on function public.booking_status(text),public.booking_lookup(text,text),public.booking_find(text,text),public.booking_cancel(text,text,text) to service_role;
-- Intentionally retain only public config, masked availability, and validated submission.
