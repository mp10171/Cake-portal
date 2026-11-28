import { describe, expect, it } from "vitest";
import { credentialsText, credentialsWaLink } from "./credentials";

const c = { login_id: "sweet-corner-satellite@cakeportal.in", password: "Ab3$xYz9Qk", store: { slug: "sweet-corner-satellite", name: "Sweet Corner", branch: "Satellite", owner_name: "Rakesh", owner_whatsapp: "919876543210" } };

describe("credentials message", () => {
  it("contains login link, login email, password and menu link", () => {
    const t = credentialsText(c);
    expect(t).toContain("Namaste Rakesh!");
    expect(t).toContain("*Shop:* Sweet Corner (Satellite)");
    expect(t).toMatch(/\*Admin login:\* .*\/admin/);
    expect(t).toContain("*Login email:* sweet-corner-satellite@cakeportal.in");
    expect(t).toContain("*Password:* Ab3$xYz9Qk");
    expect(t).toMatch(/\*Your menu link:\* .*\/s\/sweet-corner-satellite/);
  });
  it("links to the owner's WhatsApp with the message encoded", () => {
    const url = credentialsWaLink(c)!;
    expect(url.startsWith("https://wa.me/919876543210?text=")).toBe(true);
    expect(decodeURIComponent(url.split("text=")[1])).toContain("Ab3$xYz9Qk");
  });
  it("returns null without a number", () => {
    expect(credentialsWaLink({ ...c, store: { ...c.store, owner_whatsapp: null } })).toBeNull();
  });
});
