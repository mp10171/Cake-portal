import { formatDate, formatINR, formatKg, estimateTotal } from "./format";
import type { BasketItem } from "./basket";

interface StoreLike { name: string; branch?: string | null; whatsapp?: string | null }
interface CakeLike { name: string; flavour?: string | null; is_eggless: boolean; price_per_kg: number }

function storeTitle(store: StoreLike): string {
  return store.branch ? `${store.name} (${store.branch})` : store.name;
}

export function cakeInquiryText(
  store: StoreLike,
  cake: CakeLike,
  opts: { kg: number; message?: string; neededOn?: string; name?: string; cakeLink?: string; extra?: string[] },
): string {
  const egg = cake.is_eggless ? "Eggless" : "With egg";
  const details = cake.flavour ? `${cake.flavour}, ${egg}` : egg;
  const total = estimateTotal(cake.price_per_kg, opts.kg);
  return [
    `*Cake inquiry – ${storeTitle(store)}*`,
    `Cake: ${cake.name} (${details})`,
    `Weight: ${formatKg(opts.kg)} kg`,
    `Price: ${formatINR(cake.price_per_kg)}/kg → approx ${formatINR(total)}`,
    `Message on cake: ${opts.message?.trim() || "-"}`,
    `Needed on: ${opts.neededOn ? formatDate(opts.neededOn) : "-"}`,
    `Name: ${opts.name?.trim() || "-"}`,
    ...(opts.extra ?? []),
    ...(opts.cakeLink ? [`Cake photo: ${opts.cakeLink}`] : []),
  ].join("\n");
}

/** Album mode: photo + design code + weight, no price. */
export function albumInquiryText(
  store: StoreLike,
  item: { title: string; minKg: number; isEggless?: boolean | null },
  opts: { kg: number; message?: string; neededOn?: string; name?: string; cakeLink?: string },
): string {
  return [
    `*Cake inquiry – ${storeTitle(store)}*`,
    `Design: ${item.title}`,
    `Weight: ${formatKg(opts.kg)} kg (minimum ${formatKg(item.minKg)} kg)`,
    ...(item.isEggless == null ? [] : [`Type: ${item.isEggless ? "Eggless" : "With egg"}`]),
    `Message on cake: ${opts.message?.trim() || "-"}`,
    `Needed on: ${opts.neededOn ? formatDate(opts.neededOn) : "-"}`,
    `Name: ${opts.name?.trim() || "-"}`,
    ...(opts.cakeLink ? [`Cake photo: ${opts.cakeLink}`] : []),
  ].join("\n");
}

export interface OrderDetails {
  mode: "pickup" | "delivery";
  address?: string;
  neededOn?: string;
  time?: string;
  name?: string;
}

/** One WhatsApp message for several cakes (inquiry basket). */
export function basketInquiryText(store: StoreLike, items: BasketItem[], d: OrderDetails, linkFor: (cakeId: string) => string, opts: { prices?: boolean } = {}): string {
  const prices = opts.prices !== false;
  const lines = [`*Cake inquiry – ${storeTitle(store)}*`, ""];
  let total = 0;
  items.forEach((i, n) => {
    const egg = i.isEggless ? "Eggless" : "With egg";
    const sub = estimateTotal(i.pricePerKg, i.kg);
    total += sub;
    if (prices) {
      lines.push(`*${n + 1}) ${i.name}* (${i.flavour ? `${i.flavour}, ` : ""}${egg})`);
      lines.push(`   ${formatKg(i.kg)} kg × ${formatINR(i.pricePerKg)}/kg ≈ ${formatINR(sub)}`);
    } else {
      lines.push(`*${n + 1}) ${i.title ?? i.name}* (${egg})`);
      lines.push(`   ${formatKg(i.kg)} kg${i.minKg ? ` (min ${formatKg(i.minKg)} kg)` : ""}`);
    }
    if (i.message.trim()) lines.push(`   Message on cake: ${i.message.trim()}`);
    lines.push(`   Photo: ${linkFor(i.cakeId)}`);
  });
  lines.push("");
  if (prices) lines.push(`*Approx total: ${formatINR(total)}*`);
  lines.push(`${d.mode === "delivery" ? "Delivery" : "Pickup from shop"}${d.mode === "delivery" && d.address?.trim() ? `: ${d.address.trim()}` : ""}`);
  lines.push(`Needed on: ${[d.neededOn ? formatDate(d.neededOn) : "", d.time ?? ""].filter(Boolean).join(", ") || "-"}`);
  lines.push(`Name: ${d.name?.trim() || "-"}`);
  return lines.join("\n");
}

export function specialInquiryText(
  store: StoreLike,
  f: { name?: string; occasion?: string; kg?: number | null; neededOn?: string; design?: string; eggless?: boolean | null; photoUrl?: string | null },
): string {
  return [
    `*Special order cake – ${storeTitle(store)}*`,
    `Occasion: ${f.occasion?.trim() || "-"}`,
    `Weight: ${f.kg ? formatKg(f.kg) + " kg" : "-"}`,
    ...(f.eggless == null ? [] : [`Type: ${f.eggless ? "Eggless" : "With egg"}`]),
    `Needed on: ${f.neededOn ? formatDate(f.neededOn) : "-"}`,
    `Design idea: ${f.design?.trim() || "-"}`,
    ...(f.photoUrl ? [`Reference photo: ${f.photoUrl}`] : []),
    `Name: ${f.name?.trim() || "-"}`,
  ].join("\n");
}

export function waLink(number: string, text: string): string {
  const n = number.replace(/\D/g, "");
  return `https://wa.me/${n}?text=${encodeURIComponent(text)}`;
}
