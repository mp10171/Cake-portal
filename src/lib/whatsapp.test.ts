import { describe, expect, it } from "vitest";
import { cakeInquiryText, specialInquiryText, waLink } from "./whatsapp";
import { clampWeight, estimateTotal, formatDate, normalizeIndianPhone, slugify } from "./format";

const store = { name: "Demo Cake Studio", branch: "Satellite", whatsapp: "919876543210" };
const cake = { name: "Chocolate Truffle", flavour: "Chocolate", is_eggless: true, price_per_kg: 600 };

describe("cakeInquiryText", () => {
  it("matches the required format", () => {
    const t = cakeInquiryText(store, cake, { kg: 1.5, message: "Happy Birthday Riya", neededOn: "2026-11-28", name: "Amit" });
    expect(t).toBe(
      [
        "*Cake inquiry – Demo Cake Studio (Satellite)*",
        "Cake: Chocolate Truffle (Chocolate, Eggless)",
        "Weight: 1.5 kg",
        "Price: ₹600/kg → approx ₹900",
        "Message on cake: Happy Birthday Riya",
        "Needed on: Sat, 28 Nov 2026",
        "Name: Amit",
      ].join("\n"),
    );
  });

  it("handles missing optional values and egg cakes", () => {
    const t = cakeInquiryText({ name: "Shop" }, { ...cake, flavour: null, is_eggless: false }, { kg: 1 });
    expect(t).toContain("*Cake inquiry – Shop*");
    expect(t).toContain("Cake: Chocolate Truffle (With egg)");
    expect(t).toContain("Message on cake: -");
  });
});

describe("specialInquiryText", () => {
  it("includes all fields", () => {
    const t = specialInquiryText(store, { name: "Amit", occasion: "Wedding", kg: 3, neededOn: "2026-12-01", design: "2 tier, white & gold" });
    expect(t).toContain("*Special order cake – Demo Cake Studio (Satellite)*");
    expect(t).toContain("Weight: 3 kg");
    expect(t).toContain("Design idea: 2 tier, white & gold");
    expect(t).not.toContain("Reference photo");
    const withPhoto = specialInquiryText(store, { name: "Amit", photoUrl: "https://x.supabase.co/storage/v1/object/sign/special-orders/a.jpg?token=t" });
    expect(withPhoto).toContain("Reference photo: https://x.supabase.co/storage/v1/object/sign/special-orders/a.jpg?token=t");
  });
});

describe("helpers", () => {
  it("builds a wa.me link with encoded Gujarati text", () => {
    const url = waLink("+91 98765 43210", "કેક ₹500");
    expect(url.startsWith("https://wa.me/919876543210?text=")).toBe(true);
    expect(decodeURIComponent(url.split("text=")[1])).toBe("કેક ₹500");
  });
  it("clamps weight to min and 0.5 steps", () => {
    expect(clampWeight(0, 1)).toBe(1);
    expect(clampWeight(1.3, 0.5)).toBe(1.5);
    expect(estimateTotal(555, 1.5)).toBe(833);
  });
  it("normalises phones and slugs", () => {
    expect(normalizeIndianPhone("098765 43210")).toBe("919876543210");
    expect(normalizeIndianPhone("9876543210")).toBe("919876543210");
    expect(slugify("Sweet Treats – Vastrapur!")).toBe("sweet-treats-vastrapur");
    expect(formatDate("2026-01-05")).toBe("Mon, 5 Jan 2026");
  });
});
