import { useEffect, useMemo, useState } from "react";
import { fetchMenu, logView, readCachedMenu, writeCachedMenu } from "../../lib/publicApi";
import type { PublicCake, PublicMenu, PublicStore } from "../../lib/types";
import { mediaUrl, PORTAL_NAME, SUPPORT_WHATSAPP } from "../../config";
import { formatINR, formatKg } from "../../lib/format";
import { CakeIcon, ClockIcon, PhoneIcon, PinIcon, SearchIcon } from "../../components/Icons";
import NotFound from "../../components/NotFound";
import CakeSheet from "./CakeSheet";
import SpecialOrder from "./SpecialOrder";
import EggTag from "../../components/EggTag";

type EggFilter = "all" | "eggless" | "egg";
type Sort = "featured" | "price_asc" | "price_desc";

export default function MenuPage({ slug }: { slug: string }) {
  const [menu, setMenu] = useState<PublicMenu | null | undefined>(() => readCachedMenu(slug) ?? undefined);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    const ac = new AbortController();
    fetchMenu(slug, ac.signal)
      .then((m) => { setMenu(m); writeCachedMenu(slug, m); setError(null); })
      .catch((e) => { if (!ac.signal.aborted) setError(e.message); });
    return () => ac.abort();
  }, [slug]);

  useEffect(() => {
    if (menu && menu.available) {
      document.title = `${menu.store.name}${menu.store.branch ? " – " + menu.store.branch : ""} | Cake menu`;
      const k = `viewed:${menu.store.id}`;
      try {
        if (!sessionStorage.getItem(k)) { sessionStorage.setItem(k, "1"); logView(menu.store.id); }
      } catch { logView(menu.store.id); }
    }
  }, [menu]);

  if (menu === undefined) {
    if (error) return <NotFound message="Could not load the menu. Please check your internet and try again." />;
    return <div className="spinner" role="status" aria-label="Loading menu" />;
  }
  if (menu === null) return <NotFound message="This menu does not exist" />;
  if (!menu.available) return <Unavailable store={menu.store} />;
  return <Menu menu={menu} />;
}

function Unavailable({ store }: { store: { name: string; branch: string | null; phone: string | null; logo_path: string | null } }) {
  return (
    <main className="auth-wrap">
      <div className="center stack" style={{ maxWidth: 360 }}>
        <Logo name={store.name} path={store.logo_path} />
        <h1 style={{ fontSize: 22 }}>{store.name}{store.branch ? ` – ${store.branch}` : ""}</h1>
        <p className="banner warn">Menu temporarily unavailable<br /><span lang="gu">મેનુ હાલમાં ઉપલબ્ધ નથી</span></p>
        {store.phone && <a className="btn block" href={`tel:${store.phone.replace(/[^\d+]/g, "")}`}><PhoneIcon /> Call the shop</a>}
        {SUPPORT_WHATSAPP && <p className="small muted">Shop owner? Renew from the admin panel or contact support.</p>}
        <p className="small muted">Powered by {PORTAL_NAME}</p>
      </div>
    </main>
  );
}

function Logo({ name, path }: { name: string; path: string | null }) {
  const src = mediaUrl(path);
  return src ? (
    <img className="logo" src={src} alt={`${name} logo`} width={64} height={64} style={{ margin: "0 auto" }} />
  ) : (
    <div className="logo placeholder" aria-hidden>{name.trim().charAt(0).toUpperCase()}</div>
  );
}

function Header({ store }: { store: PublicStore }) {
  const tel = store.phone?.replace(/[^\d+]/g, "");
  return (
    <header className="container menu-header">
      <div className="store-id">
        <Logo name={store.name} path={store.logo_path} />
        <div style={{ minWidth: 0 }}>
          <h1 className="store-name">{store.name}</h1>
          {(store.branch || store.city) && <div className="muted">{[store.branch, store.city].filter(Boolean).join(", ")}</div>}
          {store.tagline && <div className="small muted">{store.tagline}</div>}
        </div>
      </div>
      <div className="store-meta">
        {store.address && (store.maps_url ? (
          <a href={store.maps_url} target="_blank" rel="noopener noreferrer"><PinIcon /> <span>{store.address}</span></a>
        ) : (
          <div><PinIcon /> <span>{store.address}</span></div>
        ))}
        {tel && <a href={`tel:${tel}`}><PhoneIcon /> <span>{store.phone}</span></a>}
        {store.hours && <div><ClockIcon /> <span>{store.hours}</span></div>}
      </div>
      {store.offer_banner && <div className="offer" role="note">🎉 {store.offer_banner}</div>}
      {store.order_note && <div className="banner info small" style={{ marginTop: 8 }}>{store.order_note}</div>}
    </header>
  );
}

function Menu({ menu }: { menu: Extract<PublicMenu, { available: true }> }) {
  const { store, categories, cakes } = menu;
  const [cat, setCat] = useState<string>("all");
  const [q, setQ] = useState("");
  const [egg, setEgg] = useState<EggFilter>("all");
  const [sort, setSort] = useState<Sort>("featured");
  const [open, setOpen] = useState<PublicCake | null>(null);

  // Only show category chips that have at least one cake
  const usedCats = useMemo(() => {
    const used = new Set(cakes.map((c) => c.category_id));
    return categories.filter((c) => used.has(c.id));
  }, [categories, cakes]);

  const list = useMemo(() => {
    const needle = q.trim().toLowerCase();
    const out = cakes.filter((c) =>
      (cat === "all" || c.category_id === cat) &&
      (egg === "all" || (egg === "eggless" ? c.is_eggless : !c.is_eggless)) &&
      (!needle || c.name.toLowerCase().includes(needle) || (c.flavour ?? "").toLowerCase().includes(needle) || (c.description ?? "").toLowerCase().includes(needle)),
    );
    if (sort === "price_asc") out.sort((a, b) => a.price_per_kg - b.price_per_kg);
    else if (sort === "price_desc") out.sort((a, b) => b.price_per_kg - a.price_per_kg);
    return out; // server already orders featured first
  }, [cakes, cat, q, egg, sort]);

  return (
    <>
      <Header store={store} />

      <nav className="sticky-bar" aria-label="Cake categories">
        <div className="chips" role="toolbar">
          <button className="chip" aria-pressed={cat === "all"} onClick={() => setCat("all")}>All</button>
          {usedCats.map((c) => (
            <button key={c.id} className="chip" aria-pressed={cat === c.id} onClick={() => setCat(c.id)}>{c.name}</button>
          ))}
        </div>
      </nav>

      <main className="container">
        <div className="filters">
          <label className="field" style={{ position: "relative" }}>
            <span className="sr-only">Search cakes</span>
            <input className="input" type="search" placeholder="Search cake or flavour…" value={q} onChange={(e) => setQ(e.target.value)} style={{ paddingLeft: 40 }} enterKeyHint="search" />
            <span style={{ position: "absolute", left: 12, top: 13, color: "var(--text-2)" }}><SearchIcon /></span>
          </label>
          <div className="row">
            <div className="seg" role="group" aria-label="Egg filter" style={{ flex: 2 }}>
              <button aria-pressed={egg === "all"} onClick={() => setEgg("all")}>All</button>
              <button aria-pressed={egg === "eggless"} onClick={() => setEgg("eggless")}>Eggless</button>
              <button aria-pressed={egg === "egg"} onClick={() => setEgg("egg")}>With egg</button>
            </div>
            <label style={{ flex: 1 }}>
              <span className="sr-only">Sort</span>
              <select className="input" value={sort} onChange={(e) => setSort(e.target.value as Sort)}>
                <option value="featured">Featured</option>
                <option value="price_asc">Price ↑</option>
                <option value="price_desc">Price ↓</option>
              </select>
            </label>
          </div>
        </div>

        {list.length === 0 ? (
          <div className="empty">No cakes match. Try another filter — or send a special order below.</div>
        ) : (
          <ul className="cake-grid" style={{ listStyle: "none", padding: 0, margin: 0 }}>
            {list.map((c, i) => (
              <li key={c.id}><CakeCard cake={c} eager={i < 4} onOpen={() => setOpen(c)} /></li>
            ))}
          </ul>
        )}

        <SpecialOrder store={store} />
      </main>

      <footer className="footer">Powered by {PORTAL_NAME}</footer>

      {open && <CakeSheet store={store} cake={open} onClose={() => setOpen(null)} />}
    </>
  );
}

function CakeCard({ cake, onOpen, eager }: { cake: PublicCake; onOpen: () => void; eager: boolean }) {
  const photo = cake.photos[0];
  const src = mediaUrl(photo?.thumb ?? photo?.path);
  return (
    <button className="cake-card" onClick={onOpen} aria-label={`${cake.name}, ${formatINR(cake.price_per_kg)} per kg`}>
      <div className="ph-wrap" style={{ width: "100%" }}>
        {src ? (
          <img className="ph" src={src} alt="" width={480} height={480} loading={eager ? "eager" : "lazy"} decoding="async" />
        ) : (
          <div className="ph-fallback"><CakeIcon size={40} /></div>
        )}
        {cake.is_featured && <span className="feat">★ Featured</span>}
      </div>
      <div className="body">
        <span className="name">{cake.name}</span>
        <span className="price">{formatINR(cake.price_per_kg)}<span className="muted small" style={{ fontWeight: 400 }}> / kg</span></span>
        <span className="small muted">Min {formatKg(cake.min_weight_kg)} kg</span>
        <span><EggTag eggless={cake.is_eggless} /></span>
      </div>
    </button>
  );
}
