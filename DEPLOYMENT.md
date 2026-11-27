# Deployment guide

The stack is a Vite + React static site on **Cloudflare Pages**, with **Supabase** for Postgres, Auth and Storage. Two **Supabase Edge Functions** handle Razorpay.
Allow about 45 minutes for the first setup.

```
Customer phone ──► Cloudflare Pages (static SPA)  ──► Supabase REST / RPC (get_public_menu, log_*)
Store admin    ──► same SPA (/admin, /superadmin) ──► Supabase Auth (OTP) + REST + Storage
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

### 1.4 Auth: phone OTP and email OTP
In **Authentication → Providers**:

**Email**
- Enable it and keep "Confirm email" on.
- In **Authentication → Email Templates → Magic Link**, make sure the template includes `{{ .Token }}` so owners get a 6-digit code. For example:
  `Your login code is {{ .Token }}`
- For production, set up **custom SMTP** under **Project settings → Auth → SMTP**. The built-in mailer is heavily rate-limited.

**Phone**
- Enable it and choose an SMS provider: Twilio, MessageBird, Vonage or Textlocal.
- For India, you must use **DLT-registered** sender IDs and templates with your provider. Use an OTP template such as:
  `Your {{ .Code }} is the login code for <your portal name>`
- If you only want email login at first, leave Phone disabled. Store owners can still log in with email.

Then in **Authentication → URL Configuration**:
- set **Site URL** to `https://menu.yourdomain.in`
- add `https://menu.yourdomain.in/admin` and `http://localhost:5173/admin` to the **Redirect URLs**

### 1.5 Make yourself super admin
1. Open `https://<your-site>/superadmin` once and log in with your email OTP. This creates your auth user.
2. Run this in the SQL editor:
   ```sql
   insert into public.super_admins (user_id)
   select id from auth.users where email = 'you@yourdomain.in';
   ```
3. Reload `/superadmin`.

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

### 2.1 Deploy the Edge Functions
1. Copy the env template:
   ```bash
   cp .env.example supabase/.env
   ```
2. Edit `supabase/.env` and keep only the RAZORPAY_* and ALLOWED_ORIGINS lines, with real values.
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
   `VITE_PORTAL_NAME`, `VITE_SITE_URL`, `VITE_SUPABASE_URL`, `VITE_SUPABASE_ANON_KEY`, `VITE_RAZORPAY_KEY_ID`, `VITE_SUPPORT_WHATSAPP`
5. Click **Deploy**.

`public/_redirects` sends every path (`/s/slug`, `/admin`, …) to the SPA. `public/_headers` makes hashed assets cache for a year.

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
| Onboard a shop | `/superadmin → Create store` (slug, owner mobile/email, plan, trial days). The shop starts with template categories and sample cakes. |
| Owner first login | Owner opens `/admin` and logs in with the same mobile or email. `claim_store()` links them automatically. One owner can have several branches. |
| Offline payment | `/superadmin → Manage → Extend` (+30/+365 days, choose plan) |
| Block a store | `/superadmin → Manage → Suspend`. The menu goes offline immediately. |
| Change a slug or owner | SQL editor: `update stores set slug='new' where slug='old';` (re-print the QR code!) |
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
