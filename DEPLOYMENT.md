# Deployment guide

The stack is a Vite + React static site on **Cloudflare Pages**, with **Supabase** for Postgres, Auth and Storage. Two **Supabase Edge Functions** handle Razorpay.
Allow about 45 minutes for the first setup.

```
Customer phone ──► Cloudflare Pages (static SPA)  ──► Supabase REST / RPC (get_public_menu, log_*)
Store admin    ──► same SPA (/admin, /superadmin) ──► Supabase Auth (email + password) + REST + Storage
Razorpay       ──► Edge Function razorpay-webhook ──► subscriptions / payments / stores.paid_until
```

---

## 1. Supabase

### 1.1 Create the project
1. Go to https://supabase.com/dashboard and click **New project**.
2. Pick the **Mumbai (ap-south-1)** region, which is closest to Gujarat.
3. Save the database password somewhere safe.

### 1.2 Create the schema
Pick one of these:

- **SQL editor (simplest):** open **SQL Editor → New query**. Paste all of `supabase/migrations/20261127000000_init.sql` and click **Run**.
- **CLI:**
  ```bash
  npm i -g supabase
  ```
  ```bash
  supabase link --project-ref YOUR-PROJECT-REF
  ```
  ```bash
  supabase db push
  ```

The migration can be run more than once safely. It creates:
- the tables, RLS policies and RPC functions
- the public `store-media` storage bucket (2 MB per file, JPEG/PNG/WebP only), with policies that limit each store to its own `{store_id}/…` folder

### 1.3 (Optional) Load the demo store and run the RLS tests
- **Demo store:** run `supabase/seed.sql` in the SQL editor. This creates `/s/demo-cake-shop`.
- **RLS tests:** run `supabase/tests/rls.test.sql`. It wraps everything in a transaction and rolls back, so it changes nothing. You should see `ALL RLS TESTS PASSED`.

### 1.4 Auth: password login only, no public sign-up
Store accounts are created **only** by the super admin, through the `create-store` Edge Function. Everyone logs in with **email + password** only. There is no mobile OTP, no email OTP and no magic link. When registering a store you can enter the owner's real email, or leave it empty to auto-generate one such as `sweet-corner-satellite@cakeportal.in`.

1. Go to **Authentication → Sign In / Providers**:
   - Keep **Email** enabled. It is needed for password login.
   - Turn **Allow new users to sign up** **OFF**.
   - Turn **Confirm email** OFF. The function already marks every account as confirmed.
   - Leave **Phone** disabled.
2. Go to **Authentication → URL Configuration** and set the **Site URL** to `https://menu.yourdomain.in`.

Auto-generated login emails end with `LOGIN_EMAIL_DOMAIN`. They never receive email, so you don't have to own the domain.

Supabase has no separate switch to turn off magic links while password login stays on. The app never shows OTP or magic-link options, and with sign-up off, Supabase only sends them to existing users' real inboxes. Auto-generated addresses cannot receive them.

### 1.5 Make yourself super admin
1. Go to **Authentication → Users → Add user → Create new user**. Enter your email and a strong password, and tick **Auto Confirm User**.
2. In the **SQL Editor**, run `supabase/make-super-admin.sql` after putting your email in it.
3. Open `/superadmin` and log in with that email and password.

### 1.6 API keys
Go to **Project settings → API** and copy:
- the **Project URL** → `VITE_SUPABASE_URL`
- the **anon public** key → `VITE_SUPABASE_ANON_KEY`

Never put the `service_role` key in the frontend. Edge Functions receive it automatically.

---

## 2. Razorpay (Subscriptions with UPI AutoPay and cards)

1. Create an account at https://dashboard.razorpay.com and complete KYC. Subscriptions need an activated account. You can use **Test mode** until then.
2. In **Settings → Payment methods**, make sure **UPI AutoPay** (recurring) and **Cards** are enabled for Subscriptions. You may need to ask Razorpay support to enable this.
3. In **Subscriptions → Plans**, create three plans:

   | Plan | Period | Interval | Amount |
   |---|---|---|---|
   | Basic monthly | monthly | 1 | ₹499 |
   | Basic yearly | yearly | 1 | ₹4,999 |
   | Pro monthly | monthly | 1 | ₹999 |

   Copy each `plan_…` ID.
4. In **Settings → API Keys**, generate a key. You get a Key ID and a Key Secret.
5. In **Settings → Webhooks → Add new webhook**:
   - **URL:** `https://YOUR-PROJECT-REF.supabase.co/functions/v1/razorpay-webhook`
   - **Secret:** a long random string. This becomes `RAZORPAY_WEBHOOK_SECRET`.
   - **Events:** `subscription.authenticated`, `subscription.activated`, `subscription.charged`, `subscription.pending`, `subscription.halted`, `subscription.cancelled`, `subscription.completed`, `subscription.updated`, `payment.failed`

### 2.0 One-time plan payments (Standard Checkout) — works without Razorpay Subscriptions
Shop owners choose a plan and click **Pay** (UPI, card, net banking, wallet):
1. `razorpay-create-order` creates the order. The amount comes from `_shared/plans.ts`, never from the browser.
2. Razorpay Checkout opens.
3. `razorpay-verify-payment` checks `HMAC-SHA256(order_id|payment_id, KEY_SECRET)`. Only on a match does it record the payment and extend the plan, once, through `apply_plan_payment`.

Setup:
- Edge Function secrets: `RAZORPAY_KEY_ID` and `RAZORPAY_KEY_SECRET`.
- `.env.production`: `VITE_RAZORPAY_KEY_ID` (public).

Add the webhook events `payment.captured` and `order.paid`. They make sure a payment is still applied if the customer closes the browser before verification runs.

### 2.1 Deploy the Edge Functions
1. Copy the env template:
   ```bash
   cp .env.example supabase/.env
   ```
2. Edit `supabase/.env` and keep only the RAZORPAY_*, LOGIN_EMAIL_DOMAIN and ALLOWED_ORIGINS lines, with real values.
3. Upload the secrets:
   ```bash
   supabase secrets set --env-file supabase/.env
   ```
4. Deploy the subscription function:
   ```bash
   supabase functions deploy razorpay-create-subscription
   ```
5. Deploy the webhook function. It has no JWT check because Razorpay cannot send one; the function checks Razorpay's HMAC signature instead:
   ```bash
   supabase functions deploy razorpay-webhook --no-verify-jwt
   ```
6. Deploy the one-time payment functions:
   ```bash
   supabase functions deploy razorpay-create-order
   ```
   ```bash
   supabase functions deploy razorpay-verify-payment
   ```
7. Deploy the store account functions (super admin only):
   ```bash
   supabase functions deploy create-store
   ```
   ```bash
   supabase functions deploy reset-store-password
   ```

How billing works:
- **Subscribe:** an owner clicks Subscribe in `/admin → Billing`. The function creates a Razorpay subscription and Razorpay Checkout opens.
- **Start date:** if the store still has trial or paid days left, `start_at` is set to the end of that time, so the owner never pays for days they already have.
- **Payments:** each `subscription.charged` webhook moves `stores.paid_until` forward to the subscription's `current_end` and saves the payment.
- **Failed renewals:** if a renewal fails (halted or cancelled), the store's status shows **expired** once `paid_until` passes. The admin panel shows a renew banner. After a **7-day grace period** the public menu shows "Menu temporarily unavailable".
- **Cash or offline payments:** use **Super admin → Manage → Extend**.

---

## 3. Cloudflare Pages

1. Push this folder to a GitHub or GitLab repository.
2. In the Cloudflare dashboard, go to **Workers & Pages → Create → Pages → Connect to Git** and select the repository.
3. Use these build settings:
   - Framework preset: **None** (or Vite)
   - Build command: `npm ci && npm run build`
   - Build output directory: `dist`
   - Environment variable `NODE_VERSION` = `22`
4. Add these environment variables for both Production and Preview:
   `VITE_PORTAL_NAME`, `VITE_SITE_URL`, `VITE_SUPABASE_URL`, `VITE_SUPABASE_ANON_KEY`, `VITE_RAZORPAY_KEY_ID`, `VITE_SUPPORT_WHATSAPP` (used by "Forgot password? Contact admin on WhatsApp")
   - **Never** add the service_role key here. The build stops with an error if a `VITE_` variable contains one.
5. Click **Deploy**.

Cloudflare may create the project as a **Worker** (with static assets) instead of a classic Pages site. Both work:
- **Worker:** `wrangler.jsonc` sets `not_found_handling: "single-page-application"`, so `/s/slug`, `/admin` and `/superadmin` all load the app. Use build command `npm run build` and deploy command `npx wrangler deploy`. Add the `VITE_*` variables under **Settings → Build → Variables and secrets**. These are build variables; runtime variables are not used by the website.
- **Pages:** Pages serves `index.html` for unknown paths automatically, because there is no `404.html`.

`public/_headers` makes hashed assets cache for a year.

`.npmrc` sets `legacy-peer-deps=true` because of an npm resolver bug with the test runner's optional peer dependencies. Keep it.

### 3.1 Custom domain
1. In **Pages project → Custom domains → Set up a custom domain**, enter `menu.yourdomain.in`.
   - If the domain's DNS is on Cloudflare, the record is created for you.
   - Otherwise, add a `CNAME menu → <project>.pages.dev` at your DNS host.
2. Set `VITE_SITE_URL=https://menu.yourdomain.in` and redeploy. QR codes use this URL.
3. Update the Supabase Auth **Site URL** and **Redirect URLs** (step 1.4) and the `ALLOWED_ORIGINS` function secret (step 2.1).

**Print QR codes only after the final domain is live.** A QR code always encodes `VITE_SITE_URL/s/<slug>`.

---

## 4. Daily operations

| Task | Where |
|---|---|
| Onboard a shop | `/superadmin → Register store`. This creates the login email (yours or auto-generated), a random password and the starter menu. Then use **Send on WhatsApp**. The password is shown only once. |
| Owner forgot password | `/superadmin → Reset password` on the store row. A new password is shown once; send it on WhatsApp. |
| Owner first login | Owner opens `/admin`, enters the email and password, then changes the password under Shop details → Change password. |
| Offline payment | `/superadmin → Manage → Extend` (+30/+365 days, choose plan) |
| Block a store | `/superadmin → Manage → Suspend`. The menu goes offline immediately. |
| Change a slug | SQL editor: `update stores set slug='new' where slug='old';` (re-print the QR code!). The login email does not change. |
| Revenue | `/superadmin → Payments` |

Plan limits are enforced in the database:
- **Basic:** 3 photos per cake, 7-day stats
- **Pro:** 5 photos per cake, stats up to 90 days, "top inquired cakes", festival offer banner on the menu

---

## 5. Local development

1. Install dependencies:
   ```bash
   npm install
   ```
2. Create your local env file, then fill in the VITE_* values:
   ```bash
   cp .env.example .env.local
   ```
3. Start the dev server:
   ```bash
   npm run dev
   ```
4. Run the unit tests (WhatsApp message format, weight and phone helpers):
   ```bash
   npm test
   ```
5. Run the RLS tests against any Postgres that has the Supabase schema:
   ```bash
   DB_URL=postgres://... npm run db:test
   ```

To test Edge Functions locally:
```bash
supabase functions serve --env-file supabase/.env
```
