-- Demo store for local development / sales demos.
-- Run after the migration:  psql "$DB_URL" -f supabase/seed.sql  (or paste in the Supabase SQL editor)
-- The insert trigger adds template categories + sample cakes automatically.
-- Sample prices are placeholders only — every store enters its own prices.

insert into public.stores (
  slug, name, branch, city, address, maps_url, phone, whatsapp, hours, tagline, order_note,
  offer_banner, owner_email, owner_phone, status, plan, trial_ends_at, paid_until
) values (
  'demo-cake-shop',
  'Demo Cake Studio',
  'Satellite',
  'Ahmedabad',
  'Shop 4, Sample Complex, Satellite Road, Ahmedabad 380015',
  'https://maps.google.com/?q=Satellite+Road+Ahmedabad',
  '+91 98765 43210',
  '919876543210',
  '10:00 AM – 10:30 PM (all days)',
  'Fresh cakes, baked every morning · તાજી કેક, રોજ સવારે',
  'Special and photo cakes need 24 hours notice. ખાસ કેક માટે 24 કલાક પહેલાં ઓર્ડર આપો.',
  'Diwali offer: 10% off on 1 kg+ cakes this week',
  'demo@example.com',
  '9876543210',
  'active',
  'pro_monthly',
  now(),
  now() + interval '365 days'
)
on conflict (slug) do nothing;

-- A couple of extra demo cakes with Gujarati names
insert into public.cakes (store_id, category_id, name, flavour, description, price_per_kg, min_weight_kg, is_eggless, is_featured, sort_order)
select s.id, c.id, x.name, x.flavour, x.description, x.price, x.min_kg, x.eggless, x.featured, x.sort_order
from public.stores s
join public.categories c on c.store_id = s.id and c.name = 'Celebration'
cross join (values
  ('Kesar Pista Cake (કેસર પિસ્તા)', 'Kesar pista', 'Saffron cream with pistachio crunch. Demo item.', 700::numeric, 0.5::numeric, true, true, 10),
  ('Mango Delight (કેરી)', 'Alphonso mango', 'Seasonal mango cream cake. Demo item.', 650::numeric, 1.0::numeric, true, false, 11)
) as x(name, flavour, description, price, min_kg, eggless, featured, sort_order)
where s.slug = 'demo-cake-shop'
  and not exists (select 1 from public.cakes k where k.store_id = s.id and k.name = x.name);

-- Some fake analytics so the stats screen isn't empty
insert into public.analytics_events (store_id, cake_id, kind, created_at)
select s.id, null, 'menu_view', now() - (random() * interval '7 days')
from public.stores s, generate_series(1, 120)
where s.slug = 'demo-cake-shop';

insert into public.analytics_events (store_id, cake_id, kind, created_at)
select s.id, k.id, 'cake_view', now() - (random() * interval '7 days')
from public.stores s join public.cakes k on k.store_id = s.id, generate_series(1, 8)
where s.slug = 'demo-cake-shop' and random() < 0.7;

insert into public.inquiries (store_id, cake_id, cake_name, kind, weight_kg, est_total, created_at)
select s.id, k.id, k.name, 'cake', k.min_weight_kg, k.min_weight_kg * k.price_per_kg, now() - (random() * interval '7 days')
from public.stores s join public.cakes k on k.store_id = s.id, generate_series(1, 3)
where s.slug = 'demo-cake-shop' and random() < 0.5;

-- Demo badges
update public.cakes k set badge = 'bestseller'
from public.stores s where s.id = k.store_id and s.slug = 'demo-cake-shop' and k.name in ('Chocolate Truffle', 'Butterscotch Crunch');
update public.cakes k set badge = 'recommended'
from public.stores s where s.id = k.store_id and s.slug = 'demo-cake-shop' and k.name in ('Rasmalai Fusion Cake', 'Kesar Pista Cake (કેસર પિસ્તા)');
