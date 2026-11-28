-- =====================================================================
--  Photo-album mode: a store can show its cakes as a category-wise photo
--  album (photo + minimum kg only — no names, prices or flavours).
-- =====================================================================

alter table public.stores add column if not exists menu_mode text not null default 'menu';
do $$ begin
  alter table public.stores add constraint stores_menu_mode_chk check (menu_mode in ('menu', 'album'));
exception when duplicate_object then null; end $$;
grant select (menu_mode) on public.stores to anon;

-- Short design code per album photo (e.g. "B-12") so customers and the shop talk about the same photo
alter table public.cakes add column if not exists code text;
do $$ begin
  alter table public.cakes add constraint cakes_code_len check (code is null or length(code) <= 20);
exception when duplicate_object then null; end $$;

-- Next design code for a store + category: first letters of the category name + running number
create or replace function public.next_design_code(p_store uuid, p_category uuid)
returns text language plpgsql stable security definer set search_path = public as $$
declare
  v_prefix text;
  v_n int;
begin
  if not public.can_manage_store(p_store) then
    raise exception 'Not allowed' using errcode = '42501';
  end if;
  select upper(left(regexp_replace(coalesce(c.name, 'X'), '[^A-Za-z]', '', 'g'), 1)) into v_prefix
    from public.categories c where c.id = p_category and c.store_id = p_store;
  v_prefix := coalesce(nullif(v_prefix, ''), 'D');
  select coalesce(max(nullif(regexp_replace(code, '^.*-', ''), '')::int), 0) + 1 into v_n
    from public.cakes where store_id = p_store and code ~ ('^' || v_prefix || '-[0-9]+$');
  return v_prefix || '-' || v_n;
end $$;
revoke execute on function public.next_design_code(uuid, uuid) from public, anon;
grant execute on function public.next_design_code(uuid, uuid) to authenticated;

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
      'delivery_available', s.delivery_available, 'delivery_note', s.delivery_note
    ),
    'categories', coalesce((
      select jsonb_agg(jsonb_build_object('id', c.id, 'name', c.name) order by c.sort_order, c.created_at)
      from public.categories c where c.store_id = s.id
    ), '[]'::jsonb),
    'cakes', coalesce((
      select jsonb_agg(jsonb_build_object(
        'id', k.id, 'category_id', k.category_id, 'name', k.name, 'flavour', k.flavour, 'code', k.code,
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
