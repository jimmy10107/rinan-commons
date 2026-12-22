-- Add-only security state; reservation/request/slot records are untouched.
create table if not exists rinan_booking.lookup_challenges (
 id uuid primary key,
 identity_key text not null,
 request_ids uuid[] not null default '{}',
 otp_hash text not null,
 attempts integer not null default 0 check(attempts between 0 and 5),
 created_at timestamptz not null default now(),
 expires_at timestamptz not null default (now() + interval '10 minutes'),
 verified_at timestamptz,
 capability_hash text,
 capability_expires_at timestamptz
);
alter table rinan_booking.lookup_challenges enable row level security;
revoke all on rinan_booking.lookup_challenges from public, anon, authenticated;
create index if not exists lookup_challenges_identity_time_idx on rinan_booking.lookup_challenges(identity_key,created_at);
create index if not exists lookup_challenges_created_idx on rinan_booking.lookup_challenges(created_at);
create index if not exists lookup_challenges_capability_idx on rinan_booking.lookup_challenges(capability_hash) where capability_hash is not null;

-- The service function is callable ONLY by the trusted Edge function. Unknown or invalid
-- identity receives the same public challenge response; no recipient/address is returned publicly.
create or replace function public.booking_srv_otp_issue(p_id uuid,p_identity_key text,p_hash text,p_mode text,p_code text,p_contact text,p_phone text,p_email text)
returns jsonb language plpgsql security definer set search_path='' as $$
declare
 v_ids uuid[] := '{}'; v_email text; v_contact text := lower(btrim(coalesce(p_contact,'')));
 v_phone text := rinan_booking.digits(p_phone); v_input_email text := lower(btrim(coalesce(p_email,'')));
begin
 if p_id is null or p_identity_key !~ '^[0-9a-f]{64}$' or p_hash !~ '^[0-9a-f]{64}$' then return null; end if;
 -- Serialize issuance/counts, not booking operations, to prevent parallel bypass.
 perform pg_catalog.pg_advisory_xact_lock(781209461);
 delete from rinan_booking.lookup_challenges where created_at < now()-interval '1 day';
 if (select count(*) from rinan_booking.lookup_challenges where created_at>now()-interval '10 minutes') >= 100
    or (select count(*) from rinan_booking.lookup_challenges where identity_key=p_identity_key and created_at>now()-interval '15 minutes') >= 3
    or exists(select 1 from rinan_booking.lookup_challenges where identity_key=p_identity_key and created_at>now()-interval '60 seconds') then
   return jsonb_build_object('throttled',true);
 end if;
 if p_mode='code' then
   select array[r.id],r.email into v_ids,v_email from rinan_booking.requests r
    where r.source='public' and r.code=rinan_booking.norm_code(p_code)
      and (r.email=v_contact or (length(rinan_booking.digits(v_contact))>=8 and rinan_booking.digits(r.phone)=rinan_booking.digits(v_contact)));
 elsif p_mode='find' and length(v_phone)>=8 and v_input_email ~ '^[^@\s]+@[^@\s]+\.[^@\s]+$' then
   select coalesce(array_agg(x.id),'{}'::uuid[]), case when count(*)>0 then v_input_email end into v_ids,v_email
   from (select r.id from rinan_booking.requests r where r.source='public' and r.email=v_input_email and rinan_booking.digits(r.phone)=v_phone order by r.created_at desc limit 20) x;
 end if;
 v_ids := coalesce(v_ids,'{}'::uuid[]);
 -- Bound by the actual recipient's bookings as well as the caller's claimed identity.
 if v_email is not null and (select count(*) from rinan_booking.lookup_challenges c
    where c.created_at>now()-interval '15 minutes' and c.request_ids && array(select id from rinan_booking.requests where source='public' and email=v_email))>=3 then
   return jsonb_build_object('throttled',true);
 end if;
 if v_email is null or v_email !~ '^[^@\s]+@[^@\s]+\.[^@\s]+$' then v_ids:='{}'; v_email:=null; end if;
 insert into rinan_booking.lookup_challenges(id,identity_key,request_ids,otp_hash) values(p_id,p_identity_key,v_ids,p_hash);
 return jsonb_build_object('recipient',v_email);
end $$;
revoke all on function public.booking_srv_otp_issue(uuid,text,text,text,text,text,text,text) from public,anon,authenticated;
grant execute on function public.booking_srv_otp_issue(uuid,text,text,text,text,text,text,text) to service_role;

create or replace function public.booking_srv_otp_verify(p_id uuid,p_hash text,p_capability_hash text)
returns jsonb language plpgsql security definer set search_path='' as $$
declare c rinan_booking.lookup_challenges;
begin
 select * into c from rinan_booking.lookup_challenges where id=p_id for update;
 if not found or c.verified_at is not null or c.expires_at<=now() or c.attempts>=5 then return null; end if;
 update rinan_booking.lookup_challenges set attempts=attempts+1 where id=c.id;
 if p_hash is null or c.otp_hash<>p_hash or cardinality(c.request_ids)=0 or p_capability_hash !~ '^[0-9a-f]{64}$' then return null; end if;
 update rinan_booking.lookup_challenges set verified_at=now(),capability_hash=p_capability_hash,capability_expires_at=now()+interval '15 minutes' where id=c.id;
 return coalesce((select jsonb_agg(rinan_booking.request_json(r.id,false) || jsonb_build_object('contact_name','') order by r.created_at desc)
   from rinan_booking.requests r where r.source='public' and r.id=any(c.request_ids)),'[]'::jsonb);
end $$;
revoke all on function public.booking_srv_otp_verify(uuid,text,text) from public,anon,authenticated;
grant execute on function public.booking_srv_otp_verify(uuid,text,text) to service_role;

create or replace function public.booking_srv_otp_cancel(p_capability_hash text,p_code text,p_reason text default '')
returns jsonb language plpgsql security definer set search_path='' as $$
declare r rinan_booking.requests;
begin
 select x.* into r from rinan_booking.lookup_challenges c join rinan_booking.requests x on x.id=any(c.request_ids)
 where c.capability_hash=p_capability_hash and c.verified_at is not null and c.capability_expires_at>now()
 and x.source='public' and x.code=rinan_booking.norm_code(p_code);
 if not found then raise exception '驗證已過期或無權取消，請重新查詢。'; end if;
 -- Reuse the original atomic cancellation, time and notification logic.
 return public.booking_cancel(r.code,r.email,p_reason);
end $$;
revoke all on function public.booking_srv_otp_cancel(text,text,text) from public,anon,authenticated;
grant execute on function public.booking_srv_otp_cancel(text,text,text) to service_role;

-- MFA readiness only. Enrollment and challenge UI deploy before enabling enforcement.
create or replace function public.booking_admin_mfa_state()
returns jsonb language sql stable security definer set search_path='' as $$
 select jsonb_build_object('is_admin',rinan_booking.is_admin(),
 'enrolled',exists(select 1 from auth.mfa_factors f where f.user_id=auth.uid() and f.status='verified'),
 'aal',coalesce(auth.jwt()->>'aal','aal1'))
$$;
revoke all on function public.booking_admin_mfa_state() from public,anon;
grant execute on function public.booking_admin_mfa_state() to authenticated;

-- Remove expired security state automatically even when no further lookups occur.
select cron.schedule('rinan_booking_lookup_expiry','17 * * * *',
  $job$delete from rinan_booking.lookup_challenges where created_at < now()-interval '1 day'$job$);
create or replace function public.booking_srv_mfa_required()
returns boolean language sql stable security definer set search_path='' as $$
  select exists(select 1 from rinan_booking.admins a join auth.users u on lower(u.email)=a.email
    join auth.mfa_factors f on f.user_id=u.id and f.status='verified')
$$;
revoke all on function public.booking_srv_mfa_required() from public,anon,authenticated;
grant execute on function public.booking_srv_mfa_required() to service_role;
