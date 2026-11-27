// Plan catalogue. Amounts are for display only — Razorpay plans are the source of truth.
export type PlanCode = "basic_monthly" | "basic_yearly" | "pro_monthly";

export const PLANS: Record<PlanCode, { env: string; totalCount: number; label: string }> = {
  basic_monthly: { env: "RAZORPAY_PLAN_BASIC_MONTHLY", totalCount: 120, label: "Basic ₹499/month" },
  basic_yearly: { env: "RAZORPAY_PLAN_BASIC_YEARLY", totalCount: 10, label: "Basic ₹4,999/year" },
  pro_monthly: { env: "RAZORPAY_PLAN_PRO_MONTHLY", totalCount: 120, label: "Pro ₹999/month" },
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
