// POST (super admin only) { name, branch?, city?, owner_name, owner_email?, owner_mobile, owner_whatsapp?, plan, trial_days, all_eggless? }
// Creates: auth user with supabase.auth.admin.createUser (email + random password, email_confirm: true),
// store row (status "trial"), store_members link. Returns the login email and password ONCE.
// If owner_email is empty, a login email "<slug>@LOGIN_EMAIL_DOMAIN" is generated.
import { corsHeaders, json } from "../_shared/cors.ts";
import { generatePassword, HttpError, loginIdFor, normalizeIndianPhone, requireSuperAdmin, slugify } from "../_shared/superadmin.ts";

const PLANS = ["basic_monthly", "basic_yearly", "pro_monthly"];

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: corsHeaders(req) });
  if (req.method !== "POST") return json(req, { error: "Method not allowed" }, 405);

  let createdUserId: string | null = null;
  let createdStoreId: string | null = null;
  let adminRef: Awaited<ReturnType<typeof requireSuperAdmin>>["admin"] | null = null;

  try {
    const { admin } = await requireSuperAdmin(req);
    adminRef = admin;
    const body = await req.json().catch(() => ({}));

    const name = String(body.name ?? "").trim();
    const branch = String(body.branch ?? "").trim() || null;
    const city = String(body.city ?? "").trim() || null;
    const ownerName = String(body.owner_name ?? "").trim() || null;
    const ownerMobile = normalizeIndianPhone(body.owner_mobile);
    const ownerWhatsapp = normalizeIndianPhone(body.owner_whatsapp) ?? ownerMobile;
    const plan = PLANS.includes(body.plan) ? body.plan : "basic_monthly";
    const trialDays = Math.max(0, Math.min(90, Math.floor(Number(body.trial_days ?? 14)) || 0));
    const ownerEmail = String(body.owner_email ?? "").trim().toLowerCase() || null;
    const allEggless = body.all_eggless !== false; // default: 100% eggless shop
    if (ownerEmail && (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(ownerEmail) || ownerEmail.length > 254)) throw new HttpError(400, "Enter a valid login email");

    if (!name || name.length > 80) throw new HttpError(400, "Store name is required (max 80 characters)");
    if (!ownerMobile || !/^91[6-9]\d{9}$/.test(ownerMobile)) throw new HttpError(400, "Enter a valid 10-digit Indian mobile number");
    if (ownerWhatsapp && !/^[1-9]\d{9,14}$/.test(ownerWhatsapp)) throw new HttpError(400, "Enter a valid WhatsApp number");

    // Unique slug: "sweet-corner-satellite", then "-2", "-3", ...
    let base = slugify([name, branch].filter(Boolean).join(" "));
    if (base.length < 3) base = `store-${base || "x"}`.slice(0, 44);
    let slug = base;
    for (let i = 2; ; i++) {
      const { data: taken } = await admin.from("stores").select("id").eq("slug", slug).maybeSingle();
      if (!taken) break;
      if (i > 50) throw new HttpError(409, "Could not find a free store ID, try a different name");
      slug = `${base}-${i}`;
    }

    const loginId = ownerEmail ?? loginIdFor(slug);
    const password = generatePassword(10);

    const { data: created, error: userErr } = await admin.auth.admin.createUser({
      email: loginId,
      password,
      email_confirm: true,
      user_metadata: { role: "store_owner", store_slug: slug, owner_name: ownerName },
    });
    if (userErr || !created.user) {
      const msg = userErr?.message ?? "Could not create login";
      throw new HttpError(400, /already been registered|already exists/i.test(msg) ? "This login email is already used by another account" : msg);
    }
    createdUserId = created.user.id;

    const paidUntil = new Date(Date.now() + trialDays * 86400000).toISOString();
    const { data: store, error: storeErr } = await admin.from("stores").insert({
      slug, name, branch, city,
      owner_name: ownerName,
      owner_phone: ownerMobile,
      owner_whatsapp: ownerWhatsapp,
      owner_email: loginId,
      whatsapp: ownerWhatsapp, // customer inquiries go here until the owner changes it
      all_eggless: allEggless,
      status: "trial",
      plan,
      trial_ends_at: paidUntil,
      paid_until: paidUntil,
    }).select("id, slug, name, branch, city, owner_name, owner_whatsapp, owner_phone, plan, status, paid_until").single();
    if (storeErr || !store) throw new HttpError(400, storeErr?.message ?? "Could not create store");
    createdStoreId = store.id;

    const { error: memberErr } = await admin.from("store_members").insert({ store_id: store.id, user_id: createdUserId, role: "owner" });
    if (memberErr) throw new HttpError(500, "Could not link login to store");

    return json(req, { store, login_id: loginId, password });
  } catch (e) {
    // Roll back partial work so a retry starts clean
    if (adminRef) {
      if (createdStoreId) await adminRef.from("stores").delete().eq("id", createdStoreId);
      if (createdUserId) await adminRef.auth.admin.deleteUser(createdUserId);
    }
    const status = e instanceof HttpError ? e.status : 500;
    if (status === 500) console.error(e);
    return json(req, { error: (e as Error).message }, status);
  }
});
