-- =====================================================================
--  Cake menu portal — schema, RLS, RPCs, storage
--  Run on a fresh Supabase project (SQL editor or `supabase db push`).
-- =====================================================================

create extension if not exists pgcrypto;

-- ---------------------------------------------------------------------
-- Types
-- ---------------------------------------------------------------------
do $$ begin
  create type public.store_status as enum ('trial', 'active', 'suspended');
exception when duplicate_object then null; end $$;

do $$ begin
  create type public.plan_code as enum ('basic_monthly', 'basic_yearly', 'pro_monthly');
exception when duplicate_object then null; end $$;

-- ---------------------------------------------------------------------
-- Helpers that do not depend on tables
-- ---------------------------------------------------------------------
create or replace function public.normalize_in_phone(p text)
returns text language sql immutable as $$
  -- digits only; a bare 10-digit Indian number gets the 91 country code
  select case
    when p is null or regexp_replace(p, '\D', '', 'g') = '' then null
    when length(regexp_replace(p, '\D', '', 'g')) = 10 then '91' || regexp_replace(p, '\D', '', 'g')
    when length(regexp_replace(p, '\D', '', 'g')) = 11 and left(regexp_replace(p, '\D', '', 'g'), 1) = '0'
      then '91' || substr(regexp_replace(p, '\D', '', 'g'), 2)
    else regexp_replace(p, '\D', '', 'g')
  end
$$;

create or replace function public.try_uuid(p text)
returns uuid language plpgsql immutable as $$
begin
  return p::uuid;
exception when others then
  return null;
end $$;

-- ---------------------------------------------------------------------
-- Tables
-- ---------------------------------------------------------------------
create table if not exists public.super_admins (
  user_id    uuid primary key references auth.users (id) on delete cascade,
  created_at timestamptz not null default now()
);

create table if not exists public.stores (
  id             uuid primary key default gen_random_uuid(),
  slug           text not null unique
                 check (slug ~ '^[a-z0-9][a-z0-9-]{1,48}[a-z0-9]$'),
  name           text not null check (length(name) between 1 and 80),
  branch         text check (length(branch) <= 80),
  city           text check (length(city) <= 60),
  address        text check (length(address) <= 300),
  maps_url       text check (maps_url is null or maps_url ~* '^https://'),
  phone          text check (length(phone) <= 20),
  whatsapp       text check (whatsapp is null or whatsapp ~ '^[1-9][0-9]{9,14}$'),
  hours          text check (length(hours) <= 120),
  tagline        text check (length(tagline) <= 140),
  order_note     text check (length(order_note) <= 300),
  offer_banner   text check (length(offer_banner) <= 160),      -- Pro only (shown only on Pro)
  logo_path      text,
  owner_phone    text,                                          -- digits, e.g. 919876543210
  owner_email    text,
  status         public.store_status not null default 'trial',
  plan           public.plan_code    not null default 'basic_monthly',
  trial_ends_at  timestamptz not null default (now() + interval '14 days'),
  paid_until     timestamptz not null default (now() + interval '14 days'),
  created_at     timestamptz not null default now(),
  updated_at     timestamptz not null default now(),
  last_active_at timestamptz,
  check (owner_phone is not null or owner_email is not null)
);
create index if not exists stores_owner_email_idx on public.stores (lower(owner_email));
create index if not exists stores_owner_phone_idx on public.stores (owner_phone);

create table if not exists public.store_members (
  store_id   uuid not null references public.stores (id) on delete cascade,
  user_id    uuid not null references auth.users (id) on delete cascade,
  role       text not null default 'owner' check (role in ('owner', 'staff')),
  created_at timestamptz not null default now(),
  primary key (store_id, user_id)
);
create index if not exists store_members_user_idx on public.store_members (user_id);

create table if not exists public.categories (
  id         uuid primary key default gen_random_uuid(),
  store_id   uuid not null references public.stores (id) on delete cascade,
  name       text not null check (length(name) between 1 and 40),
  sort_order int  not null default 0,
  created_at timestamptz not null default now(),
  unique (id, store_id)
);
create index if not exists categories_store_idx on public.categories (store_id, sort_order);

create table if not exists public.cakes (
  id            uuid primary key default gen_random_uuid(),
  store_id      uuid not null references public.stores (id) on delete cascade,
  category_id   uuid,
  name          text not null check (length(name) between 1 and 80),
  flavour       text check (length(flavour) <= 60),
  description   text check (length(description) <= 1000),
  price_per_kg  numeric(10, 2) not null check (price_per_kg >= 0 and price_per_kg <= 1000000),
  min_weight_kg numeric(5, 2) not null default 0.5
                check (min_weight_kg >= 0.5 and min_weight_kg <= 50 and min_weight_kg * 2 = floor(min_weight_kg * 2)),
  is_eggless    boolean not null default true,
  is_featured   boolean not null default false,
  is_visible    boolean not null default true,
  is_sample     boolean not null default false,
  sort_order    int not null default 0,
  created_at    timestamptz not null default now(),
  updated_at    timestamptz not null default now(),
  unique (id, store_id),
  -- category must belong to the same store; deleting a category un-categorises its cakes
  foreign key (category_id, store_id) references public.categories (id, store_id)
    on delete set null (category_id)
);
create index if not exists cakes_store_idx on public.cakes (store_id, is_visible);

create table if not exists public.cake_photos (
  id         uuid primary key default gen_random_uuid(),
  store_id   uuid not null references public.stores (id) on delete cascade,
  cake_id    uuid not null,
  path       text not null,           -- full image (<=1200px JPEG) in bucket store-media
  thumb_path text,                    -- grid thumbnail (<=480px JPEG)
  sort_order int  not null default 0,
  created_at timestamptz not null default now(),
  foreign key (cake_id, store_id) references public.cakes (id, store_id) on delete cascade
);
create index if not exists cake_photos_cake_idx on public.cake_photos (cake_id, sort_order);

-- WhatsApp inquiry clicks (no customer personal data is stored)
create table if not exists public.inquiries (
  id         bigint generated always as identity primary key,
  store_id   uuid not null references public.stores (id) on delete cascade,
  cake_id    uuid references public.cakes (id) on delete set null,
  cake_name  text,
  kind       text not null default 'cake' check (kind in ('cake', 'special')),
  weight_kg  numeric(5, 2),
  est_total  numeric(12, 2),
  needed_on  date,
  created_at timestamptz not null default now()
);
create index if not exists inquiries_store_time_idx on public.inquiries (store_id, created_at desc);

-- Menu / cake views
create table if not exists public.analytics_events (
  id         bigint generated always as identity primary key,
  store_id   uuid not null references public.stores (id) on delete cascade,
  cake_id    uuid references public.cakes (id) on delete set null,
  kind       text not null check (kind in ('menu_view', 'cake_view')),
  created_at timestamptz not null default now()
);
create index if not exists analytics_store_time_idx on public.analytics_events (store_id, created_at desc);

create table if not exists public.subscriptions (
  id                       uuid primary key default gen_random_uuid(),
  store_id                 uuid not null references public.stores (id) on delete cascade,
  razorpay_subscription_id text not null unique,
  razorpay_plan_id         text not null,
  plan                     public.plan_code not null,
  status                   text not null default 'created',  -- Razorpay status
  current_start            timestamptz,
  current_end              timestamptz,
  short_url                text,
  created_at               timestamptz not null default now(),
  updated_at               timestamptz not null default now()
);
create index if not exists subscriptions_store_idx on public.subscriptions (store_id, created_at desc);

create table if not exists public.payments (
  id                       uuid primary key default gen_random_uuid(),
  store_id                 uuid references public.stores (id) on delete set null,
  subscription_id          uuid references public.subscriptions (id) on delete set null,
  razorpay_payment_id      text not null unique,
  razorpay_subscription_id text,
  amount_paise             bigint not null,
  currency                 text not null default 'INR',
  status                   text not null,
  method                   text,
  paid_at                  timestamptz not null default now(),
  raw                      jsonb
);
create index if not exists payments_store_idx on public.payments (store_id, paid_at desc);

-- Webhook idempotency
create table if not exists public.webhook_events (
  event_id    text primary key,
  event       text not null,
  received_at timestamptz not null default now()
);

-- ---------------------------------------------------------------------
-- Auth helper functions (SECURITY DEFINER so policies don't recurse)
-- ---------------------------------------------------------------------
create or replace function public.is_super_admin()
returns boolean language sql stable security definer set search_path = public as $$
  select exists (select 1 from public.super_admins where user_id = auth.uid())
$$;

create or replace function public.is_store_member(p_store uuid)
returns boolean language sql stable security definer set search_path = public as $$
  select exists (
    select 1 from public.store_members where store_id = p_store and user_id = auth.uid()
  )
$$;

create or replace function public.can_manage_store(p_store uuid)
returns boolean language sql stable security definer set search_path = public as $$
  select public.is_super_admin() or public.is_store_member(p_store)
$$;

-- Menu is visible unless suspended or more than 7 days past paid_until (grace)
create or replace function public.store_menu_visible(p_store uuid)
returns boolean language sql stable security definer set search_path = public as $$
  select exists (
    select 1 from public.stores
    where id = p_store
      and status <> 'suspended'
      and now() <= paid_until + interval '7 days'
  )
$$;

-- Computed column: GET /stores?select=*,effective_status
create or replace function public.effective_status(s public.stores)
returns text language sql stable as $$
  select case
    when s.status = 'suspended' then 'suspended'
    when now() <= s.paid_until then s.status::text
    else 'expired'
  end
$$;

create or replace function public.plan_photo_limit(p public.plan_code)
returns int language sql immutable as $$
  select case when p = 'pro_monthly' then 5 else 3 end
$$;

-- ---------------------------------------------------------------------
-- Triggers
-- ---------------------------------------------------------------------
create or replace function public.touch_updated_at()
returns trigger language plpgsql as $$
begin
  new.updated_at := now();
  return new;
end $$;

-- Normalise phone/email and stop store admins changing billing fields
create or replace function public.stores_before_write()
returns trigger language plpgsql as $$
begin
  new.slug        := lower(trim(new.slug));
  new.owner_phone := public.normalize_in_phone(new.owner_phone);
  new.whatsapp    := public.normalize_in_phone(new.whatsapp);
  new.owner_email := nullif(lower(trim(new.owner_email)), '');

  if tg_op = 'UPDATE' then
    new.updated_at := now();
    if current_user in ('anon', 'authenticated') and not public.is_super_admin() then
      if new.slug          is distinct from old.slug
      or new.status        is distinct from old.status
      or new.plan          is distinct from old.plan
      or new.paid_until    is distinct from old.paid_until
      or new.trial_ends_at is distinct from old.trial_ends_at
      or new.owner_phone   is distinct from old.owner_phone
      or new.owner_email   is distinct from old.owner_email
      or new.created_at    is distinct from old.created_at then
        raise exception 'Only the platform admin can change slug, owner or subscription fields'
          using errcode = '42501';
      end if;
    end if;
  end if;
  return new;
end $$;

drop trigger if exists stores_before_write on public.stores;
create trigger stores_before_write before insert or update on public.stores
  for each row execute function public.stores_before_write();

drop trigger if exists cakes_touch on public.cakes;
create trigger cakes_touch before update on public.cakes
  for each row execute function public.touch_updated_at();

drop trigger if exists subscriptions_touch on public.subscriptions;
create trigger subscriptions_touch before update on public.subscriptions
  for each row execute function public.touch_updated_at();

-- Photo limit per plan (Basic 3, Pro 5)
create or replace function public.cake_photos_limit()
returns trigger language plpgsql security definer set search_path = public as $$
declare
  v_plan  public.plan_code;
  v_count int;
begin
  select plan into v_plan from public.stores where id = new.store_id;
  select count(*) into v_count from public.cake_photos where cake_id = new.cake_id;
  if v_count >= public.plan_photo_limit(v_plan) then
    raise exception 'Photo limit reached (% per cake on your plan)', public.plan_photo_limit(v_plan)
      using errcode = 'P0001';
  end if;
  return new;
end $$;

drop trigger if exists cake_photos_limit on public.cake_photos;
create trigger cake_photos_limit before insert on public.cake_photos
  for each row execute function public.cake_photos_limit();

-- New store starts with template categories + sample cakes (prices are placeholders the owner edits)
create or replace function public.seed_store_template(p_store uuid)
returns void language plpgsql security definer set search_path = public as $$
declare
  c_birthday uuid; c_anniv uuid; c_wedding uuid; c_celeb uuid; c_photo uuid;
begin
  if exists (select 1 from public.categories where store_id = p_store) then
    return;
  end if;

  insert into public.categories (store_id, name, sort_order) values (p_store, 'Birthday', 1)    returning id into c_birthday;
  insert into public.categories (store_id, name, sort_order) values (p_store, 'Anniversary', 2) returning id into c_anniv;
  insert into public.categories (store_id, name, sort_order) values (p_store, 'Wedding', 3)     returning id into c_wedding;
  insert into public.categories (store_id, name, sort_order) values (p_store, 'Celebration', 4) returning id into c_celeb;
  insert into public.categories (store_id, name, sort_order) values (p_store, 'Photo cakes', 5) returning id into c_photo;

  insert into public.cakes
    (store_id, category_id, name, flavour, description, price_per_kg, min_weight_kg, is_eggless, is_featured, is_sample, sort_order)
  values
    (p_store, c_birthday, 'Chocolate Truffle', 'Chocolate',
     'Sample cake — edit the name, price and photos. Rich chocolate sponge with truffle ganache.', 600, 0.5, true, true, true, 1),
    (p_store, c_birthday, 'Fresh Fruit Cake', 'Vanilla & mixed fruit',
     'Sample cake — edit me. Light vanilla sponge with fresh cream and seasonal fruit.', 550, 0.5, true, false, true, 2),
    (p_store, c_celeb, 'Butterscotch Crunch', 'Butterscotch',
     'Sample cake — edit me. Butterscotch cream with caramel crunch.', 500, 0.5, true, true, true, 3),
    (p_store, c_anniv, 'Red Velvet Heart', 'Red velvet',
     'Sample cake — edit me. Heart-shaped red velvet with cream cheese frosting.', 750, 1.0, false, false, true, 4),
    (p_store, c_wedding, 'Two-tier Celebration Cake', 'Pineapple & vanilla',
     'Sample cake — edit me. Two tiers, custom colours. Needs advance notice.', 800, 3.0, true, false, true, 5),
    (p_store, c_photo, 'Photo Print Cake', 'Pineapple',
     'Sample cake — edit me. Share your photo on WhatsApp; we print it on the cake with edible ink.', 700, 1.0, true, false, true, 6),
    (p_store, c_celeb, 'Rasmalai Fusion Cake', 'Rasmalai',
     'Sample cake — edit me. Saffron milk sponge with rasmalai pieces and pistachio.', 750, 0.5, true, false, true, 7);
end $$;

create or replace function public.stores_after_insert()
returns trigger language plpgsql security definer set search_path = public as $$
begin
  perform public.seed_store_template(new.id);
  return null;
end $$;

drop trigger if exists stores_after_insert on public.stores;
create trigger stores_after_insert after insert on public.stores
  for each row execute function public.stores_after_insert();

-- ---------------------------------------------------------------------
-- Row Level Security
-- ---------------------------------------------------------------------
alter table public.super_admins     enable row level security;
alter table public.stores           enable row level security;
alter table public.store_members    enable row level security;
alter table public.categories       enable row level security;
alter table public.cakes            enable row level security;
alter table public.cake_photos      enable row level security;
alter table public.inquiries        enable row level security;
alter table public.analytics_events enable row level security;
alter table public.subscriptions    enable row level security;
alter table public.payments         enable row level security;
alter table public.webhook_events   enable row level security;

-- super_admins: a user may see whether they themselves are a super admin
drop policy if exists super_admins_self on public.super_admins;
create policy super_admins_self on public.super_admins
  for select to authenticated using (user_id = auth.uid());

-- stores
drop policy if exists stores_public_read on public.stores;
create policy stores_public_read on public.stores
  for select to anon using (public.store_menu_visible(id));

drop policy if exists stores_member_read on public.stores;
create policy stores_member_read on public.stores
  for select to authenticated using (public.can_manage_store(id));

drop policy if exists stores_super_insert on public.stores;
create policy stores_super_insert on public.stores
  for insert to authenticated with check (public.is_super_admin());

drop policy if exists stores_member_update on public.stores;
create policy stores_member_update on public.stores
  for update to authenticated
  using (public.can_manage_store(id)) with check (public.can_manage_store(id));

drop policy if exists stores_super_delete on public.stores;
create policy stores_super_delete on public.stores
  for delete to authenticated using (public.is_super_admin());

-- anon only gets the public columns of stores (no owner phone/email, billing)
revoke all on public.stores from anon;
grant select (id, slug, name, branch, city, address, maps_url, phone, whatsapp, hours,
              tagline, order_note, logo_path) on public.stores to anon;

-- store_members
drop policy if exists members_read on public.store_members;
create policy members_read on public.store_members
  for select to authenticated using (user_id = auth.uid() or public.is_super_admin());

drop policy if exists members_super_write on public.store_members;
create policy members_super_write on public.store_members
  for all to authenticated using (public.is_super_admin()) with check (public.is_super_admin());

-- categories / cakes / cake_photos: members manage own store, public reads visible stores
drop policy if exists categories_public_read on public.categories;
create policy categories_public_read on public.categories
  for select to anon using (public.store_menu_visible(store_id));

drop policy if exists categories_manage on public.categories;
create policy categories_manage on public.categories
  for all to authenticated
  using (public.can_manage_store(store_id)) with check (public.can_manage_store(store_id));

drop policy if exists cakes_public_read on public.cakes;
create policy cakes_public_read on public.cakes
  for select to anon using (is_visible and public.store_menu_visible(store_id));

drop policy if exists cakes_manage on public.cakes;
create policy cakes_manage on public.cakes
  for all to authenticated
  using (public.can_manage_store(store_id)) with check (public.can_manage_store(store_id));

drop policy if exists photos_public_read on public.cake_photos;
create policy photos_public_read on public.cake_photos
  for select to anon using (
    public.store_menu_visible(store_id)
    and exists (select 1 from public.cakes c where c.id = cake_id and c.is_visible)
  );

drop policy if exists photos_manage on public.cake_photos;
create policy photos_manage on public.cake_photos
  for all to authenticated
  using (public.can_manage_store(store_id)) with check (public.can_manage_store(store_id));

-- analytics: read-only for members; writes only through log_* RPCs
drop policy if exists inquiries_read on public.inquiries;
create policy inquiries_read on public.inquiries
  for select to authenticated using (public.can_manage_store(store_id));

drop policy if exists events_read on public.analytics_events;
create policy events_read on public.analytics_events
  for select to authenticated using (public.can_manage_store(store_id));

-- billing: read-only for members; written by Edge Functions with the service role
drop policy if exists subscriptions_read on public.subscriptions;
create policy subscriptions_read on public.subscriptions
  for select to authenticated using (public.can_manage_store(store_id));

drop policy if exists payments_read on public.payments;
create policy payments_read on public.payments
  for select to authenticated using (public.can_manage_store(store_id));

-- webhook_events: no policies => only service role

revoke insert, update, delete on public.inquiries, public.analytics_events,
  public.subscriptions, public.payments, public.webhook_events, public.super_admins
  from anon, authenticated;
revoke insert, update, delete, truncate on public.categories, public.cakes, public.cake_photos
  from anon;
revoke all on public.inquiries, public.analytics_events, public.subscriptions,
  public.payments, public.webhook_events, public.store_members, public.super_admins from anon;

-- ---------------------------------------------------------------------
-- RPCs
-- ---------------------------------------------------------------------

-- Public menu in one round-trip (fast on slow networks)
create or replace function public.get_public_menu(p_slug text)
returns jsonb language plpgsql stable security definer set search_path = public as $$
declare
  s public.stores;
begin
  select * into s from public.stores where slug = lower(trim(p_slug));
  if not found then
    return null;
  end if;

  if s.status = 'suspended' or now() > s.paid_until + interval '7 days' then
    return jsonb_build_object(
      'available', false,
      'store', jsonb_build_object('name', s.name, 'branch', s.branch, 'phone', s.phone, 'logo_path', s.logo_path)
    );
  end if;

  return jsonb_build_object(
    'available', true,
    'store', jsonb_build_object(
      'id', s.id, 'slug', s.slug, 'name', s.name, 'branch', s.branch, 'city', s.city,
      'address', s.address, 'maps_url', s.maps_url, 'phone', s.phone, 'whatsapp', s.whatsapp,
      'hours', s.hours, 'tagline', s.tagline, 'order_note', s.order_note, 'logo_path', s.logo_path,
      'offer_banner', case when s.plan = 'pro_monthly' then s.offer_banner end
    ),
    'categories', coalesce((
      select jsonb_agg(jsonb_build_object('id', c.id, 'name', c.name) order by c.sort_order, c.created_at)
      from public.categories c where c.store_id = s.id
    ), '[]'::jsonb),
    'cakes', coalesce((
      select jsonb_agg(jsonb_build_object(
        'id', k.id, 'category_id', k.category_id, 'name', k.name, 'flavour', k.flavour,
        'description', k.description, 'price_per_kg', k.price_per_kg, 'min_weight_kg', k.min_weight_kg,
        'is_eggless', k.is_eggless, 'is_featured', k.is_featured,
        'photos', coalesce((
          select jsonb_agg(jsonb_build_object('path', p.path, 'thumb', p.thumb_path) order by p.sort_order, p.created_at)
          from public.cake_photos p where p.cake_id = k.id
        ), '[]'::jsonb)
      ) order by k.is_featured desc, k.sort_order, k.name)
      from public.cakes k where k.store_id = s.id and k.is_visible
    ), '[]'::jsonb)
  );
end $$;

create or replace function public.log_event(p_store uuid, p_kind text, p_cake uuid default null)
returns void language plpgsql volatile security definer set search_path = public as $$
begin
  if p_kind not in ('menu_view', 'cake_view') or not public.store_menu_visible(p_store) then
    return;
  end if;
  if p_cake is not null and not exists (select 1 from public.cakes where id = p_cake and store_id = p_store) then
    p_cake := null;
  end if;
  insert into public.analytics_events (store_id, cake_id, kind) values (p_store, p_cake, p_kind);
end $$;

create or replace function public.log_inquiry(
  p_store uuid, p_kind text, p_cake uuid default null, p_weight numeric default null,
  p_total numeric default null, p_needed_on date default null
) returns void language plpgsql volatile security definer set search_path = public as $$
declare
  v_name text;
begin
  if p_kind not in ('cake', 'special') or not public.store_menu_visible(p_store) then
    return;
  end if;
  if p_cake is not null then
    select name into v_name from public.cakes where id = p_cake and store_id = p_store;
    if not found then p_cake := null; end if;
  end if;
  insert into public.inquiries (store_id, cake_id, cake_name, kind, weight_kg, est_total, needed_on)
  values (
    p_store, p_cake, v_name, p_kind,
    case when p_weight between 0 and 100 then round(p_weight, 2) end,
    case when p_total between 0 and 10000000 then round(p_total, 2) end,
    case when p_needed_on between current_date - 1 and current_date + 366 then p_needed_on end
  );
end $$;

-- Link the signed-in user to stores whose owner email/phone match, return their stores
create or replace function public.claim_store()
returns setof public.stores language plpgsql volatile security definer set search_path = public as $$
declare
  v_uid   uuid := auth.uid();
  v_email text := nullif(lower(auth.jwt() ->> 'email'), '');
  v_phone text := public.normalize_in_phone(auth.jwt() ->> 'phone');
begin
  if v_uid is null then
    raise exception 'Not signed in' using errcode = '42501';
  end if;

  insert into public.store_members (store_id, user_id)
  select s.id, v_uid from public.stores s
  where (v_email is not null and s.owner_email = v_email)
     or (v_phone is not null and s.owner_phone = v_phone)
  on conflict do nothing;

  update public.stores set last_active_at = now()
  where id in (select store_id from public.store_members where user_id = v_uid);

  return query
    select s.* from public.stores s
    join public.store_members m on m.store_id = s.id
    where m.user_id = v_uid
    order by s.name, s.branch;
end $$;

-- Store stats. Basic: up to 7 days. Pro: up to 90 days.
create or replace function public.store_stats(p_store uuid, p_days int default 7)
returns jsonb language plpgsql stable security definer set search_path = public as $$
declare
  v_plan  public.plan_code;
  v_days  int;
  v_today date := (now() at time zone 'Asia/Kolkata')::date;
  v_from  date;
  v_top   int;
begin
  if not public.can_manage_store(p_store) then
    raise exception 'Not allowed' using errcode = '42501';
  end if;
  select plan into v_plan from public.stores where id = p_store;
  v_days := greatest(1, least(coalesce(p_days, 7), case when v_plan = 'pro_monthly' then 90 else 7 end));
  v_top  := case when v_plan = 'pro_monthly' then 10 else 5 end;
  v_from := v_today - (v_days - 1);

  return jsonb_build_object(
    'plan', v_plan,
    'days_allowed', case when v_plan = 'pro_monthly' then 90 else 7 end,
    'days', v_days,
    'series', (
      select jsonb_agg(jsonb_build_object(
        'day', d.day::date,
        'views', coalesce(v.n, 0),
        'inquiries', coalesce(i.n, 0)
      ) order by d.day)
      from generate_series(v_from, v_today, interval '1 day') as d(day)
      left join (
        select (created_at at time zone 'Asia/Kolkata')::date as day, count(*) as n
        from public.analytics_events
        where store_id = p_store and kind = 'menu_view'
          and created_at >= (v_from::timestamp at time zone 'Asia/Kolkata')
        group by 1
      ) v on v.day = d.day::date
      left join (
        select (created_at at time zone 'Asia/Kolkata')::date as day, count(*) as n
        from public.inquiries
        where store_id = p_store
          and created_at >= (v_from::timestamp at time zone 'Asia/Kolkata')
        group by 1
      ) i on i.day = d.day::date
    ),
    'top_viewed', coalesce((
      select jsonb_agg(t order by t.views desc) from (
        select e.cake_id, c.name, count(*) as views
        from public.analytics_events e join public.cakes c on c.id = e.cake_id
        where e.store_id = p_store and e.kind = 'cake_view'
          and e.created_at >= (v_from::timestamp at time zone 'Asia/Kolkata')
        group by e.cake_id, c.name order by views desc limit v_top
      ) t
    ), '[]'::jsonb),
    'top_inquired', case when v_plan = 'pro_monthly' then coalesce((
      select jsonb_agg(t order by t.inquiries desc) from (
        select coalesce(q.cake_name, 'Special order') as name, count(*) as inquiries,
               round(avg(q.weight_kg), 1) as avg_kg
        from public.inquiries q
        where q.store_id = p_store
          and q.created_at >= (v_from::timestamp at time zone 'Asia/Kolkata')
        group by 1 order by inquiries desc limit v_top
      ) t
    ), '[]'::jsonb) end
  );
end $$;

-- Super admin: overview of every store with usage
create or replace function public.superadmin_overview()
returns table (
  id uuid, slug text, name text, branch text, city text, owner_phone text, owner_email text,
  status text, raw_status public.store_status, plan public.plan_code, paid_until timestamptz,
  created_at timestamptz, last_active_at timestamptz, cakes bigint, views_30d bigint,
  inquiries_30d bigint, paid_total_paise bigint, last_payment_at timestamptz
) language plpgsql stable security definer set search_path = public as $$
begin
  if not public.is_super_admin() then
    raise exception 'Not allowed' using errcode = '42501';
  end if;
  return query
    select s.id, s.slug, s.name, s.branch, s.city, s.owner_phone, s.owner_email,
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

-- Super admin: extend subscription by N days (from today if already expired)
create or replace function public.superadmin_extend(p_store uuid, p_days int, p_plan public.plan_code default null)
returns public.stores language plpgsql volatile security definer set search_path = public as $$
declare
  s public.stores;
begin
  if not public.is_super_admin() then
    raise exception 'Not allowed' using errcode = '42501';
  end if;
  if p_days is null or p_days < 1 or p_days > 3660 then
    raise exception 'Days must be between 1 and 3660';
  end if;
  update public.stores
     set paid_until = greatest(paid_until, now()) + make_interval(days => p_days),
         status     = 'active',
         plan       = coalesce(p_plan, plan)
   where id = p_store
  returning * into s;
  return s;
end $$;

create or replace function public.superadmin_set_suspended(p_store uuid, p_suspended boolean)
returns public.stores language plpgsql volatile security definer set search_path = public as $$
declare
  s public.stores;
begin
  if not public.is_super_admin() then
    raise exception 'Not allowed' using errcode = '42501';
  end if;
  update public.stores
     set status = case
       when p_suspended then 'suspended'::public.store_status
       when trial_ends_at >= paid_until then 'trial'::public.store_status  -- never paid
       else 'active'::public.store_status end
   where id = p_store
  returning * into s;
  return s;
end $$;

-- Function privileges
revoke execute on function public.seed_store_template(uuid) from public, anon, authenticated;
revoke execute on function public.superadmin_overview() from public, anon;
revoke execute on function public.superadmin_extend(uuid, int, public.plan_code) from public, anon;
revoke execute on function public.superadmin_set_suspended(uuid, boolean) from public, anon;
revoke execute on function public.claim_store() from public, anon;
revoke execute on function public.store_stats(uuid, int) from public, anon;
grant execute on function public.get_public_menu(text) to anon, authenticated;
grant execute on function public.log_event(uuid, text, uuid) to anon, authenticated;
grant execute on function public.log_inquiry(uuid, text, uuid, numeric, numeric, date) to anon, authenticated;
grant execute on function public.claim_store() to authenticated;
grant execute on function public.store_stats(uuid, int) to authenticated;
grant execute on function public.superadmin_overview() to authenticated;
grant execute on function public.superadmin_extend(uuid, int, public.plan_code) to authenticated;
grant execute on function public.superadmin_set_suspended(uuid, boolean) to authenticated;

-- ---------------------------------------------------------------------
-- Storage: public bucket for logos and cake photos, path = {store_id}/...
-- ---------------------------------------------------------------------
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('store-media', 'store-media', true, 2097152, array['image/jpeg', 'image/png', 'image/webp'])
on conflict (id) do update
  set public = excluded.public,
      file_size_limit = excluded.file_size_limit,
      allowed_mime_types = excluded.allowed_mime_types;

drop policy if exists store_media_read on storage.objects;
create policy store_media_read on storage.objects
  for select to authenticated
  using (bucket_id = 'store-media'
         and public.can_manage_store(public.try_uuid((storage.foldername(name))[1])));

drop policy if exists store_media_insert on storage.objects;
create policy store_media_insert on storage.objects
  for insert to authenticated
  with check (bucket_id = 'store-media'
              and public.can_manage_store(public.try_uuid((storage.foldername(name))[1])));

drop policy if exists store_media_update on storage.objects;
create policy store_media_update on storage.objects
  for update to authenticated
  using (bucket_id = 'store-media'
         and public.can_manage_store(public.try_uuid((storage.foldername(name))[1])))
  with check (bucket_id = 'store-media'
              and public.can_manage_store(public.try_uuid((storage.foldername(name))[1])));

drop policy if exists store_media_delete on storage.objects;
create policy store_media_delete on storage.objects
  for delete to authenticated
  using (bucket_id = 'store-media'
         and public.can_manage_store(public.try_uuid((storage.foldername(name))[1])));
