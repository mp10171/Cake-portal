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
  /** Main-page section item (chocolates, hampers…): `kg` holds the quantity. */
  unit?: "qty";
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

export const basketTotal = (items: BasketItem[]) => items.reduce((s, i) => s + Math.round(i.pricePerKg * i.kg), 0);
