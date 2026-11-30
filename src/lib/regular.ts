import { deliveryLine, locationLine, type CustomerLocation, type DeliveryPick } from "./delivery";
import { formatDate, formatINR } from "./format";

/** One size option of a regular cake, e.g. { label: "1 kg", grams: 1000, price: 480 } */
export interface CakeSize { label: string; grams?: number | null; price: number }

export const SIZE_PRESETS: { label: string; grams: number }[] = [
  { label: "250 g", grams: 250 }, { label: "500 g", grams: 500 }, { label: "750 g", grams: 750 },
  { label: "1 kg", grams: 1000 }, { label: "1.5 kg", grams: 1500 }, { label: "2 kg", grams: 2000 },
  { label: "2.5 kg", grams: 2500 }, { label: "3 kg", grams: 3000 }, { label: "4 kg", grams: 4000 }, { label: "5 kg", grams: 5000 },
];
export const COMMON_SIZES = ["500 g", "1 kg", "1.5 kg", "2 kg"];

/** Grams from a label like "500 g", "1.5 kg", "1kg" (null if unknown, e.g. "Pastry box"). */
export function gramsOf(label: string): number | null {
  const m = label.trim().toLowerCase().replace(",", ".").match(/^(\d+(?:\.\d+)?)\s*(kg|g|gm|gms|grams?)\b/);
  if (!m) return null;
  const n = Number(m[1]);
  return m[2] === "kg" ? Math.round(n * 1000) : Math.round(n);
}

/** Small to large; sizes without a weight go last in their original order. */
export function sortSizes(sizes: CakeSize[]): CakeSize[] {
  return sizes.map((s, i) => ({ s, i, g: s.grams ?? gramsOf(s.label) }))
    .sort((a, b) => (a.g ?? Infinity) - (b.g ?? Infinity) || a.i - b.i).map((x) => x.s);
}

export const priceRange = (sizes: CakeSize[]) => {
  const p = sizes.map((s) => s.price);
  return { min: Math.min(...p), max: Math.max(...p) };
};

interface StoreLike { name: string; branch?: string | null }

export function regularOrderText(store: StoreLike, o: {
  name: string; flavour?: string | null; size: CakeSize; qty: number; message?: string;
  mode?: "pickup" | "delivery"; address?: string; date?: string; time?: string; customer?: string; cakeLink?: string;
  delivery?: DeliveryPick | null;
  location?: CustomerLocation | null;
}): string {
  const cakes = o.size.price * o.qty;
  const charge = o.mode === "delivery" ? o.delivery?.charge ?? null : null;
  const shop = store.branch ? `${store.name} (${store.branch})` : store.name;
  const when = [o.date ? formatDate(o.date) : "", o.time ?? ""].filter(Boolean).join(", ") || "-";
  return [
    `*Regular cake order – ${shop}*`,
    `Cake: ${o.name}${o.flavour ? ` (${o.flavour})` : ""}`,
    `Size: ${o.size.label} – ${formatINR(o.size.price)}`,
    `Quantity: ${o.qty}${o.qty > 1 ? ` → ${formatINR(o.size.price * o.qty)}` : ""}`,
    `Message on cake: ${o.message?.trim() || "-"}`,
    o.mode === "delivery" ? deliveryLine(o.delivery ?? null, o.address || "-") : `Pickup from shop`,
    ...(o.mode === "delivery" ? locationLine(o.location) : []),
    ...(charge != null ? [`*Total with delivery: ${formatINR(cakes + charge)}*`] : []),
    `${o.mode === "delivery" ? "Delivery" : "Pickup"} on: ${when}`,
    `Name: ${o.customer?.trim() || "-"}`,
    ...(o.cakeLink ? [`Cake photo: ${o.cakeLink}`] : []),
  ].join("\n");
}
