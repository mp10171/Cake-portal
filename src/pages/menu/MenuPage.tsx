import { useEffect, useMemo, useState } from "react";
import { CakeSlice, Clock, Leaf, MapPin, Phone, Search, SearchX, Sparkles, WifiOff, Info } from "lucide-react";
import { fetchMenu, logView, readCachedMenu, writeCachedMenu } from "../../lib/publicApi";
import type { PublicCake, PublicMenu, PublicStore } from "../../lib/types";
import { mediaUrl, PORTAL_NAME } from "../../config";
import { formatINR, formatKg } from "../../lib/format";
import NotFound from "../../components/NotFound";
import EmptyState from "../../components/EmptyState";
import { VegMark } from "../../components/EggTag";
import CakeBadge from "../../components/CakeBadge";
import CakeSheet from "./CakeSheet";
import SpecialOrder from "./SpecialOrder";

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
    if (error) return (
      <main className="auth-wrap"><div className="card auth-card">
        <EmptyState icon={<WifiOff size={30} />} title="Couldn’t load the menu" text="Please check your internet connection and try again."
          action={<button className="btn primary" onClick={() => location.reload()}>Try again</button>} />
      </div></main>
    );
    return <MenuSkeleton />;
  }
  if (menu === null) return <NotFound message="This menu doesn’t exist" />;
  if (!menu.available) return <Unavailable store={menu.store} />;
  return <Menu menu={menu} />;
}

function MenuSkeleton() {
  return (
    <div aria-busy="true" aria-label="Loading menu">
      <div className="container menu-hero">
        <div className="store-id">
          <div className="skel" style={{ width: 72, height: 72, borderRadius: 22 }} />
          <div style={{ flex: 1, display: "grid", gap: 8 }}>
            <div className="skel" style={{ height: 26, width: "70%" }} />
            <div className="skel" style={{ height: 16, width: "45%" }} />
          </div>
        </div>
        <div className="row" style={{ marginTop: 16 }}>
          {[120, 90, 140].map((w) => <div key={w} className="skel" style={{ height: 44, width: w, borderRadius: 999 }} />)}
        </div>
      </div>
      <div className="container" style={{ marginTop: 16 }}>
        <div className="skel" style={{ height: 48, borderRadius: 12, marginBottom: 16 }} />
        <div className="cake-grid">
          {Array.from({ length: 6 }, (_, i) => (
            <div key={i} className="card" style={{ overflow: "hidden" }}>
              <div className="skel" style={{ aspectRatio: "4 / 5", borderRadius: 0 }} />
              <div style={{ padding: 12, display: "grid", gap: 8 }}>
                <div className="skel" style={{ height: 16, width: "80%" }} />
                <div className="skel" style={{ height: 14, width: "50%" }} />
              </div>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}

function Unavailable({ store }: { store: { name: string; branch: string | null; phone: string | null; logo_path: string | null } }) {
  return (
    <main className="auth-wrap">
      <div className="card auth-card center" style={{ justifyItems: "center" }}>
        <Logo name={store.name} path={store.logo_path} />
        <h1 className="h2">{store.name}{store.branch ? ` – ${store.branch}` : ""}</h1>
        <p className="banner warn" style={{ justifyContent: "center" }}><Info size={18} /><span>Menu temporarily unavailable<br /><span lang="gu">મેનુ હાલમાં ઉપલબ્ધ નથી</span></span></p>
        {store.phone && <a className="btn primary block" href={`tel:${store.phone.replace(/[^\d+]/g, "")}`}><Phone size={18} />Call the shop</a>}
        <p className="xs muted">Powered by {PORTAL_NAME}</p>
      </div>
    </main>
  );
}

function Logo({ name, path }: { name: string; path: string | null }) {
  const src = mediaUrl(path);
  return src ? (
    <img className="logo" src={src} alt={`${name} logo`} width={72} height={72} />
  ) : (
    <div className="logo placeholder" aria-hidden>{name.trim().charAt(0).toUpperCase()}</div>
  );
}

function Header({ store }: { store: PublicStore }) {
  const tel = store.phone?.replace(/[^\d+]/g, "");
  return (
    <header className="container menu-hero reveal">
      <div className="store-id">
        <Logo name={store.name} path={store.logo_path} />
        <div style={{ minWidth: 0 }}>
          <h1 className="store-name">{store.name}</h1>
          {(store.branch || store.city) && <div className="store-sub">{[store.branch, store.city].filter(Boolean).join(", ")}</div>}
          {store.tagline && <div className="small muted">{store.tagline}</div>}
          {store.all_eggless && <span className="tag veg" style={{ marginTop: 6, fontSize: 14, padding: "4px 12px" }}><Leaf size={14} />100% Eggless · <span lang="gu">ઈંડા વગર</span></span>}
        </div>
      </div>
      {store.address && (
        <p className="address-line"><MapPin size={18} /><span>{store.address}</span></p>
      )}
      <div className="info-pills">
        {store.maps_url && <a className="info-pill" href={store.maps_url} target="_blank" rel="noopener noreferrer"><MapPin size={18} /><span>Directions</span></a>}
        {tel && <a className="info-pill" href={`tel:${tel}`}><Phone size={18} /><span>{store.phone}</span></a>}
        {store.hours && <span className="info-pill"><Clock size={18} /><span>{store.hours}</span></span>}
      </div>
      {store.offer_banner && <div className="offer" role="note"><Sparkles size={20} />{store.offer_banner}</div>}
      {store.order_note && <div className="banner info small" style={{ marginTop: 12 }}><Info size={18} /><span>{store.order_note}</span></div>}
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

  const usedCats = useMemo(() => {
    const used = new Set(cakes.map((c) => c.category_id));
    return categories.filter((c) => used.has(c.id));
  }, [categories, cakes]);

  const hasBest = useMemo(() => cakes.some((c) => c.badge === "bestseller"), [cakes]);

  const list = useMemo(() => {
    const needle = q.trim().toLowerCase();
    const out = cakes.filter((c) =>
      (cat === "all" || (cat === "best" ? c.badge === "bestseller" : c.category_id === cat)) &&
      (egg === "all" || (egg === "eggless" ? c.is_eggless : !c.is_eggless)) &&
      (!needle || c.name.toLowerCase().includes(needle) || (c.flavour ?? "").toLowerCase().includes(needle) || (c.description ?? "").toLowerCase().includes(needle)),
    );
    if (sort === "price_asc") out.sort((a, b) => a.price_per_kg - b.price_per_kg);
    else if (sort === "price_desc") out.sort((a, b) => b.price_per_kg - a.price_per_kg);
    return out;
  }, [cakes, cat, q, egg, sort]);

  const filtered = q || egg !== "all" || cat !== "all";
  const reset = () => { setQ(""); setEgg("all"); setCat("all"); };

  return (
    <>
      <Header store={store} />

      <nav className="sticky-bar" aria-label="Cake categories" style={{ marginTop: 16 }}>
        <div className="chips">
          <button className="chip" aria-pressed={cat === "all"} onClick={() => setCat("all")}>All cakes</button>
          {hasBest && <button className="chip" aria-pressed={cat === "best"} onClick={() => setCat("best")}>⭐ Best sellers</button>}
          {usedCats.map((c) => (
            <button key={c.id} className="chip" aria-pressed={cat === c.id} onClick={() => setCat(c.id)}>{c.name}</button>
          ))}
        </div>
      </nav>

      <main className="container">
        <div className="filters">
          <label className="input-icon">
            <span className="sr-only">Search cakes</span>
            <Search size={18} />
            <input className="input" type="search" placeholder="Search cake or flavour…" value={q} onChange={(e) => setQ(e.target.value)} enterKeyHint="search" />
          </label>
          {!store.all_eggless && (
            <div className="seg" role="group" aria-label="Egg filter">
              <button aria-pressed={egg === "all"} onClick={() => setEgg("all")}>All</button>
              <button aria-pressed={egg === "eggless"} onClick={() => setEgg("eggless")}>Eggless</button>
              <button aria-pressed={egg === "egg"} onClick={() => setEgg("egg")}>With egg</button>
            </div>
          )}
          <label>
            <span className="sr-only">Sort</span>
            <select className="input" value={sort} onChange={(e) => setSort(e.target.value as Sort)} style={{ borderRadius: 999 }}>
              <option value="featured">Sort: Featured</option>
              <option value="price_asc">Price: low to high</option>
              <option value="price_desc">Price: high to low</option>
            </select>
          </label>
        </div>

        {list.length === 0 ? (
          cakes.length === 0 ? (
            <EmptyState icon={<CakeSlice size={30} />} title="Menu coming soon" text="This shop is adding its cakes. You can still send a special order below." />
          ) : (
            <EmptyState icon={<SearchX size={30} />} title="No cakes match" text="Try another search or filter — or tell the shop your idea with a special order."
              action={filtered ? <button className="btn" onClick={reset}>Clear filters</button> : undefined} />
          )
        ) : (
          <ul className="cake-grid">
            {list.map((c, i) => (
              <li key={c.id}><CakeCard cake={c} eager={i < 4} onOpen={() => setOpen(c)} /></li>
            ))}
          </ul>
        )}

        <SpecialOrder store={store} />
      </main>

      <footer className="footer-mini">Powered by <strong>{PORTAL_NAME}</strong></footer>

      {open && <CakeSheet store={store} cake={open} onClose={() => setOpen(null)} />}
    </>
  );
}

function CakeCard({ cake, onOpen, eager }: { cake: PublicCake; onOpen: () => void; eager: boolean }) {
  const photo = cake.photos[0];
  const src = mediaUrl(photo?.thumb ?? photo?.path);
  return (
    <button className="cake-card" onClick={onOpen} aria-label={`${cake.name}, ${formatINR(cake.price_per_kg)} per kg, ${cake.is_eggless ? "eggless" : "with egg"}`}>
      <div className="cake-photo">
        {src ? (
          <img src={src} alt="" width={480} height={600} loading={eager ? "eager" : "lazy"} decoding="async" />
        ) : (
          <div className="ph-fallback"><CakeSlice size={44} /></div>
        )}
        <div className="badges">
          {cake.badge || cake.is_featured ? <CakeBadge badge={cake.badge} featured={cake.is_featured} /> : <span />}
          <VegMark eggless={cake.is_eggless} />
        </div>
        <span className="price-chip">{formatINR(cake.price_per_kg)}<small>/kg</small></span>
      </div>
      <div className="cake-body">
        <span className="cake-name">{cake.name}</span>
        <span className="xs muted">{cake.flavour ? `${cake.flavour} · ` : ""}Min {formatKg(cake.min_weight_kg)} kg</span>
      </div>
    </button>
  );
}
