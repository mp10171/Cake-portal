# સરળ ગુજરાતી માર્ગદર્શિકા (Beginner Guide)

પ્રોજેક્ટ ref: **fdocatkiudznjrccrihk**
Supabase ડેશબોર્ડ: https://supabase.com/dashboard/project/fdocatkiudznjrccrihk

> 🔒 **ખૂબ જરૂરી:** `service_role` key ક્યારેય વેબસાઇટ (Cloudflare) કે `VITE_` વાળી કોઈ સેટિંગમાં ન નાખો. Edge Functions ને તે આપમેળે મળી જાય છે.

---

## પગલું 0 — Database તૈયાર કરો (ફક્ત પહેલી વાર)

1. Supabase ડેશબોર્ડ ખોલો → ડાબી બાજુ **SQL Editor** → **New query**.
2. પ્રોજેક્ટની ફાઇલ `supabase/migrations/20261127000000_init.sql` ખોલો. આખું લખાણ copy કરીને paste કરો → **Run** દબાવો.
3. ફરી **New query** ખોલો. હવે `supabase/migrations/20261128000000_store_accounts.sql` paste કરો → **Run**.
4. (ઇચ્છા હોય તો) demo દુકાન માટે `supabase/seed.sql` પણ Run કરો.

✅ "Success. No rows returned" દેખાય તો બરાબર છે.

---

## (ક) Edge Functions deploy કરવી

### રીત 1 — તમારા કમ્પ્યુટરથી (સૌથી ભરોસાપાત્ર)

**એક વાર તૈયારી:**
1. https://nodejs.org પરથી **Node.js (LTS)** ડાઉનલોડ કરીને install કરો.
2. પ્રોજેક્ટનું ફોલ્ડર (`cake-portal`) unzip કરો.
3. એ ફોલ્ડરમાં Terminal ખોલો:
   - **Windows:** ફોલ્ડર ખોલો → ઉપર address bar માં `cmd` લખીને Enter દબાવો.
   - **Mac:** ફોલ્ડર પર right-click → **New Terminal at Folder**.

**હવે આ commands એક પછી એક ચલાવો.** દરેક command લખીને Enter દબાવો અને પૂરું થવાની રાહ જુઓ.

① Supabase માં login (browser ખુલશે, ત્યાં **Authorize** દબાવો):
```bash
npx supabase login
```

② તમારા પ્રોજેક્ટ સાથે જોડો (database password પૂછે તો Enter દબાવીને skip કરી શકો):
```bash
npx supabase link --project-ref fdocatkiudznjrccrihk
```

③ આપમેળે બનતા login email નું domain secret સેટ કરો:
```bash
npx supabase secrets set LOGIN_EMAIL_DOMAIN=cakeportal.in
```

④ દુકાન બનાવવાનું function:
```bash
npx supabase functions deploy create-store --use-api
```

⑤ Password reset નું function:
```bash
npx supabase functions deploy reset-store-password --use-api
```

⑥ (Razorpay ચાલુ કરો ત્યારે) બાકીના બે functions:
```bash
npx supabase functions deploy razorpay-create-subscription --use-api
```
```bash
npx supabase functions deploy razorpay-webhook --no-verify-jwt --use-api
```

✅ ચકાસો: ડેશબોર્ડ → **Edge Functions** માં `create-store` અને `reset-store-password` દેખાવા જોઈએ.

> `--use-api` લખવાથી Docker install કરવાની જરૂર નથી.

### રીત 2 — Claude પાસે deploy કરાવો
1. https://supabase.com/dashboard/account/tokens ખોલો → **Generate new token**.
2. જે token **`sbp_`** થી શરૂ થાય છે, તે જ Claude ના secure form માં નાખો.
3. `anon` key કે `service_role` key **નહીં** નાખતા.

---

## (ખ) તમને Super Admin બનાવવા માટે SQL

1. ડેશબોર્ડ → **Authentication** → **Users** → **Add user** → **Create new user**.
2. તમારો email અને મજબૂત password લખો. **Auto Confirm User** ✔️ કરો → **Create user**.
3. ડેશબોર્ડ → **SQL Editor** → **New query** → નીચેનું paste કરો.
4. `your-email@example.com` ની જગ્યાએ **તમારો email** લખો → **Run**:

```sql
insert into public.super_admins (user_id)
select id from auth.users where email = lower('your-email@example.com')
on conflict do nothing;

select u.email from public.super_admins s join auth.users u on u.id = s.user_id;
```

✅ નીચે તમારો email દેખાય તો તમે Super Admin બની ગયા.

---

## (ગ) જાહેર Sign-up બંધ કરવું

1. ડેશબોર્ડ → **Authentication** → **Sign In / Providers**.
2. **Allow new users to sign up** → **OFF** કરો.
3. **Confirm email** → **OFF** કરો. દુકાનના account પહેલેથી confirmed બને છે.
4. **Email** provider **ચાલુ (enabled)** જ રાખો, કારણ કે password login માટે જરૂરી છે.
5. **Phone** provider બંધ રાખો. (Mobile OTP કે Magic link login એપમાં ક્યાંય નથી — ફક્ત Email + Password.)
6. નીચે **Save** દબાવો.

હવે કોઈ જાતે account બનાવી શકશે નહીં. ફક્ત તમે (Super Admin) જ દુકાન રજીસ્ટર કરી શકશો.

---

## (ઘ) ટેસ્ટિંગ — દુકાન બનાવો અને તેમાં login કરો

**Super Admin તરીકે:**
1. તમારી વેબસાઇટ પર `/superadmin` ખોલો. ઉદાહરણ: `https://તમારી-સાઇટ.pages.dev/superadmin`
2. (ખ) માં વાપરેલા email અને password થી login કરો.
3. **Register store** દબાવો અને આ ભરો:
   - Store name: `Test Cakes`
   - Branch: `Satellite`
   - City: `Ahmedabad`
   - Owner name: તમારું નામ
   - Login email: ખાલી રાખો (આપમેળે બનશે) અથવા દુકાનદારનો સાચો email લખો
   - Owner mobile: તમારો 10 આંકડાનો નંબર
4. **Create store & login** દબાવો.
5. **"Store ready"** કાર્ડમાં Login email અને Password દેખાશે.
   - ⚠️ આ password **ફક્ત એક જ વાર** દેખાય છે.
   - **Copy details** દબાવો, અથવા **Send on WhatsApp** દબાવીને પોતાને મોકલો.
6. **Done** દબાવો.

**દુકાનદાર તરીકે (બીજી browser window માં):**
1. **Incognito/Private window** ખોલો:
   - Chrome માં: `Ctrl + Shift + N`
   - Mac માં: `Cmd + Shift + N`
2. `https://તમારી-સાઇટ.pages.dev/admin` ખોલો.
3. Copy કરેલા **Email** અને **Password** નાખો → **Log in**.
   - Password ભૂલી જાઓ તો login પેજ પર **"Forgot password? Contact admin on WhatsApp"** દબાવો.
4. Dashboard ખૂલશે. **Cakes** માં sample કેક દેખાશે. એક કેક ખોલો, ભાવ બદલો અને ફોટો ઉમેરો → **Save**.
5. **Shop details** → નીચે **Change password** થી નવો password રાખી જુઓ.
6. **View my menu** દબાવો. મોબાઇલમાં ગ્રાહકનું મેનુ ખૂલશે.

**Reset password પણ ચકાસો:**
1. પહેલી window (Super Admin) માં દુકાનની લાઇનમાં **Reset password** દબાવો.
2. નવો password દેખાશે.
3. જૂના password થી login નહીં થાય, ફક્ત નવાથી જ થશે.

---

## સમસ્યા આવે તો

| દેખાતો મેસેજ | ઉકેલ |
|---|---|
| "Only the platform super admin can do this" | પગલું (ખ) નું SQL ફરી ચલાવો. Email બરાબર લખ્યો છે ને તે ચકાસો. |
| "Email or password is incorrect" | પૂરો email લખો (દા.ત. `...@cakeportal.in`), અથવા Super Admin પાસે Reset password કરાવો. |
| Register store માં "Failed to send a request" | Edge Function deploy નથી થયું. પગલું (ક) ④ ફરી ચલાવો. |
| "Could not create login" | ડેશબોર્ડ → Authentication → Users માં એ જ email પહેલેથી છે કે નહીં તે જુઓ. ("This login email is already used" આવે તો બીજો email વાપરો.) |
