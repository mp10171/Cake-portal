// Helpers for super-admin-only Edge Functions. The service role key is read from the
// function's environment (set automatically by Supabase) and never leaves the server.
import { createClient, type SupabaseClient } from "npm:@supabase/supabase-js@2.119.2";

const SUPABASE_URL = Deno.env.get("SUPABASE_URL")!;
const ANON_KEY = Deno.env.get("SUPABASE_ANON_KEY")!;
const SERVICE_KEY = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!;

export const LOGIN_DOMAIN = (Deno.env.get("LOGIN_EMAIL_DOMAIN") ?? "cakeportal.in").toLowerCase();

export class HttpError extends Error {
  constructor(public status: number, message: string) { super(message); }
}

/** Throws 401/403 unless the caller's JWT belongs to a row in public.super_admins. */
export async function requireSuperAdmin(req: Request): Promise<{ admin: SupabaseClient; callerId: string }> {
  const authHeader = req.headers.get("Authorization") ?? "";
  if (!authHeader.startsWith("Bearer ")) throw new HttpError(401, "Not signed in");

  const userClient = createClient(SUPABASE_URL, ANON_KEY, {
    global: { headers: { Authorization: authHeader } },
    auth: { persistSession: false },
  });
  const { data, error } = await userClient.auth.getUser();
  if (error || !data.user) throw new HttpError(401, "Not signed in");

  const admin = createClient(SUPABASE_URL, SERVICE_KEY, { auth: { persistSession: false, autoRefreshToken: false } });
  const { data: row, error: saErr } = await admin.from("super_admins").select("user_id").eq("user_id", data.user.id).maybeSingle();
  if (saErr) throw new HttpError(500, "Could not verify admin");
  if (!row) throw new HttpError(403, "Only the platform super admin can do this");
  return { admin, callerId: data.user.id };
}

// No 0/O/1/l/I to avoid confusion when reading the password over the phone.
const UPPER = "ABCDEFGHJKLMNPQRSTUVWXYZ";
const LOWER = "abcdefghijkmnopqrstuvwxyz";
const DIGIT = "23456789";
const SYMBOL = "@#$%&*";
const ALL = UPPER + LOWER + DIGIT + SYMBOL;

function randomIndex(max: number): number {
  // rejection sampling -> no modulo bias
  const limit = Math.floor(256 / max) * max;
  const buf = new Uint8Array(1);
  while (true) {
    crypto.getRandomValues(buf);
    if (buf[0] < limit) return buf[0] % max;
  }
}

/** Strong random password: 10 chars with at least one upper, lower, digit and symbol. */
export function generatePassword(length = 10): string {
  const chars = [
    UPPER[randomIndex(UPPER.length)],
    LOWER[randomIndex(LOWER.length)],
    DIGIT[randomIndex(DIGIT.length)],
    SYMBOL[randomIndex(SYMBOL.length)],
  ];
  while (chars.length < length) chars.push(ALL[randomIndex(ALL.length)]);
  for (let i = chars.length - 1; i > 0; i--) {
    const j = randomIndex(i + 1);
    [chars[i], chars[j]] = [chars[j], chars[i]];
  }
  return chars.join("");
}

export function slugify(s: string): string {
  return s.toLowerCase().normalize("NFKD").replace(/[^a-z0-9]+/g, "-").replace(/^-+|-+$/g, "").slice(0, 44).replace(/-+$/, "");
}

export function normalizeIndianPhone(s?: string | null): string | null {
  const d = (s ?? "").replace(/\D/g, "");
  if (!d) return null;
  if (d.length === 10) return "91" + d;
  if (d.length === 11 && d.startsWith("0")) return "91" + d.slice(1);
  return d;
}

export function loginIdFor(slug: string): string {
  return `${slug}@${LOGIN_DOMAIN}`;
}
