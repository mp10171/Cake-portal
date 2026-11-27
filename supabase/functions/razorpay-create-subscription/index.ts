// POST { store_id, plan: "basic_monthly" | "basic_yearly" | "pro_monthly" }
// Auth: Supabase user JWT (store owner). Creates a Razorpay subscription and returns its id
// for Razorpay Checkout (UPI AutoPay + cards).
import { createClient } from "npm:@supabase/supabase-js@2.119.2";
import { corsHeaders, json } from "../_shared/cors.ts";
import { PLANS, planIdFor, type PlanCode } from "../_shared/plans.ts";

const SUPABASE_URL = Deno.env.get("SUPABASE_URL")!;
const ANON_KEY = Deno.env.get("SUPABASE_ANON_KEY")!;
const SERVICE_KEY = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!;
const KEY_ID = Deno.env.get("RAZORPAY_KEY_ID")!;
const KEY_SECRET = Deno.env.get("RAZORPAY_KEY_SECRET")!;

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: corsHeaders(req) });
  if (req.method !== "POST") return json(req, { error: "Method not allowed" }, 405);

  try {
    const { store_id, plan } = (await req.json()) as { store_id?: string; plan?: PlanCode };
    if (!store_id || !plan || !(plan in PLANS)) return json(req, { error: "store_id and a valid plan are required" }, 400);

    // Who is calling? Use their JWT so RLS decides whether they can manage this store.
    const userClient = createClient(SUPABASE_URL, ANON_KEY, {
      global: { headers: { Authorization: req.headers.get("Authorization") ?? "" } },
      auth: { persistSession: false },
    });
    const { data: userData, error: userErr } = await userClient.auth.getUser();
    if (userErr || !userData.user) return json(req, { error: "Not signed in" }, 401);

    const { data: store, error: storeErr } = await userClient
      .from("stores")
      .select("id, name, branch, paid_until, status, owner_email, owner_phone")
      .eq("id", store_id)
      .maybeSingle();
    if (storeErr || !store) return json(req, { error: "Store not found" }, 404);
    if (store.status === "suspended") return json(req, { error: "Store is suspended. Contact support." }, 403);

    // If the store still has paid/trial time left, start billing when it ends.
    const paidUntil = new Date(store.paid_until).getTime();
    const startAt = paidUntil > Date.now() + 15 * 60 * 1000 ? Math.floor(paidUntil / 1000) : undefined;

    const rzRes = await fetch("https://api.razorpay.com/v1/subscriptions", {
      method: "POST",
      headers: {
        Authorization: "Basic " + btoa(`${KEY_ID}:${KEY_SECRET}`),
        "Content-Type": "application/json",
      },
      body: JSON.stringify({
        plan_id: planIdFor(plan),
        total_count: PLANS[plan].totalCount,
        quantity: 1,
        customer_notify: 1,
        ...(startAt ? { start_at: startAt } : {}),
        notes: { store_id: store.id, plan, store_name: `${store.name}${store.branch ? " – " + store.branch : ""}` },
      }),
    });
    const rz = await rzRes.json();
    if (!rzRes.ok) {
      console.error("Razorpay error", rz);
      return json(req, { error: rz?.error?.description ?? "Could not create subscription" }, 502);
    }

    const admin = createClient(SUPABASE_URL, SERVICE_KEY, { auth: { persistSession: false } });
    const { error: insErr } = await admin.from("subscriptions").insert({
      store_id: store.id,
      razorpay_subscription_id: rz.id,
      razorpay_plan_id: rz.plan_id,
      plan,
      status: rz.status,
      short_url: rz.short_url ?? null,
    });
    if (insErr) console.error("subscriptions insert failed", insErr);

    return json(req, {
      subscription_id: rz.id,
      key_id: KEY_ID,
      short_url: rz.short_url,
      prefill: { email: store.owner_email ?? undefined, contact: store.owner_phone ?? undefined },
    });
  } catch (e) {
    console.error(e);
    return json(req, { error: (e as Error).message }, 500);
  }
});
