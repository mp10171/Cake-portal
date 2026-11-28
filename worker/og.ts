// Pure helpers for link previews (Open Graph). Kept separate so they can be unit-tested.
export interface Meta { title: string; description: string; image?: string | null; url: string }

const esc = (s: string) => s.replace(/&/g, "&amp;").replace(/"/g, "&quot;").replace(/</g, "&lt;").replace(/>/g, "&gt;");

export function injectMeta(html: string, m: Meta): string {
  const tags = [
    `<meta property="og:type" content="website" />`,
    `<meta property="og:title" content="${esc(m.title)}" />`,
    `<meta property="og:description" content="${esc(m.description)}" />`,
    `<meta property="og:url" content="${esc(m.url)}" />`,
    `<meta name="description" content="${esc(m.description)}" />`,
    `<meta name="twitter:card" content="${m.image ? "summary_large_image" : "summary"}" />`,
    ...(m.image ? [`<meta property="og:image" content="${esc(m.image)}" />`, `<meta property="og:image:alt" content="${esc(m.title)}" />`] : []),
  ].join("\n    ");
  const withTitle = html.replace(/<title>[\s\S]*?<\/title>/i, `<title>${esc(m.title)}</title>`);
  return withTitle.replace(/<\/head>/i, `    ${tags}\n  </head>`);
}

export function matchMenuPath(pathname: string): { slug: string; cakeId: string | null } | null {
  const m = pathname.match(/^\/s\/([a-z0-9-]{3,50})(?:\/c\/([0-9a-f-]{36}))?\/?$/i);
  return m ? { slug: m[1].toLowerCase(), cakeId: m[2]?.toLowerCase() ?? null } : null;
}

export const formatRupees = (n: number) => "₹" + new Intl.NumberFormat("en-IN", { maximumFractionDigits: 0 }).format(n);
