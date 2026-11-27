const inr = new Intl.NumberFormat("en-IN", { maximumFractionDigits: 0 });

export function formatINR(n: number): string {
  return "₹" + inr.format(Math.round(n));
}

export function formatKg(n: number): string {
  return Number.isInteger(n) ? String(n) : n.toFixed(1);
}

/** 2026-11-28 → "Sat, 28 Nov 2026" (stable, locale-independent output) */
export function formatDate(iso: string): string {
  if (!iso) return "";
  const [y, m, d] = iso.split("-").map(Number);
  if (!y || !m || !d) return iso;
  const dt = new Date(Date.UTC(y, m - 1, d));
  const days = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];
  const months = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
  return `${days[dt.getUTCDay()]}, ${d} ${months[m - 1]} ${y}`;
}

export function todayISO(): string {
  const d = new Date();
  return new Date(d.getTime() - d.getTimezoneOffset() * 60000).toISOString().slice(0, 10);
}

export function formatDateTime(iso?: string | null): string {
  if (!iso) return "—";
  return new Date(iso).toLocaleString("en-IN", { day: "numeric", month: "short", year: "numeric", hour: "numeric", minute: "2-digit" });
}

export function formatShortDate(iso?: string | null): string {
  if (!iso) return "—";
  return new Date(iso).toLocaleDateString("en-IN", { day: "numeric", month: "short", year: "numeric" });
}

/** Weight stepper rules: steps of 0.5 kg, never below the minimum. */
export function clampWeight(kg: number, min: number): number {
  const stepped = Math.round(kg * 2) / 2;
  return Math.min(50, Math.max(min, stepped));
}

export function estimateTotal(pricePerKg: number, kg: number): number {
  return Math.round(pricePerKg * kg);
}

export function digitsOnly(s: string): string {
  return s.replace(/\D/g, "");
}

/** Normalise an Indian mobile to 91XXXXXXXXXX (or return digits as-is if not 10/11/12 digits). */
export function normalizeIndianPhone(s: string): string {
  const d = digitsOnly(s);
  if (d.length === 10) return "91" + d;
  if (d.length === 11 && d.startsWith("0")) return "91" + d.slice(1);
  return d;
}

export function slugify(s: string): string {
  return s.toLowerCase().normalize("NFKD").replace(/[^a-z0-9]+/g, "-").replace(/^-+|-+$/g, "").slice(0, 50);
}
