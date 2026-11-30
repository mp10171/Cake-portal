-- Remember which photos already have the shop watermark burned in,
-- so re-cropping/adjusting a photo does not stamp it twice.
alter table public.cake_photos add column if not exists watermarked boolean not null default false;
