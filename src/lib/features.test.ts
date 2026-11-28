import { describe, expect, it } from "vitest";
import { albumInquiryText, basketInquiryText, cakeInquiryText } from "./whatsapp";
import { basketTotal, type BasketItem } from "./basket";

describe("WhatsApp with photos", () => {
  const store = { name: "Sweet Corner", branch: "Satellite" };
  it("single-cake message keeps the required format and adds the photo link", () => {
    const t = cakeInquiryText(store, { name: "Chocolate Truffle", flavour: "Chocolate", is_eggless: true, price_per_kg: 600 },
      { kg: 1, cakeLink: "https://x.dev/s/sweet/c/1" });
    expect(t.split("\n")[0]).toBe("*Cake inquiry – Sweet Corner (Satellite)*");
    expect(t).toContain("Price: ₹600/kg → approx ₹600");
    expect(t.endsWith("Cake photo: https://x.dev/s/sweet/c/1")).toBe(true);
  });
  it("basket message lists every cake, total, delivery and payment", () => {
    const items: BasketItem[] = [
      { key: "a", cakeId: "1", name: "Chocolate Truffle", flavour: "Chocolate", isEggless: true, pricePerKg: 600, kg: 1.5, message: "Happy Birthday Riya" },
      { key: "b", cakeId: "2", name: "Rasmalai Cake", flavour: null, isEggless: true, pricePerKg: 700, kg: 1, message: "" },
    ];
    expect(basketTotal(items)).toBe(1600);
    const t = basketInquiryText(store, items, { mode: "delivery", address: "B-12, Shivalik Row", neededOn: "2026-12-01", time: "6 PM", name: "Amit" }, (id) => `https://x.dev/c/${id}`);
    expect(t).toContain("*1) Chocolate Truffle* (Chocolate, Eggless)");
    expect(t).toContain("1.5 kg × ₹600/kg ≈ ₹900");
    expect(t).toContain("Message on cake: Happy Birthday Riya");
    expect(t).toContain("Photo: https://x.dev/c/2");
    expect(t).toContain("*Approx total: ₹1,600*");
    expect(t).toContain("Delivery: B-12, Shivalik Row");
    expect(t).toContain("Needed on: Tue, 1 Dec 2026, 6 PM");
  });
});

describe("album mode (no prices)", () => {
  const store = { name: "Sweet Corner", branch: "Satellite" };
  it("single photo inquiry has design, weight with minimum, photo link and no price", () => {
    const t = albumInquiryText(store, { title: "Birthday · B-12", minKg: 1, isEggless: true },
      { kg: 1.5, message: "Happy Birthday", neededOn: "2026-12-01", name: "Amit", cakeLink: "https://x.dev/s/sweet/c/1" });
    expect(t).toBe([
      "*Cake inquiry – Sweet Corner (Satellite)*",
      "Design: Birthday · B-12",
      "Weight: 1.5 kg (minimum 1 kg)",
      "Type: Eggless",
      "Message on cake: Happy Birthday",
      "Needed on: Tue, 1 Dec 2026",
      "Name: Amit",
      "Cake photo: https://x.dev/s/sweet/c/1",
    ].join("\n"));
    expect(t).not.toContain("₹");
  });
  it("basket in album mode lists designs without prices or total", () => {
    const items = [
      { key: "a", cakeId: "1", name: "Birthday B-1", title: "Birthday · B-1", minKg: 1, flavour: null, isEggless: true, pricePerKg: 0, kg: 2, message: "" },
      { key: "b", cakeId: "2", name: "Wedding W-3", title: "Wedding · W-3", minKg: 3, flavour: null, isEggless: true, pricePerKg: 0, kg: 3, message: "Riya weds Amit" },
    ];
    const t = basketInquiryText(store, items, { mode: "pickup" }, (id) => `https://x.dev/c/${id}`, { prices: false });
    expect(t).toContain("*1) Birthday · B-1* (Eggless)");
    expect(t).toContain("   2 kg (min 1 kg)");
    expect(t).toContain("Message on cake: Riya weds Amit");
    expect(t).not.toContain("₹");
    expect(t).not.toContain("Approx total");
  });
});
