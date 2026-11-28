// Tiny fetch-based client for the public menu — keeps supabase-js out of the customer bundle.
import { SUPABASE_ANON_KEY, SUPABASE_URL } from "../config";
import type { PublicMenu } from "./types";

const headers = () => ({
  apikey: SUPABASE_ANON_KEY,
  Authorization: `Bearer ${SUPABASE_ANON_KEY}`,
  "Content-Type": "application/json",
});

export async function fetchMenu(slug: string, signal?: AbortSignal): Promise<PublicMenu | null> {
  const res = await fetch(`${SUPABASE_URL}/rest/v1/rpc/get_public_menu?p_slug=${encodeURIComponent(slug)}`, {
    headers: headers(),
    signal,
  });
  if (!res.ok) throw new Error(`Menu request failed (${res.status})`);
  const data = await res.json();
  return (data ?? null) as PublicMenu | null;
}

function rpcBeacon(fn: string, body: Record<string, unknown>): void {
  try {
    // keepalive lets the request finish even when we navigate to WhatsApp right after
    void fetch(`${SUPABASE_URL}/rest/v1/rpc/${fn}`, {
      method: "POST",
      headers: headers(),
      body: JSON.stringify(body),
      keepalive: true,
    }).catch(() => undefined);
  } catch {
    /* analytics must never break the menu */
  }
}

export function logView(storeId: string, cakeId?: string): void {
  rpcBeacon("log_event", { p_store: storeId, p_kind: cakeId ? "cake_view" : "menu_view", p_cake: cakeId ?? null });
}

export function logInquiry(
  storeId: string,
  kind: "cake" | "special",
  data: { cakeId?: string; kg?: number | null; total?: number | null; neededOn?: string | null },
): void {
  rpcBeacon("log_inquiry", {
    p_store: storeId,
    p_kind: kind,
    p_cake: data.cakeId ?? null,
    p_weight: data.kg ?? null,
    p_total: data.total ?? null,
    p_needed_on: data.neededOn || null,
  });
}

/** Upload a customer's reference photo for a special order. Returns a private, time-limited link. */
export async function uploadSpecialPhoto(slug: string, photo: Blob): Promise<string> {
  const res = await fetch(`${SUPABASE_URL}/functions/v1/special-photo?store=${encodeURIComponent(slug)}`, {
    method: "POST",
    headers: { apikey: SUPABASE_ANON_KEY, Authorization: `Bearer ${SUPABASE_ANON_KEY}`, "Content-Type": "image/jpeg" },
    body: photo,
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok || !data.url) throw new Error(data.error || "Upload failed. Please send the photo directly on WhatsApp.");
  return data.url as string;
}

const CACHE_KEY = (slug: string) => `menu:${slug}`;

export function readCachedMenu(slug: string): PublicMenu | null {
  try {
    const raw = localStorage.getItem(CACHE_KEY(slug));
    return raw ? (JSON.parse(raw) as PublicMenu) : null;
  } catch {
    return null;
  }
}

export function writeCachedMenu(slug: string, menu: PublicMenu | null): void {
  try {
    if (menu && menu.available) localStorage.setItem(CACHE_KEY(slug), JSON.stringify(menu));
    else localStorage.removeItem(CACHE_KEY(slug));
  } catch {
    /* storage full or blocked */
  }
}
