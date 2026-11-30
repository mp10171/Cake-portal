import { formatINR } from "./format";

/** One distance band: up to `km` from the shop costs `price` (₹, minimum 100). */
export interface DeliveryRate { km: number; price: number }

export const MIN_DELIVERY_CHARGE = 100;
export const DEFAULT_DELIVERY_RATES: DeliveryRate[] = [
  { km: 3, price: 100 },
  { km: 6, price: 150 },
  { km: 10, price: 200 },
];

/** Valid bands only, sorted by distance (what the database accepts). */
export function cleanRates(rates: DeliveryRate[] | null | undefined): DeliveryRate[] {
  return (rates ?? [])
    .filter((r) => Number.isFinite(r.km) && r.km > 0 && Number.isFinite(r.price))
    .sort((a, b) => a.km - b.km);
}

/** "0–3 km" / "3–6 km" for band i. */
export function rangeLabel(rates: DeliveryRate[], i: number): string {
  const from = i === 0 ? 0 : rates[i - 1].km;
  return `${from}–${rates[i].km} km`;
}

/** Problem with the owner's bands, or null when they are fine. */
export function ratesError(rates: DeliveryRate[]): string | null {
  if (!rates.length) return "Add at least one distance range";
  if (rates.length > 8) return "Up to 8 distance ranges";
  let prev = 0;
  for (const r of rates) {
    if (!(r.km > prev)) return "Each range must be farther than the one before it (e.g. 3 km, 6 km, 10 km)";
    if (r.km > 100) return "Maximum distance is 100 km";
    if (!(r.price >= MIN_DELIVERY_CHARGE)) return `Minimum delivery charge is ${formatINR(MIN_DELIVERY_CHARGE)}`;
    if (r.price > 10000) return "Delivery charge looks too high";
    prev = r.km;
  }
  return null;
}

/** Short summary for the menu: "Delivery ₹100–₹200 (up to 10 km)". */
export function ratesSummary(rates: DeliveryRate[] | null | undefined): string | null {
  const r = cleanRates(rates);
  if (!r.length) return null;
  const lo = Math.min(...r.map((x) => x.price));
  const hi = Math.max(...r.map((x) => x.price));
  return `Delivery ${lo === hi ? formatINR(lo) : `${formatINR(lo)}–${formatINR(hi)}`} (up to ${r[r.length - 1].km} km)`;
}

/** Customer's choice: index into the rates, "far" (beyond the last range) or "" (not chosen). */
export type DistanceChoice = string;

export interface DeliveryPick { label: string; charge: number | null }

/** Resolve the customer's distance choice into a label + charge (null = shop will tell). */
export function pickDelivery(rates: DeliveryRate[] | null | undefined, choice: DistanceChoice): DeliveryPick | null {
  const r = cleanRates(rates);
  if (!r.length) return null;
  if (choice === "far") return { label: `more than ${r[r.length - 1].km} km`, charge: null };
  const i = Number(choice);
  if (choice === "" || !Number.isInteger(i) || !r[i]) return { label: "distance not given", charge: null };
  return { label: rangeLabel(r, i), charge: r[i].price };
}

/** WhatsApp line for home delivery, e.g. "Home delivery (3–6 km) – ₹150: B-12, Shivalik". */
export function deliveryLine(pick: DeliveryPick | null, address?: string): string {
  const addr = address?.trim() ? `: ${address.trim()}` : "";
  if (!pick) return `Home delivery${addr}`;
  const charge = pick.charge != null ? ` – ${formatINR(pick.charge)}` : " – please tell delivery charge";
  return `Home delivery (${pick.label})${charge}${addr}`;
}

/** Customer's location for home delivery (from the phone's GPS). */
export interface CustomerLocation { lat: number; lng: number; accuracy?: number }

/** Google Maps link the delivery person can open — works in WhatsApp on any phone. */
export function mapsLink(l: CustomerLocation): string {
  return `https://maps.google.com/?q=${l.lat.toFixed(6)},${l.lng.toFixed(6)}`;
}

export function locationLine(l: CustomerLocation | null | undefined): string[] {
  return l ? [`📍 My location: ${mapsLink(l)}`] : [];
}
