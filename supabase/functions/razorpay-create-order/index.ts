// POST { store_id, plan }  (equivalent of POST /api/create-order)
// Auth: logged-in store owner. Creates a Razorpay ORDER for one plan period (Standard Checkout).
// The amount comes from the server's plan table, never from the browser.
// Returns { order_id, amount, currency, key_id }.
import { createClient } from "npm:@supabase/supabase-js@2.119.2";
import { corsHeaders, json } from "../_shared/cors.ts";
import { PLANS, type PlanCode } from "../_shared/plans.ts";
import { razorpay, RazorpayError, razorpayKeyId } from "../_shared/razorpay.ts";

const SUPABASE_URL = Deno.env.get("SUPABASE_URL")!;
const ANON_KEY = Deno.env.get("SUPABASE_ANON_KEY")!;

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: corsHeaders(req) });
  if (req.method !== "POST") return json(req, { error: "Method not allowed" }, 405);

  try {
    const { store_id, plan } = (await req.json().catch(() => ({}))) as { store_id?: string; plan?: PlanCode };
    if (!store_id || !plan || !(plan in PLANS)) return json(req, { error: "store_id and a valid plan are required" }, 400);

    // RLS decides whether the caller manages this store
    const userClient = createClient(SUPABASE_URL, ANON_KEY, {
      global: { headers: { Authorization: req.headers.get("Authorization") ?? "" } },
      auth: { persistSession: false },
    });
    const { data: u } = await userClient.auth.getUser();
    if (!u?.user) return json(req, { error: "Not signed in" }, 401);
    const { data: store } = await userClient.from("stores").select("id, slug, name, status").eq("id", store_id).maybeSingle();
    if (!store) return json(req, { error: "Store not found" }, 404);
    if (store.status === "suspended") return json(req, { error: "Store is suspended. Contact support." }, 403);

    const amount = PLANS[plan].amountPaise;
    if (!Number.isInteger(amount) || amount < 100) return json(req, { error: "Amount must be at least 100 paise" }, 400);

    const order = await razorpay<{ id: string; amount: number; currency: string }>("orders", {
      method: "POST",
      body: {
        amount,
        currency: "INR",
        receipt: `plan_${store.slug}`.slice(0, 32) + `_${Date.now().toString(36)}`.slice(0, 8),
        notes: { purpose: "plan_payment", store_id: store.id, plan, store_slug: store.slug },
      },
    });

    return json(req, { order_id: order.id, amount: order.amount, currency: order.currency, key_id: razorpayKeyId() });
  } catch (e) {
    const status = e instanceof RazorpayError ? e.status : 500;
    console.error(e);
    return json(req, { error: (e as Error).message }, status);
  }
});
