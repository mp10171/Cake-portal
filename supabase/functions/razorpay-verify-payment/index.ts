// POST { razorpay_order_id, razorpay_payment_id, razorpay_signature }  (equivalent of POST /api/verify-payment)
// Auth: logged-in store owner. Verifies HMAC-SHA256(order_id|payment_id, KEY_SECRET); only on a match
// is the payment recorded and the plan extended. Mismatch / missing fields => 400, nothing marked paid.
import { createClient } from "npm:@supabase/supabase-js@2.119.2";
import { corsHeaders, json } from "../_shared/cors.ts";
import { processPlanPayment, RazorpayError, verifyCheckoutSignature } from "../_shared/razorpay.ts";

const SUPABASE_URL = Deno.env.get("SUPABASE_URL")!;
const ANON_KEY = Deno.env.get("SUPABASE_ANON_KEY")!;
const SERVICE_KEY = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!;

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: corsHeaders(req) });
  if (req.method !== "POST") return json(req, { error: "Method not allowed" }, 405);

  try {
    const body = (await req.json().catch(() => ({}))) as Record<string, string | undefined>;
    const orderId = body.razorpay_order_id?.trim();
    const paymentId = body.razorpay_payment_id?.trim();
    const signature = body.razorpay_signature?.trim();
    if (!orderId || !paymentId || !signature) {
      return json(req, { success: false, error: "razorpay_order_id, razorpay_payment_id and razorpay_signature are required" }, 400);
    }

    const userClient = createClient(SUPABASE_URL, ANON_KEY, {
      global: { headers: { Authorization: req.headers.get("Authorization") ?? "" } },
      auth: { persistSession: false },
    });
    const { data: u } = await userClient.auth.getUser();
    if (!u?.user) return json(req, { success: false, error: "Not signed in" }, 401);

    if (!(await verifyCheckoutSignature(orderId, paymentId, signature))) {
      return json(req, { success: false, error: "Payment verification failed (signature mismatch)" }, 400);
    }

    const db = createClient(SUPABASE_URL, SERVICE_KEY, { auth: { persistSession: false, autoRefreshToken: false } });
    const { store, plan } = await processPlanPayment(db, orderId, paymentId);
    return json(req, { success: true, plan, paid_until: (store as { paid_until?: string } | null)?.paid_until ?? null });
  } catch (e) {
    const status = e instanceof RazorpayError ? e.status : 500;
    console.error(e);
    return json(req, { success: false, error: (e as Error).message }, status);
  }
});
