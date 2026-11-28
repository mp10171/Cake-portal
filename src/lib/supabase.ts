import { createClient } from "@supabase/supabase-js";
import { MEDIA_BUCKET, SUPABASE_ANON_KEY, SUPABASE_URL } from "../config";

export const supabase = createClient(SUPABASE_URL || "http://localhost:54321", SUPABASE_ANON_KEY || "missing-key", {
  auth: { persistSession: true, autoRefreshToken: true, detectSessionInUrl: true },
});

export function errMsg(e: unknown): string {
  if (!e) return "Something went wrong";
  if (typeof e === "string") return e;
  const m = (e as { message?: string }).message ?? "";
  if (/failed to fetch|networkerror|load failed/i.test(m)) return "No internet connection. Please try again.";
  if (/jwt expired|invalid jwt/i.test(m)) return "Your session expired. Please log in again.";
  return m || "Something went wrong";
}

export async function uploadMedia(path: string, blob: Blob): Promise<string> {
  const { error } = await supabase.storage.from(MEDIA_BUCKET).upload(path, blob, {
    contentType: "image/jpeg",
    cacheControl: "31536000",
    upsert: false,
  });
  if (error) throw error;
  return path;
}

export async function removeMedia(paths: (string | null | undefined)[]): Promise<void> {
  const list = paths.filter(Boolean) as string[];
  if (list.length) await supabase.storage.from(MEDIA_BUCKET).remove(list);
}

export function uid(): string {
  return crypto.randomUUID ? crypto.randomUUID() : Math.random().toString(36).slice(2) + Date.now().toString(36);
}

/** Calls an Edge Function and surfaces its JSON { error } message instead of a generic HTTP error. */
export async function invokeFn<T>(name: string, body: Record<string, unknown>): Promise<T> {
  const { data, error } = await supabase.functions.invoke(name, { body });
  if (error) {
    const ctx = (error as { context?: Response }).context;
    if (ctx && typeof ctx.json === "function") {
      const j = await ctx.json().catch(() => null);
      if (j?.error) throw new Error(j.error);
    }
    throw error;
  }
  if (data?.error) throw new Error(data.error);
  return data as T;
}
