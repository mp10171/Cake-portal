-- Main page sections: top-level folders are either cake folders (shown inside Cakes › Customize cakes)
-- or main-page sections (Chocolates, Decorations, Gift Hampers, … shown next to Cakes, A to Z).

alter table public.categories add column if not exists kind text not null default 'cake';
do $$ begin
  alter table public.categories add constraint categories_kind_check check (kind in ('cake', 'section'));
exception when duplicate_object then null; end $$;

create or replace function public.add_default_sections(p_store uuid)
returns void language sql security definer set search_path = public as $$
  insert into public.categories (store_id, name, kind, parent_id, sort_order)
  select p_store, n, 'section', null, o
  from (values ('Chocolates', 1), ('Decorations', 2), ('Gift Hampers', 3)) as d(n, o)
  where not exists (
    select 1 from public.categories c
    where c.store_id = p_store and c.parent_id is null and lower(c.name) = lower(d.n)
  );
$$;
revoke all on function public.add_default_sections(uuid) from public, anon, authenticated;

create or replace function public.stores_default_sections()
returns trigger language plpgsql security definer set search_path = public as $$
begin
  perform public.add_default_sections(new.id);
  return new;
end $$;

drop trigger if exists stores_default_sections on public.stores;
create trigger stores_default_sections after insert on public.stores
  for each row execute function public.stores_default_sections();

-- existing shops get the three sections too (only if they don't have a folder with that name)
select public.add_default_sections(id) from public.stores;
-- a top-level folder that already had one of these names becomes a section
update public.categories set kind = 'section'
where parent_id is null and lower(name) in ('chocolates', 'decorations', 'gift hampers');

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
      'all_eggless', s.all_eggless,
      'cover_path', s.cover_path,
      'menu_mode', s.menu_mode,
      'protect_photos', s.protect_photos,
      'watermark_photos', s.watermark_photos,
      'delivery_rates', s.delivery_rates,
      'delivery_available', s.delivery_available, 'delivery_note', s.delivery_note
    ),
    'categories', coalesce((
      select jsonb_agg(jsonb_build_object('id', c.id, 'name', c.name, 'parent_id', c.parent_id, 'kind', c.kind) order by c.sort_order, c.created_at)
      from public.categories c where c.store_id = s.id
    ), '[]'::jsonb),
    'cakes', coalesce((
      select jsonb_agg(jsonb_build_object(
        'id', k.id, 'category_id', k.category_id, 'name', k.name, 'flavour', k.flavour, 'code', k.code,
        'description', k.description, 'price_per_kg', k.price_per_kg, 'min_weight_kg', k.min_weight_kg,
        'is_eggless', k.is_eggless, 'is_featured', k.is_featured, 'badge', k.badge,
        'is_regular', k.is_regular, 'sizes', k.sizes,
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
