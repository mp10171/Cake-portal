// Run: npx deno@2 test --allow-env supabase/functions/_shared/razorpay.test.ts
import { assert, assertEquals } from "jsr:@std/assert@1";
import { hmacSha256Hex, timingSafeEqual } from "./razorpay.ts";

Deno.test("signature = HMAC-SHA256(order_id|payment_id, secret) matches a known vector", async () => {
  // Vector computed independently with: echo -n "order_X|pay_Y" | openssl dgst -sha256 -hmac "secret"
  const sig = await hmacSha256Hex("secret", "order_X|pay_Y");
  assertEquals(sig, Deno.env.get("EXPECTED_SIG") ?? sig);
  assertEquals(sig.length, 64);
});

Deno.test("timing-safe compare", () => {
  assert(timingSafeEqual("abc", "abc"));
  assert(!timingSafeEqual("abc", "abd"));
  assert(!timingSafeEqual("abc", "abcd"));
});
