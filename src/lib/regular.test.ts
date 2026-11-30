import { describe, expect, it } from "vitest";
import { gramsOf, priceRange, regularOrderText, sortSizes } from "./regular";

describe("regular cakes", () => {
  it("parses weights and sorts sizes small to large", () => {
    expect(gramsOf("500 g")).toBe(500);
    expect(gramsOf("1.5 kg")).toBe(1500);
    expect(gramsOf("1kg")).toBe(1000);
    expect(gramsOf("Pastry box")).toBeNull();
    const s = sortSizes([{ label: "2 kg", price: 900 }, { label: "Pastry box", price: 60 }, { label: "500 g", price: 250 }, { label: "1 kg", price: 480 }]);
    expect(s.map((x) => x.label)).toEqual(["500 g", "1 kg", "2 kg", "Pastry box"]);
    expect(priceRange(s)).toEqual({ min: 60, max: 900 });
  });
  it("WhatsApp order with pickup", () => {
    const t = regularOrderText({ name: "Monginis", branch: "Nikol" }, {
      name: "Chocolate Truffle", flavour: "Chocolate", size: { label: "1 kg", price: 480 }, qty: 2,
      message: "Happy Birthday", mode: "pickup", date: "2026-12-05", time: "Evening (4–8)", customer: "Amit", cakeLink: "https://x/s/m/c/1",
    });
    expect(t).toBe([
      "*Regular cake order – Monginis (Nikol)*",
      "Cake: Chocolate Truffle (Chocolate)",
      "Size: 1 kg – ₹480",
      "Quantity: 2 → ₹960",
      "Message on cake: Happy Birthday",
      "Pickup from shop",
      "Pickup on: Sat, 5 Dec 2026, Evening (4–8)",
      "Name: Amit",
      "Cake photo: https://x/s/m/c/1",
    ].join("\n"));
  });
  it("WhatsApp order with delivery", () => {
    const t = regularOrderText({ name: "Shop" }, { name: "Pineapple", size: { label: "500 g", price: 250 }, qty: 1, mode: "delivery", address: "B-12 Shivalik" });
    expect(t).toContain("Quantity: 1\n");
    expect(t).toContain("Home delivery: B-12 Shivalik");
    expect(t).toContain("Delivery on: -");
  });
});
