-- Make YOUR account the first super admin.
-- 1) Supabase Dashboard → Authentication → Users → "Add user" → "Create new user"
--    enter your email + a strong password, tick "Auto Confirm User".
-- 2) Supabase Dashboard → SQL Editor → New query → paste this, change the email, Run.

insert into public.super_admins (user_id)
select id from auth.users where email = lower('your-email@example.com')
on conflict do nothing;

-- Check: should return 1 row with your email
select u.email, s.created_at from public.super_admins s join auth.users u on u.id = s.user_id;
