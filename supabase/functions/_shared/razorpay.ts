// Razorpay REST helpers (Orders / Payments API) + one-time plan payment processing.
// KEY_SECRET is read from Edge Function secrets and never leaves the server.
import type { SupabaseClient } from "npm:@supabase/supabase-js@2.119.2";
import { PLANS, type PlanCode } from "./plans.ts";

const KEY_ID = Deno.env.get("RAZORPAY_KEY_ID") ?? "";
const KEY_SECRET = Deno.env.get("RAZORPAY_KEY_SECRET") ?? "";

export class RazorpayError extends Error {
  constructor(public status: number, message: string) { super(message); }
}

export const razorpayKeyId = () => KEY_ID;

export async function razorpay<T>(path: string, init: { method?: string; body?: unknown } = {}): Promise<T> {
  if (!KEY_ID || !KEY_SECRET) throw new RazorpayError(500, "Razorpay keys are not configured on the server");
  const res = await fetch(`https://api.razorpay.com/v1/${path}`, {
    method: init.method ?? "GET",
    headers: { Authorization: "Basic " + btoa(`${KEY_ID}:${KEY_SECRET}`), "Content-Type": "application/json" },
    body: init.body ? JSON.stringify(init.body) : undefined,
  });
  const data = await res.json().catch(() => ({}));
  if (res.status === 401) throw new RazorpayError(401, "Razorpay authentication failed — check the key ID / secret");
  if (!res.ok) throw new RazorpayError(500, data?.error?.description ?? `Razorpay error (${res.status})`);
  return data as T;
}

export async function hmacSha256Hex(secret: string, message: string): Promise<string> {
  const key = await crypto.subtle.importKey("raw", new TextEncoder().encode(secret), { name: "HMAC", hash: "SHA-256" }, false, ["sign"]);
  const sig = await crypto.subtle.sign("HMAC", key, new TextEncoder().encode(message));
  return [...new Uint8Array(sig)].map((b) => b.toString(16).padStart(2, "0")).join("");
}

export function timingSafeEqual(a: string, b: string): boolean {
  if (a.length !== b.length) return false;
  let r = 0;
  for (let i = 0; i < a.length; i++) r |= a.charCodeAt(i) ^ b.charCodeAt(i);
  return r === 0;
}

/** Standard Checkout signature: HMAC-SHA256(order_id + "|" + payment_id, KEY_SECRET) */
export async function verifyCheckoutSignature(orderId: string, paymentId: string, signature: string): Promise<boolean> {
  if (!KEY_SECRET) throw new RazorpayError(500, "Razorpay keys are not configured on the server");
  return timingSafeEqual(await hmacSha256Hex(KEY_SECRET, `${orderId}|${paymentId}`), signature);
}

interface RzOrder { id: string; amount: number; currency: string; status: string; notes?: Record<string, string> }
interface RzPayment { id: string; order_id: string; amount: number; currency: string; status: string; method?: string; created_at?: number }

/**
 * Record a one-time plan payment and extend the store — idempotent.
 * Reads store/plan from the ORDER notes on Razorpay (never from the browser) and checks the amount.
 */
export async function processPlanPayment(db: SupabaseClient, orderId: string, paymentId: string) {
  const order = await razorpay<RzOrder>(`orders/${orderId}`);
  const storeId = order.notes?.store_id;
  const plan = order.notes?.plan as PlanCode | undefined;
  if (order.notes?.purpose !== "plan_payment" || !storeId || !plan || !(plan in PLANS)) {
    throw new RazorpayError(400, "This order is not a plan payment");
  }

  let payment = await razorpay<RzPayment>(`payments/${paymentId}`);
  if (payment.order_id !== orderId) throw new RazorpayError(400, "Payment does not belong to this order");
  if (payment.amount !== order.amount || order.amount !== PLANS[plan].amountPaise) throw new RazorpayError(400, "Amount mismatch");
  if (payment.status === "authorized") {
    // Accounts without auto-capture: capture now so the money is actually collected
    payment = await razorpay<RzPayment>(`payments/${paymentId}/capture`, { method: "POST", body: { amount: payment.amount, currency: payment.currency } });
  }

  await db.from("payments").upsert({
    store_id: storeId,
    razorpay_payment_id: payment.id,
    razorpay_order_id: orderId,
    amount_paise: payment.amount,
    currency: payment.currency,
    status: payment.status,
    method: payment.method ?? null,
    plan,
    paid_at: payment.created_at ? new Date(payment.created_at * 1000).toISOString() : new Date().toISOString(),
  }, { onConflict: "razorpay_payment_id" });

  if (payment.status !== "captured") throw new RazorpayError(400, `Payment is ${payment.status}, not captured`);

  const { data: store, error } = await db.rpc("apply_plan_payment", {
    p_payment_id: payment.id, p_store: storeId, p_plan: plan, p_days: PLANS[plan].days,
  });
  if (error) throw new RazorpayError(500, "Could not update the plan");
  return { store, plan, payment };
}
