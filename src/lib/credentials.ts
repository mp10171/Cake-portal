import { PORTAL_NAME, SITE_URL, storeUrl } from "../config";

export interface Credentials {
  login_id: string;
  password: string;
  store: { slug: string; name: string; branch: string | null; owner_name?: string | null; owner_whatsapp?: string | null; owner_phone?: string | null };
}

export function credentialsText(c: Credentials): string {
  const shop = c.store.branch ? `${c.store.name} (${c.store.branch})` : c.store.name;
  return [
    `Namaste${c.store.owner_name ? " " + c.store.owner_name : ""}! 🎂`,
    `Your cake menu on ${PORTAL_NAME} is ready.`,
    ``,
    `*Shop:* ${shop}`,
    `*Admin login:* ${SITE_URL}/admin`,
    `*Login email:* ${c.login_id}`,
    `*Password:* ${c.password}`,
    ``,
    `*Your menu link:* ${storeUrl(c.store.slug)}`,
    ``,
    `Please log in, add your cakes and prices, then change your password from Shop → Change password.`,
  ].join("\n");
}

export function credentialsWaLink(c: Credentials): string | null {
  const n = (c.store.owner_whatsapp || c.store.owner_phone || "").replace(/\D/g, "");
  return n ? `https://wa.me/${n}?text=${encodeURIComponent(credentialsText(c))}` : null;
}
