-- =====================================================================
--  Store accounts are created only by the super admin (Edge Function
--  "create-store"). No self sign-up, no automatic claiming by phone/email.
-- =====================================================================

alter table public.stores add column if not exists owner_name text;
alter table public.stores add column if not exists owner_whatsapp text;

do $$ begin
  alter table public.stores add constraint stores_owner_name_len check (owner_name is null or length(owner_name) <= 80);
exception when duplicate_object then null; end $$;
do $$ begin
  alter table public.stores add constraint stores_owner_whatsapp_fmt check (owner_whatsapp is null or owner_whatsapp ~ '^[1-9][0-9]{9,14}$');
exception when duplicate_object then null; end $$;

-- Normalise contact fields; owners cannot change slug, owner login or billing fields
create or replace function public.stores_before_write()
returns trigger language plpgsql as $$
begin
  new.slug           := lower(trim(new.slug));
  new.owner_phone    := public.normalize_in_phone(new.owner_phone);
  new.owner_whatsapp := public.normalize_in_phone(new.owner_whatsapp);
  new.whatsapp       := public.normalize_in_phone(new.whatsapp);
  new.owner_email    := nullif(lower(trim(new.owner_email)), '');

  if tg_op = 'UPDATE' then
    new.updated_at := now();
    if current_user in ('anon', 'authenticated') and not public.is_super_admin() then
      if new.slug           is distinct from old.slug
      or new.status         is distinct from old.status
      or new.plan           is distinct from old.plan
      or new.paid_until     is distinct from old.paid_until
      or new.trial_ends_at  is distinct from old.trial_ends_at
      or new.owner_phone    is distinct from old.owner_phone
      or new.owner_whatsapp is distinct from old.owner_whatsapp
      or new.owner_email    is distinct from old.owner_email
      or new.created_at     is distinct from old.created_at then
        raise exception 'Only the platform admin can change slug, owner or subscription fields'
          using errcode = '42501';
      end if;
    end if;
  end if;
  return new;
end $$;

-- Replace auto-claiming with a plain "my stores" lookup. Membership rows are
-- written only by the create-store / reset-store-password Edge Functions.
drop function if exists public.claim_store();

create or replace function public.my_stores()
returns setof public.stores language plpgsql volatile security definer set search_path = public as $$
begin
  if auth.uid() is null then
    raise exception 'Not signed in' using errcode = '42501';
  end if;
  update public.stores set last_active_at = now()
   where id in (select store_id from public.store_members where user_id = auth.uid());
  return query
    select s.* from public.stores s
    join public.store_members m on m.store_id = s.id
    where m.user_id = auth.uid()
    order by s.name, s.branch;
end $$;
revoke execute on function public.my_stores() from public, anon;
grant execute on function public.my_stores() to authenticated;

-- Super admin overview now includes owner details and whether a login exists
drop function if exists public.superadmin_overview();
create or replace function public.superadmin_overview()
returns table (
  id uuid, slug text, name text, branch text, city text,
  owner_name text, owner_phone text, owner_whatsapp text, login_id text, has_login boolean,
  status text, raw_status public.store_status, plan public.plan_code, paid_until timestamptz,
  created_at timestamptz, last_active_at timestamptz, cakes bigint, views_30d bigint,
  inquiries_30d bigint, paid_total_paise bigint, last_payment_at timestamptz
) language plpgsql stable security definer set search_path = public as $$
begin
  if not public.is_super_admin() then
    raise exception 'Not allowed' using errcode = '42501';
  end if;
  return query
    select s.id, s.slug, s.name, s.branch, s.city,
           s.owner_name, s.owner_phone, s.owner_whatsapp, s.owner_email,
           exists (select 1 from public.store_members m where m.store_id = s.id),
           public.effective_status(s), s.status, s.plan, s.paid_until, s.created_at, s.last_active_at,
           (select count(*) from public.cakes c where c.store_id = s.id),
           (select count(*) from public.analytics_events e
              where e.store_id = s.id and e.kind = 'menu_view' and e.created_at > now() - interval '30 days'),
           (select count(*) from public.inquiries q
              where q.store_id = s.id and q.created_at > now() - interval '30 days'),
           (select coalesce(sum(p.amount_paise), 0)::bigint from public.payments p
              where p.store_id = s.id and p.status = 'captured'),
           (select max(p.paid_at) from public.payments p where p.store_id = s.id and p.status = 'captured')
    from public.stores s
    order by s.created_at desc;
end $$;
revoke execute on function public.superadmin_overview() from public, anon;
grant execute on function public.superadmin_overview() to authenticated;
