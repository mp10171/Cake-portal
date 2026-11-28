-- =====================================================================
--  1) "100% eggless shop" setting per store
--  2) Customer reference photos for special orders (private bucket)
-- =====================================================================

-- 1) All-eggless stores -------------------------------------------------
alter table public.stores add column if not exists all_eggless boolean not null default false;
grant select (all_eggless) on public.stores to anon;

-- Every cake of an all-eggless store is eggless, whatever the client sends
create or replace function public.cakes_force_eggless()
returns trigger language plpgsql security definer set search_path = public as $$
begin
  if exists (select 1 from public.stores where id = new.store_id and all_eggless) then
    new.is_eggless := true;
  end if;
  return new;
end $$;

drop trigger if exists cakes_force_eggless on public.cakes;
create trigger cakes_force_eggless before insert or update on public.cakes
  for each row execute function public.cakes_force_eggless();

-- Switching a store to all-eggless marks its existing cakes eggless
create or replace function public.stores_apply_all_eggless()
returns trigger language plpgsql security definer set search_path = public as $$
begin
  if new.all_eggless and not coalesce(old.all_eggless, false) then
    update public.cakes set is_eggless = true where store_id = new.id and not is_eggless;
  end if;
  return null;
end $$;

drop trigger if exists stores_apply_all_eggless on public.stores;
create trigger stores_apply_all_eggless after update of all_eggless on public.stores
  for each row execute function public.stores_apply_all_eggless();

-- Public menu exposes the flag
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
      'offer_banner', case when s.plan = 'pro_monthly' then s.offer_banner end,
      'all_eggless', s.all_eggless
    ),
    'categories', coalesce((
      select jsonb_agg(jsonb_build_object('id', c.id, 'name', c.name) order by c.sort_order, c.created_at)
      from public.categories c where c.store_id = s.id
    ), '[]'::jsonb),
    'cakes', coalesce((
      select jsonb_agg(jsonb_build_object(
        'id', k.id, 'category_id', k.category_id, 'name', k.name, 'flavour', k.flavour,
        'description', k.description, 'price_per_kg', k.price_per_kg, 'min_weight_kg', k.min_weight_kg,
        'is_eggless', k.is_eggless, 'is_featured', k.is_featured, 'badge', k.badge,
        'photos', coalesce((
          select jsonb_agg(jsonb_build_object('path', p.path, 'thumb', p.thumb_path) order by p.sort_order, p.created_at)
          from public.cake_photos p where p.cake_id = k.id
        ), '[]'::jsonb)
      ) order by k.is_featured desc, (k.badge = 'bestseller') desc nulls last, (k.badge is not null) desc, k.sort_order, k.name)
      from public.cakes k where k.store_id = s.id and k.is_visible
    ), '[]'::jsonb)
  );
end $$;

grant execute on function public.get_public_menu(text) to anon, authenticated;

-- 2) Special-order reference photos --------------------------------------
-- Private bucket: written only by the "special-photo" Edge Function (service role),
-- read only through time-limited signed links that go into the WhatsApp message.
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('special-orders', 'special-orders', false, 2097152, array['image/jpeg'])
on conflict (id) do update
  set public = false, file_size_limit = excluded.file_size_limit, allowed_mime_types = excluded.allowed_mime_types;

-- Upload log for rate limiting (no personal data: IP is stored only as a salted hash)
create table if not exists public.special_uploads (
  id         bigint generated always as identity primary key,
  store_id   uuid not null references public.stores (id) on delete cascade,
  path       text not null,
  ip_hash    text,
  created_at timestamptz not null default now()
);
create index if not exists special_uploads_store_time_idx on public.special_uploads (store_id, created_at desc);
create index if not exists special_uploads_ip_time_idx on public.special_uploads (ip_hash, created_at desc);
alter table public.special_uploads enable row level security;

drop policy if exists special_uploads_read on public.special_uploads;
create policy special_uploads_read on public.special_uploads
  for select to authenticated using (public.can_manage_store(store_id));
revoke all on public.special_uploads from anon;
revoke insert, update, delete on public.special_uploads from authenticated;

-- Store owners may view their own special-order photos in storage
drop policy if exists special_orders_member_read on storage.objects;
create policy special_orders_member_read on storage.objects
  for select to authenticated
  using (bucket_id = 'special-orders'
         and public.can_manage_store(public.try_uuid((storage.foldername(name))[1])));
