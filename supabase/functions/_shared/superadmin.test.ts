// Run: npx deno@2 test supabase/functions/_shared/superadmin.test.ts
import { assert, assertEquals, assertMatch } from "jsr:@std/assert@1";
import { generatePassword, loginIdFor, normalizeIndianPhone, slugify } from "./superadmin.ts";

Deno.test("passwords are 10 chars with upper, lower, digit and symbol, and unique", () => {
  const seen = new Set<string>();
  for (let i = 0; i < 2000; i++) {
    const p = generatePassword(10);
    assertEquals(p.length, 10);
    assertMatch(p, /[A-Z]/);
    assertMatch(p, /[a-z]/);
    assertMatch(p, /[2-9]/);
    assertMatch(p, /[@#$%&*]/);
    assert(!/[0O1lI]/.test(p), "no ambiguous characters");
    seen.add(p);
  }
  assertEquals(seen.size, 2000);
});

Deno.test("slug and login id", () => {
  assertEquals(slugify("Sweet Corner Satellite"), "sweet-corner-satellite");
  assertEquals(slugify("  Kesar & Co. – Vastrapur!! "), "kesar-co-vastrapur");
  assertEquals(loginIdFor("sweet-corner-satellite"), "sweet-corner-satellite@cakeportal.in");
});

Deno.test("indian phone normalisation", () => {
  assertEquals(normalizeIndianPhone("98765 43210"), "919876543210");
  assertEquals(normalizeIndianPhone("+91 98765-43210"), "919876543210");
  assertEquals(normalizeIndianPhone("09876543210"), "919876543210");
  assertEquals(normalizeIndianPhone(""), null);
});
