# Cake Portal: QR cake menu and WhatsApp inquiries (multi-store SaaS)

This is a QR-code cake menu for cake shop franchise stores in Gujarat. A customer scans the store's QR code, browses cakes and sends a pre-filled WhatsApp inquiry. Store owners manage their own menu. You, the platform owner, manage stores and subscriptions.

The portal name comes from `VITE_PORTAL_NAME`. Set it to your brand. It appears in the footer ("Powered by …"), page titles and the QR standee.

## Routes
| Path | Who | What |
|---|---|---|
| `/s/{slug}` | Customers (no login) | Menu, search and filters, cake bottom sheet with weight stepper and live total, WhatsApp inquiry, special-order form |
| `/admin` | Store owner (email + password only, account created by super admin) | Dashboard, Cakes, Categories, Shop details, QR code / A5 standee PDF, Billing, Change password |
| `/superadmin` | Platform owner | Dashboard, register store (generates login + password), reset password, suspend/activate, extend plan, payments |
| `/` | Public | Simple landing and pricing page |

## Project layout
```
supabase/
  migrations/20261127000000_init.sql   schema, RLS, RPCs, storage bucket + policies, new-store template
  seed.sql                             demo store (/s/demo-cake-shop) with sample analytics
  tests/rls.test.sql                   RLS/RPC test suite (runs in a rolled-back transaction)
  migrations/20261128000000_store_accounts.sql  owner fields, my_stores(), no auto-claim
  make-super-admin.sql                 one-time SQL to make your account super admin
  functions/create-store               super admin only: auth user + store + link, returns login email + password once
  functions/reset-store-password       super admin only: new random password, returned once
  functions/razorpay-create-subscription  creates a Razorpay subscription for the logged-in owner
  functions/razorpay-webhook              verifies the signature and updates subscriptions/payments/paid_until
src/
  pages/menu/        customer menu (no supabase-js; tiny fetch client)
  pages/admin/       store admin (lazy-loaded)
  pages/superadmin/  platform admin (lazy-loaded)
  lib/whatsapp.ts    inquiry message builder (unit tested)
  lib/image.ts       client-side compression: 1200px JPEG + 480px thumbnail
```

## Design decisions
- **Fast on cheap Android phones.** The customer menu loads about 70 KB of gzipped JS and 4 KB of CSS. It fetches the whole menu with one RPC call (`get_public_menu`). The last menu is cached in localStorage, so repeat visits show it instantly. Grid cards use 480px thumbnails with `loading="lazy"` and `content-visibility`. Admin, QR and PDF code are code-split.
- **Security.** Every table has RLS:
  - Store owners can only read and write rows with their `store_id`. Membership comes from `store_members`, which `claim_store()` fills by matching the verified login email or phone to the store's owner contact.
  - Owners cannot change slug, plan, status or `paid_until`; a trigger blocks it.
  - Anonymous visitors can read only menu data of visible stores, and only public store columns (no owner contact or billing data).
  - Analytics are written only through `log_event` / `log_inquiry`, which validate their input.
  - Storage uploads are limited to the store's own folder.
- **Subscriptions.**
  - Status is computed by `effective_status(stores)` from `status` + `paid_until`: trial, active, expired or suspended.
  - The menu stays live for 7 days after expiry (grace period).
  - The admin panel shows renew banners 3 days before expiry and after it.
  - Razorpay webhooks move `paid_until` forward.
- **Privacy.** Inquiry logs store only the store, cake, weight, estimated total, needed-on date and time. No customer names or phone numbers are kept; those go only to the shop's WhatsApp.
- **Content rules.** The app ships with no third-party logos or images. Each store uploads its own logo and photos. Sample cakes have placeholder prices that the owner must edit, and they are marked "Sample" in the admin panel.
- **Accounts.** Only the super admin creates store logins. Passwords are 10 random characters from `crypto.getRandomValues`. They are shown once and never stored in our tables (Supabase Auth keeps only a hash). The service role key exists only inside Edge Functions, and the build fails if it appears in a `VITE_` variable.
- **Accessibility.**
  - 44px minimum tap targets and 16px inputs
  - Light and dark mode through `prefers-color-scheme`
  - Bottom sheets close with Esc and the Android back button, and keep keyboard focus inside while open
  - Charts have tooltips and a table view
  - Uses the Baloo Bhai 2 font, which supports Gujarati

See **[DEPLOYMENT.md](DEPLOYMENT.md)** for step-by-step setup of Supabase, Razorpay, Cloudflare Pages and a custom domain.
