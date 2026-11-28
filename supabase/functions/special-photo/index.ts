// POST /special-photo?store=<slug>   body: image/jpeg (already resized in the browser, max 2 MB)
// Public (customers have no login). Saves the photo in the PRIVATE "special-orders" bucket and
// returns a signed link that goes into the customer's WhatsApp message to the shop.
// Abuse limits: menu must be live, JPEG only, <= 2 MB, max 8 uploads/hour per IP, 300/day per store.
import { createClient } from "npm:@supabase/supabase-js@2.119.2";
import { corsHeaders, json } from "../_shared/cors.ts";

const SUPABASE_URL = Deno.env.get("SUPABASE_URL")!;
const SERVICE_KEY = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!;
const LINK_DAYS = Number(Deno.env.get("SPECIAL_PHOTO_LINK_DAYS") ?? "60");
const MAX_BYTES = 2 * 1024 * 1024;

const db = createClient(SUPABASE_URL, SERVICE_KEY, { auth: { persistSession: false, autoRefreshToken: false } });

async function sha256(s: string): Promise<string> {
  const d = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(s));
  return [...new Uint8Array(d)].map((b) => b.toString(16).padStart(2, "0")).join("");
}

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: corsHeaders(req) });
  if (req.method !== "POST") return json(req, { error: "Method not allowed" }, 405);

  try {
    const slug = new URL(req.url).searchParams.get("store")?.toLowerCase() ?? "";
    if (!/^[a-z0-9-]{3,50}$/.test(slug)) return json(req, { error: "Unknown shop" }, 400);

    const { data: store } = await db.from("stores").select("id, status, paid_until").eq("slug", slug).maybeSingle();
    const live = store && store.status !== "suspended" && Date.now() <= new Date(store.paid_until).getTime() + 7 * 86400000;
    if (!store || !live) return json(req, { error: "This shop is not accepting photos right now" }, 404);

    const len = Number(req.headers.get("content-length") ?? "0");
    if (len > MAX_BYTES) return json(req, { error: "Photo is too large (max 2 MB)" }, 413);
    const bytes = new Uint8Array(await req.arrayBuffer());
    if (bytes.length === 0 || bytes.length > MAX_BYTES) return json(req, { error: "Photo is too large (max 2 MB)" }, 413);
    if (!(bytes[0] === 0xff && bytes[1] === 0xd8 && bytes[2] === 0xff)) return json(req, { error: "Please choose a photo (JPG/PNG)" }, 415);

    // Rate limits (IP stored only as a salted hash)
    const ip = (req.headers.get("x-forwarded-for") ?? "").split(",")[0].trim() || "unknown";
    const ipHash = await sha256(`${ip}|${SERVICE_KEY.slice(-16)}`);
    const hourAgo = new Date(Date.now() - 3600_000).toISOString();
    const dayAgo = new Date(Date.now() - 86400_000).toISOString();
    const [{ count: perIp }, { count: perStore }] = await Promise.all([
      db.from("special_uploads").select("id", { count: "exact", head: true }).eq("ip_hash", ipHash).gte("created_at", hourAgo),
      db.from("special_uploads").select("id", { count: "exact", head: true }).eq("store_id", store.id).gte("created_at", dayAgo),
    ]);
    if ((perIp ?? 0) >= 8 || (perStore ?? 0) >= 300) return json(req, { error: "Too many photos. Please send the photo directly on WhatsApp." }, 429);

    const month = new Date().toISOString().slice(0, 7);
    const path = `${store.id}/${month}/${crypto.randomUUID()}.jpg`;
    const { error: upErr } = await db.storage.from("special-orders").upload(path, bytes, { contentType: "image/jpeg", upsert: false });
    if (upErr) throw upErr;

    const { data: signed, error: signErr } = await db.storage.from("special-orders").createSignedUrl(path, LINK_DAYS * 86400);
    if (signErr || !signed) throw signErr ?? new Error("Could not create link");

    await db.from("special_uploads").insert({ store_id: store.id, path, ip_hash: ipHash });
    return json(req, { url: signed.signedUrl, expires_in_days: LINK_DAYS });
  } catch (e) {
    console.error(e);
    return json(req, { error: "Upload failed. Please send the photo directly on WhatsApp." }, 500);
  }
});
