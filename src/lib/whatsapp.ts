import { formatDate, formatINR, formatKg, estimateTotal } from "./format";

interface StoreLike { name: string; branch?: string | null; whatsapp?: string | null }
interface CakeLike { name: string; flavour?: string | null; is_eggless: boolean; price_per_kg: number }

function storeTitle(store: StoreLike): string {
  return store.branch ? `${store.name} (${store.branch})` : store.name;
}

export function cakeInquiryText(
  store: StoreLike,
  cake: CakeLike,
  opts: { kg: number; message?: string; neededOn?: string; name?: string },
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
  ].join("\n");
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
