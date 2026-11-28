const env = import.meta.env;

export const PORTAL_NAME: string = env.VITE_PORTAL_NAME || "Cake Portal";
const configuredSite = (env.VITE_SITE_URL || "").trim();
/**
 * Public site URL used for menu links and QR codes.
 * In `npm run dev`, or when VITE_SITE_URL is missing/still the example placeholder, use the current address.
 */
export const SITE_URL: string = (
  !env.DEV && configuredSite && !/example\.(in|com)/i.test(configuredSite)
    ? configuredSite
    : typeof location !== "undefined" ? location.origin : configuredSite
).replace(/\/$/, "");
export const SUPABASE_URL: string = (env.VITE_SUPABASE_URL || "").replace(/\/$/, "");
export const SUPABASE_ANON_KEY: string = env.VITE_SUPABASE_ANON_KEY || "";
export const RAZORPAY_KEY_ID: string = env.VITE_RAZORPAY_KEY_ID || "";
/** Show the "AutoPay" (Razorpay Subscriptions) option — needs plan IDs configured on the server. */
export const RAZORPAY_AUTOPAY: boolean = env.VITE_RAZORPAY_AUTOPAY === "true";
export const SUPPORT_WHATSAPP: string = env.VITE_SUPPORT_WHATSAPP || "";
export const MEDIA_BUCKET = "store-media";

export const GRACE_DAYS = 7;

export const PLANS = {
  basic_monthly: { label: "Basic", amount: 499, days: 30, price: "₹499", per: "month", photos: 3, features: ["Unlimited cakes & categories", "3 photos per cake", "QR code + A5 table standee", "WhatsApp inquiries", "7-day stats"] },
  basic_yearly: { label: "Basic yearly", amount: 4999, days: 365, price: "₹4,999", per: "year", photos: 3, features: ["Everything in Basic", "2 months free", "One payment a year"] },
  pro_monthly: { label: "Pro", amount: 999, days: 30, price: "₹999", per: "month", photos: 5, features: ["Everything in Basic", "5 photos per cake", "Festival offer banner", "Analytics up to 90 days", "Top inquired cakes"] },
} as const;
export type PlanCode = keyof typeof PLANS;

export function mediaUrl(path?: string | null): string | undefined {
  if (!path) return undefined;
  return `${SUPABASE_URL}/storage/v1/object/public/${MEDIA_BUCKET}/${path.split("/").map(encodeURIComponent).join("/")}`;
}

export function storeUrl(slug: string): string {
  return `${SITE_URL}/s/${slug}`;
}

/** Shareable cake link — shows the cake photo as a preview in WhatsApp. */
export function cakeUrl(slug: string, cakeId: string): string {
  return `${SITE_URL}/s/${slug}/c/${cakeId}`;
}
