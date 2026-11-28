/** Common cake flavours in Gujarat. Owners can still type their own ("Other…"). */
export const FLAVOURS = [
  "Chocolate", "Chocolate Truffle", "Dark Chocolate", "Black Forest", "White Forest", "Choco Chips", "KitKat / Chocolate Crunch",
  "Pineapple", "Butterscotch", "Vanilla", "Strawberry", "Blueberry", "Red Velvet", "Mango", "Fresh Fruit", "Mixed Fruit",
  "Kesar Pista", "Rasmalai", "Gulab Jamun", "Kaju Katli", "Rose", "Paan", "Coffee / Mocha", "Caramel", "Coconut",
  "Orange", "Lemon", "Cheesecake", "Oreo", "Nutella", "Tiramisu", "Rainbow",
] as const;

export type Badge = "bestseller" | "recommended";
export const BADGES: Record<Badge, { label: string; gu: string; emoji: string }> = {
  bestseller: { label: "Best seller", gu: "સૌથી વધુ વેચાતી", emoji: "⭐" },
  recommended: { label: "Recommended", gu: "ભલામણ", emoji: "👍" },
};
