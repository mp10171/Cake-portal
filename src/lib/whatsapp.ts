import { deliveryLine, locationLine, type CustomerLocation, type DeliveryPick } from "./delivery";
import { formatDate, formatINR, formatKg, estimateTotal } from "./format";
import { allPriced, basketTotal, linePrice, type BasketItem } from "./basket";

interface StoreLike { name: string; branch?: string | null; whatsapp?: string | null }
interface CakeLike { name: string; flavour?: string | null; price_per_kg: number }

function storeTitle(store: StoreLike): string {
  return store.branch ? `${store.name} (${store.branch})` : store.name;
}

export function cakeInquiryText(
  store: StoreLike,
  cake: CakeLike,
  opts: { kg: number; message?: string; neededOn?: string; name?: string; cakeLink?: string; extra?: string[] },
): string {

  const total = estimateTotal(cake.price_per_kg, opts.kg);
  return [
    `*Cake inquiry – ${storeTitle(store)}*`,
    `Cake: ${cake.name}${cake.flavour ? ` (${cake.flavour})` : ""}`,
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
  item: { title: string; minKg: number },
  opts: { kg: number; message?: string; neededOn?: string; name?: string; cakeLink?: string },
): string {
  return [
    `*Cake inquiry – ${storeTitle(store)}*`,
    `Design: ${item.title}`,
    `Weight: ${formatKg(opts.kg)} kg (minimum ${formatKg(item.minKg)} kg)`,
    `Message on cake: ${opts.message?.trim() || "-"}`,
    `Needed on: ${opts.neededOn ? formatDate(opts.neededOn) : "-"}`,
    `Name: ${opts.name?.trim() || "-"}`,
    ...(opts.cakeLink ? [`Cake photo: ${opts.cakeLink}`] : []),
  ].join("\n");
}

/** Inquiry for a non-cake item from a main-page section (chocolates, decorations, gift hampers…). */
export function itemInquiryText(
  store: StoreLike,
  item: { title: string },
  opts: { qty: number; neededOn?: string; name?: string; link?: string },
): string {
  return [
    `*Inquiry – ${storeTitle(store)}*`,
    `Item: ${item.title}`,
    `Quantity: ${opts.qty}`,
    `Needed on: ${opts.neededOn ? formatDate(opts.neededOn) : "-"}`,
    `Name: ${opts.name?.trim() || "-"}`,
    ...(opts.link ? [`Photo: ${opts.link}`] : []),
  ].join("\n");
}

export interface OrderDetails {
  mode?: "pickup" | "delivery"; // omitted when the shop does not offer delivery
  address?: string;
  delivery?: DeliveryPick | null;
  location?: CustomerLocation | null;
  neededOn?: string;
  time?: string;
  name?: string;
}

/** One WhatsApp message for several products (inquiry list): cakes by kg, regular cakes by size, items by quantity. */
export function basketInquiryText(store: StoreLike, items: BasketItem[], d: OrderDetails, linkFor: (cakeId: string) => string, opts: { prices?: boolean } = {}): string {
  const prices = opts.prices !== false;
  const lines = [`*Order inquiry – ${storeTitle(store)}*`, `${items.length} product${items.length === 1 ? "" : "s"}`, ""];
  items.forEach((i, n) => {
    if (i.unit === "size") {
      const sub = linePrice(i)!;
      lines.push(`*${n + 1}) ${i.name}*${i.flavour ? ` (${i.flavour})` : ""}`);
      lines.push(`   ${i.sizeLabel} – ${formatINR(i.unitPrice ?? 0)} × ${i.kg} = ${formatINR(sub)}`);
    } else if (i.unit === "qty") {
      lines.push(`*${n + 1}) ${i.title ?? i.name}*`);
      lines.push(`   Quantity: ${i.kg}`);
    } else if (prices && i.pricePerKg > 0) {
      lines.push(`*${n + 1}) ${i.name}*${i.flavour ? ` (${i.flavour})` : ""}`);
      lines.push(`   ${formatKg(i.kg)} kg × ${formatINR(i.pricePerKg)}/kg ≈ ${formatINR(estimateTotal(i.pricePerKg, i.kg))}`);
    } else {
      lines.push(`*${n + 1}) ${i.title ?? i.name}*`);
      lines.push(`   ${formatKg(i.kg)} kg${i.minKg ? ` (min ${formatKg(i.minKg)} kg)` : ""}`);
    }
    if (i.message.trim()) lines.push(`   Message on cake: ${i.message.trim()}`);
    lines.push(`   Photo: ${linkFor(i.cakeId)}`);
  });
  lines.push("");
  const total = basketTotal(items);
  const priced = items.some((i) => linePrice(i) != null);
  const full = allPriced(items);
  if (priced) lines.push(full ? `*Approx total: ${formatINR(total)}*` : `*Total of priced items: ${formatINR(total)}* (please tell the price of the others)`);
  if (d.mode === "delivery") {
    lines.push(d.delivery ? deliveryLine(d.delivery, d.address) : `Delivery${d.address?.trim() ? `: ${d.address.trim()}` : ""}`);
    lines.push(...locationLine(d.location));
    if (priced && full && d.delivery?.charge != null) lines.push(`*Total with delivery: ${formatINR(total + d.delivery.charge)}*`);
  } else if (d.mode) lines.push("Pickup from shop");
  lines.push(`Needed on: ${[d.neededOn ? formatDate(d.neededOn) : "", d.time ?? ""].filter(Boolean).join(", ") || "-"}`);
  lines.push(`Name: ${d.name?.trim() || "-"}`);
  return lines.join("\n");
}

export function specialInquiryText(
  store: StoreLike,
  f: { name?: string; occasion?: string; kg?: number | null; neededOn?: string; design?: string; photoUrl?: string | null },
): string {
  return [
    `*Special order cake – ${storeTitle(store)}*`,
    `Occasion: ${f.occasion?.trim() || "-"}`,
    `Weight: ${f.kg ? formatKg(f.kg) + " kg" : "-"}`,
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
