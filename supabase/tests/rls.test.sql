-- RLS / RPC smoke test. Runs in a transaction and rolls back — safe on any database.
--   psql "$DB_URL" -v ON_ERROR_STOP=1 -f supabase/tests/rls.test.sql
-- Prints "ALL RLS TESTS PASSED" on success, raises on the first failure.
begin;

-- Fixtures (as table owner)
insert into auth.users (id, email, phone) values
  ('00000000-0000-0000-0000-0000000000a1', 'owner-a@test.local', null),
  ('00000000-0000-0000-0000-0000000000b1', null, '919000000002'),
  ('00000000-0000-0000-0000-0000000000c1', 'boss@test.local', null);
insert into public.super_admins (user_id) values ('00000000-0000-0000-0000-0000000000c1');

insert into public.stores (id, slug, name, owner_email, status, paid_until)
values ('10000000-0000-0000-0000-00000000000a', 'test-a', 'Store A', 'Owner-A@test.local', 'active', now() + interval '30 days');
insert into public.stores (id, slug, name, owner_phone, status, paid_until)
values ('10000000-0000-0000-0000-00000000000b', 'test-b', 'Store B', '9000000002', 'trial', now() - interval '3 days');
insert into public.stores (id, slug, name, owner_email, status, paid_until)
values ('10000000-0000-0000-0000-00000000000e', 'test-expired', 'Store E', 'e@test.local', 'active', now() - interval '8 days');

-- Accounts are linked by the create-store Edge Function (service role); emulate that here.
-- Owner B's phone matches store B, but there is no auto-claim any more: B is only linked explicitly.
insert into public.store_members (store_id, user_id) values
  ('10000000-0000-0000-0000-00000000000a', '00000000-0000-0000-0000-0000000000a1');

do $$
declare n int; j jsonb;
begin
  -- template seeding
  select count(*) into n from public.categories where store_id = '10000000-0000-0000-0000-00000000000a' and kind = 'cake';
  assert n = 5, 'template should create 5 categories, got ' || n;
  select count(*) into n from public.cakes where store_id = '10000000-0000-0000-0000-00000000000a';
  assert n = 7, 'template should create 7 sample cakes, got ' || n;
  -- normalisation
  assert (select owner_phone from public.stores where slug = 'test-b') = '919000000002', 'phone normalised';
  assert (select owner_email from public.stores where slug = 'test-a') = 'owner-a@test.local', 'email lowercased';
  -- effective status
  assert (select public.effective_status(s) from public.stores s where slug = 'test-b') = 'expired', 'B expired';
  assert (select public.effective_status(s) from public.stores s where slug = 'test-a') = 'active', 'A active';
end $$;

-- ---------- anon ----------
set local role anon;
set local request.jwt.claims = '{"role":"anon"}';
do $$
declare n int; j jsonb;
begin
  j := public.get_public_menu('test-a');
  assert (j ->> 'available')::boolean, 'A menu available';
  assert jsonb_array_length(j -> 'cakes') = 7, 'A menu has 7 cakes';
  assert j -> 'store' -> 'owner_email' is null, 'menu must not leak owner email';

  j := public.get_public_menu('test-b');            -- 3 days past paid_until: grace period
  assert (j ->> 'available')::boolean, 'B still visible during 7-day grace';

  j := public.get_public_menu('test-expired');      -- 8 days past: unavailable
  assert not (j ->> 'available')::boolean, 'E unavailable after grace';
  assert j -> 'cakes' is null, 'unavailable menu returns no cakes';

  assert public.get_public_menu('nope') is null, 'unknown slug -> null';

  select count(*) into n from public.cakes where store_id = '10000000-0000-0000-0000-00000000000e';
  assert n = 0, 'anon cannot read cakes of expired store';
  select count(*) into n from public.cakes where store_id = '10000000-0000-0000-0000-00000000000a';
  assert n = 7, 'anon can read visible cakes of active store';

  perform public.log_event('10000000-0000-0000-0000-00000000000a', 'menu_view');
  perform public.log_inquiry('10000000-0000-0000-0000-00000000000a', 'cake',
    (select id from public.cakes where store_id = '10000000-0000-0000-0000-00000000000a' limit 1), 1.5, 900, current_date + 1);
  perform public.log_event('10000000-0000-0000-0000-00000000000e', 'menu_view');  -- ignored (expired)

  begin
    insert into public.inquiries (store_id, kind) values ('10000000-0000-0000-0000-00000000000a', 'cake');
    assert false, 'anon direct insert into inquiries must fail';
  exception when insufficient_privilege then null; end;

  begin
    perform 1 from public.special_uploads limit 1;
    assert false, 'anon cannot read special_uploads';
  exception when insufficient_privilege then null; end;

  begin
    perform owner_email from public.stores limit 1;
    assert false, 'anon must not read owner_email';
  exception when insufficient_privilege then null; end;

  begin
    update public.cakes set price_per_kg = 1;
    assert false, 'anon update must fail';
  exception when insufficient_privilege then null; end;
end $$;
reset role;

-- ---------- owner A (email login) ----------
set local role authenticated;
set local request.jwt.claims = '{"sub":"00000000-0000-0000-0000-0000000000a1","role":"authenticated","email":"owner-a@test.local"}';
do $$
declare n int; j jsonb; v_cake uuid;
begin
  select count(*) into n from public.my_stores();
  assert n = 1, 'owner A has exactly 1 store, got ' || n;

  select count(*) into n from public.stores;
  assert n = 1, 'owner A sees only own store, got ' || n;
  select count(*) into n from public.cakes;
  assert n = 7, 'owner A sees only own cakes, got ' || n;

  update public.stores set tagline = 'Hello' where slug = 'test-a';
  update public.cakes set price_per_kg = 640, badge = 'bestseller' where store_id = '10000000-0000-0000-0000-00000000000a' and name = 'Chocolate Truffle';
  begin
    update public.cakes set badge = 'cheapest' where store_id = '10000000-0000-0000-0000-00000000000a';
    assert false, 'invalid badge must be rejected';
  exception when check_violation then null; end;

  update public.stores set name = 'Hacked' where slug = 'test-b';
  get diagnostics n = row_count;
  assert n = 0, 'owner A cannot update store B';

  begin
    update public.stores set paid_until = now() + interval '10 years' where slug = 'test-a';
    assert false, 'owner cannot extend own subscription';
  exception when insufficient_privilege then null; end;

  begin
    insert into public.cakes (store_id, name, price_per_kg) values ('10000000-0000-0000-0000-00000000000b', 'x', 1);
    assert false, 'owner A cannot insert cake into store B';
  exception when insufficient_privilege then null; end;

  begin
    insert into public.stores (slug, name, owner_email) values ('sneaky', 'x', 'x@x');
    assert false, 'owner cannot create stores';
  exception when insufficient_privilege then null; end;

  -- photo limit: basic plan = 3
  select id into v_cake from public.cakes where name = 'Chocolate Truffle';
  insert into public.cake_photos (store_id, cake_id, path) values
    ('10000000-0000-0000-0000-00000000000a', v_cake, '10000000-0000-0000-0000-00000000000a/p1.jpg'),
    ('10000000-0000-0000-0000-00000000000a', v_cake, '10000000-0000-0000-0000-00000000000a/p2.jpg'),
    ('10000000-0000-0000-0000-00000000000a', v_cake, '10000000-0000-0000-0000-00000000000a/p3.jpg');
  begin
    insert into public.cake_photos (store_id, cake_id, path) values
      ('10000000-0000-0000-0000-00000000000a', v_cake, '10000000-0000-0000-0000-00000000000a/p4.jpg');
    assert false, '4th photo on basic must fail';
  exception when raise_exception then null; end;

  -- storage paths are scoped to store folder
  insert into storage.objects (bucket_id, name) values ('store-media', '10000000-0000-0000-0000-00000000000a/logo.jpg');
  begin
    insert into storage.objects (bucket_id, name) values ('store-media', '10000000-0000-0000-0000-00000000000b/logo.jpg');
    assert false, 'owner A cannot upload into store B folder';
  exception when insufficient_privilege then null; end;

  j := public.store_stats('10000000-0000-0000-0000-00000000000a', 30);
  assert (j ->> 'days')::int = 7, 'basic plan stats capped at 7 days';
  assert jsonb_array_length(j -> 'series') = 7, 'series has 7 days';
  assert (select sum((x ->> 'inquiries')::int) from jsonb_array_elements(j -> 'series') x) = 1, 'one inquiry logged';

  begin
    j := public.store_stats('10000000-0000-0000-0000-00000000000b', 7);
    assert false, 'owner A cannot read store B stats';
  exception when insufficient_privilege then null; end;

  begin
    perform * from public.superadmin_overview();
    assert false, 'owner is not super admin';
  exception when insufficient_privilege then null; end;
end $$;
reset role;

-- all-eggless store: every cake becomes eggless and stays eggless
update public.stores set all_eggless = true where slug = 'test-a';
do $$
begin
  assert not exists (select 1 from public.cakes where store_id = '10000000-0000-0000-0000-00000000000a' and not is_eggless), 'existing cakes made eggless';
end $$;
insert into public.cakes (store_id, name, price_per_kg, is_eggless) values ('10000000-0000-0000-0000-00000000000a', 'Egg try', 100, false);
do $$
begin
  assert (select is_eggless from public.cakes where name = 'Egg try'), 'new cake forced eggless';
  assert (public.get_public_menu('test-a') -> 'store' ->> 'all_eggless')::boolean, 'flag on public menu';
end $$;

-- delivery settings + cover photo on the public menu
update public.stores set delivery_available = true, delivery_note = 'Free delivery within 5 km', cover_path = 'x/cover.jpg' where slug = 'test-a';
do $$
begin
  assert (public.get_public_menu('test-a') -> 'store' ->> 'delivery_available')::boolean, 'delivery flag on menu';
  assert (public.get_public_menu('test-a') -> 'store' ->> 'cover_path') = 'x/cover.jpg', 'cover on menu';
  assert (public.get_public_menu('test-a') -> 'store' -> 'upi_id') is null, 'no customer payment fields';
end $$;

-- badge appears on the public menu
set local role anon;
do $$
begin
  assert (select count(*) from jsonb_array_elements(public.get_public_menu('test-a') -> 'cakes') c where c ->> 'badge' = 'bestseller') = 1, 'bestseller badge on menu';
end $$;
reset role;

-- ---------- owner B (phone login, +91 in JWT) ----------
set local role authenticated;
set local request.jwt.claims = '{"sub":"00000000-0000-0000-0000-0000000000b1","role":"authenticated","phone":"919000000002"}';
do $$
declare n int;
begin
  select count(*) into n from public.my_stores();
  assert n = 0, 'no auto-claim: matching phone alone must not grant access';
  select count(*) into n from public.stores;
  assert n = 0, 'unlinked user sees no stores';
  begin
    insert into public.store_members (store_id, user_id) values ('10000000-0000-0000-0000-00000000000b', '00000000-0000-0000-0000-0000000000b1');
    assert false, 'users cannot link themselves to a store';
  exception when insufficient_privilege then null; end;
  select count(*) into n from public.cakes where store_id = '10000000-0000-0000-0000-00000000000a';
  assert n = 0, 'owner B cannot see store A cakes';
end $$;
reset role;

-- ---------- super admin ----------
set local role authenticated;
set local request.jwt.claims = '{"sub":"00000000-0000-0000-0000-0000000000c1","role":"authenticated","email":"boss@test.local"}';
do $$
declare n int; s public.stores;
begin
  select count(*) into n from public.superadmin_overview() where slug like 'test-%';
  assert n = 3, 'super admin sees all test stores';
  assert (select has_login from public.superadmin_overview() where slug = 'test-a'), 'A has a login';
  assert not (select has_login from public.superadmin_overview() where slug = 'test-b'), 'B has no login';

  s := public.superadmin_extend('10000000-0000-0000-0000-00000000000e', 30, 'pro_monthly');
  assert public.effective_status(s) = 'active', 'extended store becomes active';
  assert s.plan = 'pro_monthly', 'plan changed';

  s := public.superadmin_set_suspended('10000000-0000-0000-0000-00000000000a', true);
  assert public.effective_status(s) = 'suspended', 'suspended';
  assert not (public.get_public_menu('test-a') ->> 'available')::boolean, 'suspended menu unavailable';

  insert into public.stores (slug, name, owner_email) values ('test-new', 'New', 'new@test.local');
  select count(*) into n from public.categories c join public.stores st on st.id = c.store_id where st.slug = 'test-new' and c.kind = 'cake';
  assert n = 5, 'super admin created store gets template';
  select count(*) into n from public.categories c join public.stores st on st.id = c.store_id where st.slug = 'test-new' and c.kind = 'section';
  assert n = 3, 'new store gets Chocolates / Decorations / Gift Hampers';
end $$;
reset role;

-- album mode: flag + design codes on the public menu
update public.stores set menu_mode = 'album' where slug = 'test-b';
update public.cakes set code = 'B-1' where store_id = '10000000-0000-0000-0000-00000000000b' and name = 'Chocolate Truffle';
update public.cakes set code = 'B-1' where store_id = '10000000-0000-0000-0000-00000000000a' and name = 'Chocolate Truffle';
do $$
begin
  assert (public.get_public_menu('test-b') -> 'store' ->> 'menu_mode') = 'album', 'album mode on menu';
  assert exists (select 1 from jsonb_array_elements(public.get_public_menu('test-b') -> 'cakes') c where c ->> 'code' = 'B-1'), 'design code on menu';
  begin
    update public.stores set menu_mode = 'grid' where slug = 'test-b';
    assert false, 'invalid menu_mode rejected';
  exception when check_violation then null; end;
end $$;
set local role authenticated;
set local request.jwt.claims = '{"sub":"00000000-0000-0000-0000-0000000000a1","role":"authenticated","email":"owner-a@test.local"}';
do $$
declare v_code text;
begin
  v_code := public.next_design_code('10000000-0000-0000-0000-00000000000a',
    (select id from public.categories where store_id = '10000000-0000-0000-0000-00000000000a' and name = 'Birthday'));
  assert v_code = 'B-2', 'next code after B-1 is B-2, got ' || v_code;
  begin
    perform public.next_design_code('10000000-0000-0000-0000-00000000000b', null);
    assert false, 'owner A cannot get codes for store B';
  exception when insufficient_privilege then null; end;
end $$;
reset role;

-- nested folders: depth limit, no cycles, root-letter codes, parent on menu
do $$
declare root uuid; boy uuid; l3 uuid; l4 uuid; n int;
begin
  select id into root from public.categories where store_id = '10000000-0000-0000-0000-00000000000a' and name = 'Birthday';
  insert into public.categories (store_id, name, parent_id) values ('10000000-0000-0000-0000-00000000000a', 'Boy', root) returning id into boy;
  insert into public.categories (store_id, name, parent_id) values ('10000000-0000-0000-0000-00000000000a', 'Cartoon', boy) returning id into l3;
  insert into public.categories (store_id, name, parent_id) values ('10000000-0000-0000-0000-00000000000a', 'Superhero', l3) returning id into l4;
  begin
    insert into public.categories (store_id, name, parent_id) values ('10000000-0000-0000-0000-00000000000a', 'Too deep', l4);
    assert false, '5th level must be rejected';
  exception when check_violation then null; end;
  begin
    update public.categories set parent_id = l4 where id = root;
    assert false, 'cycle must be rejected';
  exception when check_violation then null; end;
  begin
    insert into public.categories (store_id, name, parent_id) values ('10000000-0000-0000-0000-00000000000b', 'Cross-store', root);
    assert false, 'parent from another store must be rejected';
  exception when foreign_key_violation then null; end;
  -- deleting Boy removes its sub-folders
  delete from public.categories where id = boy;
  select count(*) into n from public.categories where id in (l3, l4);
  assert n = 0, 'sub-folders deleted with parent';
end $$;
do $$
declare root uuid; sub uuid;
begin
  select id into root from public.categories where store_id = '10000000-0000-0000-0000-00000000000b' and name = 'Birthday';
  insert into public.categories (store_id, name, parent_id) values ('10000000-0000-0000-0000-00000000000b', 'Girl', root) returning id into sub;
  assert exists (select 1 from jsonb_array_elements(public.get_public_menu('test-b') -> 'categories') c where c ->> 'parent_id' = root::text), 'parent_id on menu';
end $$;

-- photo protection flag defaults to on and is on the public menu
do $$
begin
  assert (public.get_public_menu('test-b') -> 'store' ->> 'protect_photos')::boolean, 'protect_photos on by default';
end $$;

-- regular cakes: sizes validated and on the public menu
insert into public.cakes (store_id, name, flavour, price_per_kg, is_regular, sizes)
values ('10000000-0000-0000-0000-00000000000b', 'Regular Truffle', 'Chocolate', 0, true,
        '[{"label":"500 g","grams":500,"price":250},{"label":"1 kg","grams":1000,"price":480}]');
do $$
begin
  assert exists (select 1 from jsonb_array_elements(public.get_public_menu('test-b') -> 'cakes') c
                 where (c ->> 'is_regular')::boolean and jsonb_array_length(c -> 'sizes') = 2), 'regular cake with sizes on menu';
  begin
    insert into public.cakes (store_id, name, price_per_kg, is_regular, sizes) values ('10000000-0000-0000-0000-00000000000b', 'Bad', 0, true, '[{"label":"1 kg","price":"free"}]');
    assert false, 'non-numeric price rejected';
  exception when check_violation then null; end;
  begin
    insert into public.cakes (store_id, name, price_per_kg, is_regular) values ('10000000-0000-0000-0000-00000000000b', 'No sizes', 0, true);
    assert false, 'regular cake needs sizes';
  exception when check_violation then null; end;
end $$;

-- one-time plan payment: applied exactly once, owners/anon cannot call it
insert into public.payments (store_id, razorpay_payment_id, razorpay_order_id, amount_paise, status, plan)
values ('10000000-0000-0000-0000-00000000000b', 'pay_TEST1', 'order_TEST1', 49900, 'captured', 'basic_monthly');
do $$
declare before timestamptz; after1 timestamptz; after2 timestamptz;
begin
  select paid_until into before from public.stores where slug = 'test-b';
  perform public.apply_plan_payment('pay_TEST1', '10000000-0000-0000-0000-00000000000b', 'basic_monthly', 30);
  select paid_until into after1 from public.stores where slug = 'test-b';
  perform public.apply_plan_payment('pay_TEST1', '10000000-0000-0000-0000-00000000000b', 'basic_monthly', 30);
  select paid_until into after2 from public.stores where slug = 'test-b';
  assert after1 > now() + interval '29 days', 'expired store extended from today';
  assert after2 = after1, 'second apply is a no-op';
  assert (select status from public.stores where slug = 'test-b') = 'active', 'store active after payment';
end $$;
set local role authenticated;
do $$
begin
  perform public.apply_plan_payment('pay_X', '10000000-0000-0000-0000-00000000000b', 'pro_monthly', 3650);
  assert false, 'authenticated users must not call apply_plan_payment';
exception when insufficient_privilege then null; end $$;
reset role;

-- watermark switch + delivery charges by distance (min ₹100, increasing km)
do $$
begin
  assert (public.get_public_menu('test-b') -> 'store' ->> 'watermark_photos')::boolean, 'watermark on by default';
  update public.stores set delivery_rates = '[{"km":3,"price":100},{"km":6,"price":150}]' where slug = 'test-b';
  assert jsonb_array_length(public.get_public_menu('test-b') -> 'store' -> 'delivery_rates') = 2, 'rates on public menu';
  begin
    update public.stores set delivery_rates = '[{"km":3,"price":50}]' where slug = 'test-b';
    assert false, 'charge below 100 rejected';
  exception when check_violation then null; end;
  begin
    update public.stores set delivery_rates = '[{"km":6,"price":100},{"km":3,"price":150}]' where slug = 'test-b';
    assert false, 'km must increase';
  exception when check_violation then null; end;
end $$;

-- main page sections: every shop gets Chocolates / Decorations / Gift Hampers, exposed with kind
do $$
declare n int;
begin
  select count(*) into n from public.categories where store_id = '10000000-0000-0000-0000-00000000000b' and kind = 'section' and parent_id is null;
  assert n = 3, 'three default sections, got ' || n;
  assert exists (select 1 from jsonb_array_elements(public.get_public_menu('test-b') -> 'categories') e where e ->> 'kind' = 'section' and e ->> 'name' = 'Gift Hampers'), 'kind on public menu';
  perform public.add_default_sections('10000000-0000-0000-0000-00000000000b');
  select count(*) into n from public.categories where store_id = '10000000-0000-0000-0000-00000000000b' and kind = 'section';
  assert n = 3, 'adding defaults again does not duplicate';
  begin
    update public.categories set kind = 'other' where store_id = '10000000-0000-0000-0000-00000000000b';
    assert false, 'bad kind rejected';
  exception when check_violation then null; end;
end $$;

-- thumbnails: owner A sets a section thumbnail and the Cakes box thumbnail; shown on the public menu
set local role authenticated;
set local request.jwt.claims = '{"sub":"00000000-0000-0000-0000-0000000000a1","role":"authenticated","email":"owner-a@test.local"}';
update public.categories set cover_path = '10000000-0000-0000-0000-00000000000a/thumb-1.jpg'
  where store_id = '10000000-0000-0000-0000-00000000000a' and name = 'Gift Hampers';
update public.stores set cakes_cover_path = '10000000-0000-0000-0000-00000000000a/thumb-2.jpg' where id = '10000000-0000-0000-0000-00000000000a';
reset role;
do $$
begin
  update public.stores set status = 'active' where id = '10000000-0000-0000-0000-00000000000a';
  assert public.get_public_menu('test-a') -> 'store' ->> 'cakes_cover_path' like '%thumb-2.jpg', 'cakes thumbnail on menu';
  assert exists (select 1 from jsonb_array_elements(public.get_public_menu('test-a') -> 'categories') e
                 where e ->> 'name' = 'Gift Hampers' and e ->> 'cover_path' like '%thumb-1.jpg'), 'section thumbnail on menu';
end $$;

select 'ALL RLS TESTS PASSED' as result;
rollback;
