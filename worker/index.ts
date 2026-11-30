// Cloudflare Worker in front of the static site.
// For /s/<shop> and /s/<shop>/c/<cake> it adds link-preview tags (photo, name, price) so WhatsApp
// shows the cake photo. Everything else is served straight from the static assets.
import { formatRupees, injectMeta, matchMenuPath } from "./og";
import { withSecurityHeaders } from "./security";

interface Env {
  ASSETS: { fetch(req: Request | string): Promise<Response> };
  SUPABASE_URL: string;
  SUPABASE_ANON_KEY: string;
}

const media = (env: Env, path?: string | null) =>
  path ? `${env.SUPABASE_URL}/storage/v1/object/public/store-media/${path.split("/").map(encodeURIComponent).join("/")}` : null;

async function rest<T>(env: Env, query: string): Promise<T | null> {
  const res = await fetch(`${env.SUPABASE_URL}/rest/v1/${query}`, {
    headers: { apikey: env.SUPABASE_ANON_KEY, Authorization: `Bearer ${env.SUPABASE_ANON_KEY}` },
    cf: { cacheTtl: 120, cacheEverything: true },
  } as RequestInit);
  if (!res.ok) return null;
  const rows = (await res.json()) as T[];
  return rows[0] ?? null;
}

export default {
  async fetch(request: Request, env: Env): Promise<Response> {
    const url = new URL(request.url);
    const match = request.method === "GET" ? matchMenuPath(url.pathname) : null;
    if (!match) return env.ASSETS.fetch(request);

    const page = await env.ASSETS.fetch(new Request(new URL("/", url), request));
    if (!page.ok || !env.SUPABASE_URL) return page;
    const html = await page.text();
    const headers = withSecurityHeaders(new Headers(page.headers));
    headers.set("Cache-Control", "public, max-age=120");
    headers.delete("Content-Length");

    try {
      if (match.cakeId) {
        type CakeRow = { name: string; code: string | null; is_regular: boolean; sizes: { label: string; price: number }[] | null; flavour: string | null; price_per_kg: number; min_weight_kg: number; is_eggless: boolean;
          cake_photos: { path: string; sort_order: number }[]; categories: { name: string } | null;
          stores: { name: string; branch: string | null; menu_mode: string } };
        const cake = await rest<CakeRow>(env,
          `cakes?select=name,code,is_regular,sizes,flavour,price_per_kg,min_weight_kg,is_eggless,cake_photos(path,sort_order),categories(name),stores!inner(name,branch,slug,menu_mode)` +
          `&id=eq.${match.cakeId}&stores.slug=eq.${match.slug}&limit=1`);
        if (cake) {
          const photo = [...(cake.cake_photos ?? [])].sort((a, b) => a.sort_order - b.sort_order)[0];
          const shop = cake.stores.branch ? `${cake.stores.name} (${cake.stores.branch})` : cake.stores.name;
          if (cake.is_regular && cake.sizes?.length) {
            const min = Math.min(...cake.sizes.map((x) => x.price));
            return new Response(injectMeta(html, {
              title: `${cake.name} – from ${formatRupees(min)} | ${shop}`,
              description: [cake.flavour, cake.sizes.map((x) => x.label).join(" · "), "Order on WhatsApp for pickup"].filter(Boolean).join(" · "),
              image: media(env, photo?.path),
              url: url.toString(),
            }), { status: 200, headers });
          }
          const album = cake.stores.menu_mode === "album";
          const design = cake.code ? `${cake.categories?.name ?? "Cake"} · ${cake.code}` : cake.categories?.name ?? cake.name;
          return new Response(injectMeta(html, {
            title: album ? `${design} | ${shop}` : `${cake.name} – ${formatRupees(cake.price_per_kg)}/kg | ${shop}`,
            description: (album
              ? [`Minimum ${cake.min_weight_kg} kg`, "Order on WhatsApp"]
              : [cake.flavour, "Order on WhatsApp"]).filter(Boolean).join(" · "),
            image: media(env, photo?.path),
            url: url.toString(),
          }), { status: 200, headers });
        }
      } else {
        type StoreRow = { name: string; branch: string | null; city: string | null; tagline: string | null; logo_path: string | null; cover_path: string | null };
        const store = await rest<StoreRow>(env, `stores?select=name,branch,city,tagline,logo_path,cover_path&slug=eq.${match.slug}&limit=1`);
        if (store) {
          return new Response(injectMeta(html, {
            title: `${store.name}${store.branch ? ` – ${store.branch}` : ""} | Cake menu`,
            description: store.tagline || `See our cakes and order on WhatsApp${store.city ? ` · ${store.city}` : ""}`,
            image: media(env, store.cover_path || store.logo_path),
            url: url.toString(),
          }), { status: 200, headers });
        }
      }
    } catch {
      /* fall through to the plain page */
    }
    return new Response(html, { status: 200, headers });
  },
};
