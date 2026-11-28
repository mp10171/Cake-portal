// Plan catalogue. For AutoPay the Razorpay plans hold the price; for one-time orders amountPaise below is used.
export type PlanCode = "basic_monthly" | "basic_yearly" | "pro_monthly";

// amountPaise/days are used by one-time Standard Checkout payments — the server is the source of truth.
export const PLANS: Record<PlanCode, { env: string; totalCount: number; label: string; amountPaise: number; days: number }> = {
  basic_monthly: { env: "RAZORPAY_PLAN_BASIC_MONTHLY", totalCount: 120, label: "Basic ₹499/month", amountPaise: 49900, days: 30 },
  basic_yearly: { env: "RAZORPAY_PLAN_BASIC_YEARLY", totalCount: 10, label: "Basic ₹4,999/year", amountPaise: 499900, days: 365 },
  pro_monthly: { env: "RAZORPAY_PLAN_PRO_MONTHLY", totalCount: 120, label: "Pro ₹999/month", amountPaise: 99900, days: 30 },
};

export function planIdFor(code: PlanCode): string {
  const id = Deno.env.get(PLANS[code].env);
  if (!id) throw new Error(`Missing secret ${PLANS[code].env}`);
  return id;
}

export function planCodeForId(planId: string): PlanCode | null {
  for (const code of Object.keys(PLANS) as PlanCode[]) {
    if (Deno.env.get(PLANS[code].env) === planId) return code;
  }
  return null;
}
