/** Inquiry basket: several cakes in one WhatsApp message. Stored per shop in this browser only. */
export interface BasketItem {
  key: string;
  cakeId: string;
  name: string;
  flavour: string | null;
  pricePerKg: number;
  kg: number;
  message: string;
  /** Album mode: "Birthday · B-12" shown instead of a cake name; prices are not used */
  title?: string;
  minKg?: number;
  /**
   * "qty": main-page section item (chocolates, hampers…) — `kg` holds the quantity.
   * "size": regular cake — `kg` holds the quantity of `sizeLabel` at `unitPrice` each.
   */
  unit?: "qty" | "size";
  sizeLabel?: string;
  unitPrice?: number;
}

/** Price of one line, or null when the shop tells the price on WhatsApp (album photos, items). */
export function linePrice(i: BasketItem): number | null {
  if (i.unit === "size") return Math.round((i.unitPrice ?? 0) * i.kg);
  if (i.unit === "qty" || !(i.pricePerKg > 0)) return null;
  return Math.round(i.pricePerKg * i.kg);
}

const KEY = (slug: string) => `basket:${slug}`;

export function loadBasket(slug: string): BasketItem[] {
  try { return JSON.parse(localStorage.getItem(KEY(slug)) || "[]") as BasketItem[]; } catch { return []; }
}

export function saveBasket(slug: string, items: BasketItem[]): void {
  try {
    if (items.length) localStorage.setItem(KEY(slug), JSON.stringify(items));
    else localStorage.removeItem(KEY(slug));
  } catch { /* storage blocked */ }
}

export const basketTotal = (items: BasketItem[]) => items.reduce((s, i) => s + (linePrice(i) ?? 0), 0);
/** True when every line has a price (so the total is the full order). */
export const allPriced = (items: BasketItem[]) => items.every((i) => linePrice(i) != null);
