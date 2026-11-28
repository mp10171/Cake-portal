// Razorpay webhook → updates subscriptions, payments and the store's paid_until/status.
// Configure in Razorpay Dashboard → Settings → Webhooks with events:
//   subscription.authenticated, subscription.activated, subscription.charged,
//   subscription.pending, subscription.halted, subscription.cancelled,
//   subscription.completed, subscription.updated, payment.failed,
//   payment.captured, order.paid (one-time plan payments)
import { createClient } from "npm:@supabase/supabase-js@2.119.2";
import { planCodeForId } from "../_shared/plans.ts";
import { processPlanPayment } from "../_shared/razorpay.ts";

const SUPABASE_URL = Deno.env.get("SUPABASE_URL")!;
const SERVICE_KEY = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!;
const WEBHOOK_SECRET = Deno.env.get("RAZORPAY_WEBHOOK_SECRET")!;

const db = createClient(SUPABASE_URL, SERVICE_KEY, { auth: { persistSession: false } });

async function hmacHex(secret: string, body: string): Promise<string> {
  const key = await crypto.subtle.importKey(
    "raw", new TextEncoder().encode(secret), { name: "HMAC", hash: "SHA-256" }, false, ["sign"],
  );
  const sig = await crypto.subtle.sign("HMAC", key, new TextEncoder().encode(body));
  return [...new Uint8Array(sig)].map((b) => b.toString(16).padStart(2, "0")).join("");
}

function safeEqual(a: string, b: string): boolean {
  if (a.length !== b.length) return false;
  let r = 0;
  for (let i = 0; i < a.length; i++) r |= a.charCodeAt(i) ^ b.charCodeAt(i);
  return r === 0;
}

const ts = (unix?: number | null) => (unix ? new Date(unix * 1000).toISOString() : null);

Deno.serve(async (req) => {
  if (req.method !== "POST") return new Response("Method not allowed", { status: 405 });

  const raw = await req.text();
  const signature = req.headers.get("x-razorpay-signature") ?? "";
  if (!safeEqual(await hmacHex(WEBHOOK_SECRET, raw), signature)) {
    return new Response("Invalid signature", { status: 401 });
  }

  const payload = JSON.parse(raw);
  const event: string = payload.event;
  const eventId = req.headers.get("x-razorpay-event-id") ?? `${event}:${payload.created_at}`;

  // Idempotency: Razorpay retries deliveries
  const { error: dupErr } = await db.from("webhook_events").insert({ event_id: eventId, event });
  if (dupErr) {
    if (dupErr.code === "23505") return new Response("duplicate", { status: 200 });
    console.error(dupErr);
    return new Response("db error", { status: 500 });
  }

  try {
    const sub = payload.payload?.subscription?.entity;
    const pay = payload.payload?.payment?.entity;

    let storeId: string | null = sub?.notes?.store_id ?? pay?.notes?.store_id ?? null;
    let subRowId: string | null = null;

    if (sub) {
      const plan = planCodeForId(sub.plan_id) ?? sub.notes?.plan ?? null;
      const { data: existing } = await db
        .from("subscriptions").select("id, store_id").eq("razorpay_subscription_id", sub.id).maybeSingle();
      storeId = storeId ?? existing?.store_id ?? null;

      if (existing) {
        subRowId = existing.id;
        await db.from("subscriptions").update({
          status: sub.status,
          current_start: ts(sub.current_start),
          current_end: ts(sub.current_end),
          ...(plan ? { plan } : {}),
        }).eq("id", existing.id);
      } else if (storeId && plan) {
        const { data: ins } = await db.from("subscriptions").insert({
          store_id: storeId, razorpay_subscription_id: sub.id, razorpay_plan_id: sub.plan_id, plan,
          status: sub.status, current_start: ts(sub.current_start), current_end: ts(sub.current_end),
          short_url: sub.short_url ?? null,
        }).select("id").single();
        subRowId = ins?.id ?? null;
      }

      // A successful charge (or activation with a paid period) extends the store.
      if (storeId && (event === "subscription.charged" || event === "subscription.activated") && sub.current_end) {
        const { data: store } = await db.from("stores").select("paid_until, status").eq("id", storeId).single();
        const newUntil = new Date(Math.max(new Date(store!.paid_until).getTime(), sub.current_end * 1000));
        await db.from("stores").update({
          paid_until: newUntil.toISOString(),
          status: store!.status === "suspended" ? "suspended" : "active",
          ...(plan ? { plan } : {}),
        }).eq("id", storeId);
      }
      // halted / cancelled / completed: nothing to do — the store simply expires at paid_until
      // and the menu goes offline after the 7-day grace period.
    }

    // One-time plan payment (Standard Checkout order): same idempotent path as verify-payment
    if (!sub && pay?.order_id && (event === "payment.captured" || event === "order.paid")) {
      try {
        await processPlanPayment(db, pay.order_id, pay.id);
        return new Response("ok", { status: 200 });
      } catch (e) {
        if ((e as Error).message !== "This order is not a plan payment") throw e;
      }
    }

    if (pay && storeId) {
      await db.from("payments").upsert({
        store_id: storeId,
        subscription_id: subRowId,
        razorpay_payment_id: pay.id,
        razorpay_subscription_id: sub?.id ?? pay.subscription_id ?? null,
        amount_paise: pay.amount,
        currency: pay.currency ?? "INR",
        status: pay.status,
        method: pay.method ?? null,
        paid_at: ts(pay.created_at) ?? new Date().toISOString(),
        raw: pay,
      }, { onConflict: "razorpay_payment_id" });
    }

    return new Response("ok", { status: 200 });
  } catch (e) {
    console.error("webhook processing failed", e);
    // Let Razorpay retry
    await db.from("webhook_events").delete().eq("event_id", eventId);
    return new Response("error", { status: 500 });
  }
});
