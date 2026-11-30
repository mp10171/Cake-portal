-- =====================================================================
--  Regular cakes: everyday cakes kept in the shop (no category), each with
--  size options and prices, e.g. [{"label":"500 g","grams":500,"price":250}, ...]
-- =====================================================================

alter table public.cakes add column if not exists is_regular boolean not null default false;
alter table public.cakes add column if not exists sizes jsonb;

create or replace function public.valid_cake_sizes(j jsonb)
returns boolean language plpgsql immutable as $$
declare e jsonb;
begin
  if j is null then return true; end if;
  if jsonb_typeof(j) <> 'array' or jsonb_array_length(j) < 1 or jsonb_array_length(j) > 12 then return false; end if;
  for e in select * from jsonb_array_elements(j) loop
    if jsonb_typeof(e) <> 'object'
       or coalesce(length(e ->> 'label'), 0) not between 1 and 20
       or jsonb_typeof(e -> 'price') <> 'number'
       or (e ->> 'price')::numeric < 0 or (e ->> 'price')::numeric > 1000000
       or (e ? 'grams' and jsonb_typeof(e -> 'grams') not in ('number', 'null')) then
      return false;
    end if;
  end loop;
  return true;
end $$;

do $$ begin
  alter table public.cakes add constraint cakes_sizes_valid check (public.valid_cake_sizes(sizes));
exception when duplicate_object then null; end $$;
do $$ begin
  alter table public.cakes add constraint cakes_regular_has_sizes check (not is_regular or sizes is not null);
exception when duplicate_object then null; end $$;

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
      'delivery_available', s.delivery_available, 'delivery_note', s.delivery_note
    ),
    'categories', coalesce((
      select jsonb_agg(jsonb_build_object('id', c.id, 'name', c.name, 'parent_id', c.parent_id) order by c.sort_order, c.created_at)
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
