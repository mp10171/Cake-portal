-- =====================================================================
--  Nested categories ("folders"): Category > Sub-category > Sub-sub > ...
--  Max 4 levels. Deleting a folder deletes its sub-folders; their photos
--  stay in the store without a folder (cakes.category_id is set null).
-- =====================================================================

alter table public.categories add column if not exists parent_id uuid;

do $$ begin
  alter table public.categories add constraint categories_parent_fk
    foreign key (parent_id, store_id) references public.categories (id, store_id) on delete cascade;
exception when duplicate_object then null; end $$;
create index if not exists categories_parent_idx on public.categories (parent_id);

-- Depth limit (4) and no cycles
create or replace function public.categories_check_tree()
returns trigger language plpgsql as $$
declare
  v_depth int := 1;
  v_cur uuid := new.parent_id;
  v_sub int;
begin
  while v_cur is not null loop
    if v_cur = new.id then
      raise exception 'A folder cannot be inside itself' using errcode = '23514';
    end if;
    v_depth := v_depth + 1;
    if v_depth > 4 then
      raise exception 'Folders can be at most 4 levels deep' using errcode = '23514';
    end if;
    select parent_id into v_cur from public.categories where id = v_cur;
  end loop;
  -- moving a folder that has sub-folders must not push them below level 4
  if tg_op = 'UPDATE' and new.parent_id is distinct from old.parent_id then
    with recursive sub as (
      select id, 1 as d from public.categories where parent_id = new.id
      union all
      select c.id, s.d + 1 from public.categories c join sub s on c.parent_id = s.id
    ) select coalesce(max(d), 0) into v_sub from sub;
    if v_depth + v_sub > 4 then
      raise exception 'Folders can be at most 4 levels deep' using errcode = '23514';
    end if;
  end if;
  return new;
end $$;

drop trigger if exists categories_check_tree on public.categories;
create trigger categories_check_tree before insert or update of parent_id on public.categories
  for each row execute function public.categories_check_tree();

-- Design codes use the TOP-level folder's first letter (Birthday > Boy => B-12)
create or replace function public.next_design_code(p_store uuid, p_category uuid)
returns text language plpgsql stable security definer set search_path = public as $$
declare
  v_root uuid := p_category;
  v_parent uuid;
  v_prefix text;
  v_n int;
begin
  if not public.can_manage_store(p_store) then
    raise exception 'Not allowed' using errcode = '42501';
  end if;
  loop
    select parent_id into v_parent from public.categories where id = v_root and store_id = p_store;
    exit when v_parent is null;
    v_root := v_parent;
  end loop;
  select upper(left(regexp_replace(coalesce(c.name, 'X'), '[^A-Za-z]', '', 'g'), 1)) into v_prefix
    from public.categories c where c.id = v_root and c.store_id = p_store;
  v_prefix := coalesce(nullif(v_prefix, ''), 'D');
  select coalesce(max(nullif(regexp_replace(code, '^.*-', ''), '')::int), 0) + 1 into v_n
    from public.cakes where store_id = p_store and code ~ ('^' || v_prefix || '-[0-9]+$');
  return v_prefix || '-' || v_n;
end $$;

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
      select jsonb_agg(jsonb_build_object('id', c.id, 'name', c.name, 'parent_id', c.parent_id) order by c.sort_order, c.created_at)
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
