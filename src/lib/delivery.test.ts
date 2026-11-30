import { describe, expect, it } from "vitest";
import { deliveryLine, pickDelivery, ratesError, ratesSummary } from "./delivery";
import { regularOrderText } from "./regular";

const rates = [{ km: 3, price: 100 }, { km: 6, price: 150 }, { km: 10, price: 200 }];

describe("delivery charges by distance", () => {
  it("validates minimum ₹100 and increasing km", () => {
    expect(ratesError(rates)).toBeNull();
    expect(ratesError([{ km: 3, price: 80 }])).toMatch(/Minimum/);
    expect(ratesError([{ km: 6, price: 100 }, { km: 3, price: 150 }])).toMatch(/farther/);
  });
  it("picks a range and builds the WhatsApp line", () => {
    expect(pickDelivery(rates, "1")).toEqual({ label: "3–6 km", charge: 150 });
    expect(deliveryLine(pickDelivery(rates, "1"), "B-12 Shivalik")).toBe("Home delivery (3–6 km) – ₹150: B-12 Shivalik");
    expect(deliveryLine(pickDelivery(rates, "far"))).toBe("Home delivery (more than 10 km) – please tell delivery charge");
    expect(ratesSummary(rates)).toBe("Delivery ₹100–₹200 (up to 10 km)");
  });
  it("adds delivery to the regular order total", () => {
    const t = regularOrderText({ name: "Shop" }, { name: "Truffle", size: { label: "1 kg", price: 480 }, qty: 1, mode: "delivery", address: "A-1", delivery: pickDelivery(rates, "0") });
    expect(t).toContain("Home delivery (0–3 km) – ₹100: A-1");
    expect(t).toContain("*Total with delivery: ₹580*");
  });
});

describe("delivery location", () => {
  it("adds a Google Maps link to the delivery order", () => {
    const loc = { lat: 23.0469, lng: 72.6633, accuracy: 15 };
    const t = regularOrderText({ name: "Shop" }, { name: "Truffle", size: { label: "1 kg", price: 480 }, qty: 1, mode: "delivery", address: "A-1", location: loc });
    expect(t).toContain("📍 My location: https://maps.google.com/?q=23.046900,72.663300");
    const pickup = regularOrderText({ name: "Shop" }, { name: "Truffle", size: { label: "1 kg", price: 480 }, qty: 1, mode: "pickup", location: loc });
    expect(pickup).not.toContain("📍");
  });
});
