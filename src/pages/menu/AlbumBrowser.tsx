import { useEffect, useMemo, useState } from "react";
import { CakeSlice, ChevronRight, Folder, Gift, Home, Star, Wand2 } from "lucide-react";
import SpecialOrder from "./SpecialOrder";
import PickButton from "./PickButton";
import { RegularList } from "./RegularCakes";
import { mediaUrl } from "../../config";
import { formatINR, formatKg } from "../../lib/format";
import { priceRange } from "../../lib/regular";
import { byName, childrenOf, inSection, pathOf, subtreeIds, type FolderLike } from "../../lib/tree";
import type { PublicCake, PublicStore } from "../../lib/types";
import CakeBadge from "../../components/CakeBadge";
import EmptyState from "../../components/EmptyState";

const BEST = "__best";
export const SPECIAL = "__special";
export const REGULAR = "__regular";
export const CUSTOM = "__custom";
export const CAKES = "__cakes";
export const ALL = "__all";

/**
 * Folder-style cake album for customers: Welcome → type of cake → sub-type → photos.
 * Each folder level is a browser-history entry, so the phone's back button goes up one level.
 */
export default function AlbumBrowser({ store, folders, cakes, regular, onOpen, titleOf, picked, onToggle }: {
  store: PublicStore; folders: FolderLike[]; cakes: PublicCake[]; regular: PublicCake[];
  onOpen: (c: PublicCake) => void; titleOf: (c: PublicCake) => string;
  /** Multi-select: ids already in the order list, and the ➕/✓ toggle. */
  picked?: Set<string>; onToggle?: (c: PublicCake) => void;
}) {
  const [folder, setFolder] = useState<string | null>(() => (history.state?.albumFolder as string | undefined) ?? null);

  useEffect(() => {
    const onPop = () => setFolder((history.state?.albumFolder as string | undefined) ?? null);
    window.addEventListener("popstate", onPop);
    return () => window.removeEventListener("popstate", onPop);
  }, []);

  const open = (id: string | null) => {
    history.pushState({ ...(history.state ?? {}), albumFolder: id, sheetId: undefined }, "");
    setFolder(id);
    const top = document.getElementById("album-top");
    if (top && top.getBoundingClientRect().top < 0) window.scrollTo({ top: top.offsetTop - 8 });
  };

  // photos + cover per folder (whole sub-tree)
  const stats = useMemo(() => {
    const m = new Map<string, { count: number; cover?: string }>();
    for (const f of folders) {
      const ids = subtreeIds(folders, f.id);
      const items = cakes.filter((c) => c.category_id && ids.has(c.category_id));
      const ph = items.find((c) => c.photos[0])?.photos[0];
      m.set(f.id, { count: items.length, cover: mediaUrl(f.cover_path ?? ph?.thumb ?? ph?.path) });
    }
    return m;
  }, [folders, cakes]);
  const countOf = (id: string) => stats.get(id)?.count ?? 0;

  // Top level: main-page sections (A→Z) and cake folders (inside Cakes › Customize cakes)
  const sections = folders.filter((f) => !f.parent_id && f.kind === "section").sort(byName);
  const cakeRoots = childrenOf(folders, null).filter((f) => f.kind !== "section");
  const isItem = (c: PublicCake) => inSection(folders, c.category_id);
  const cakePhotos = cakes.filter((c) => !isItem(c));
  const best = cakePhotos.filter((c) => c.badge === "bestseller");
  const firstPhoto = (list: PublicCake[]) => { const ph = list.find((c) => c.photos[0])?.photos[0]; return mediaUrl(ph?.thumb ?? ph?.path); };

  // Every cake photo in one place: regular cakes first, then all customize designs (every folder)
  const allCakes = [...regular, ...cakePhotos];

  const virtual = folder === null || folder === CAKES || folder === CUSTOM || folder === BEST || folder === SPECIAL || folder === REGULAR || folder === ALL;
  const path = virtual ? [] : pathOf(folders, folder);
  const inCakes = folder === CAKES || folder === CUSTOM || folder === BEST || folder === SPECIAL || folder === REGULAR || folder === ALL || (!!path.length && path[0].kind !== "section");
  const inCustom = folder === CUSTOM || folder === BEST || (!!path.length && path[0].kind !== "section");
  const subfolders = folder === CUSTOM ? cakeRoots.filter((f) => countOf(f.id) > 0)
    : virtual ? [] : childrenOf(folders, folder).filter((f) => countOf(f.id) > 0);
  const photos = folder === ALL ? allCakes
    : folder === BEST ? best
    : folder === CUSTOM ? cakePhotos.filter((c) => !c.category_id)
    : virtual ? [] : cakes.filter((c) => c.category_id === folder);
  const here = folder === ALL ? "All cakes" : folder === BEST ? "⭐ Best sellers" : path.at(-1)?.name;
  const section = !virtual && path[0]?.kind === "section";

  const Sep = () => <ChevronRight size={16} className="muted" />;
  const crumb = (label: string, id: string | null, current: boolean) => (
    <span className="row" style={{ gap: 4 }} key={`${id}-${label}`}>
      <Sep />
      {current ? <strong className="crumb current">{label}</strong> : <button className="crumb" onClick={() => open(id)}>{label}</button>}
    </span>
  );

  return (
    <section id="album-top" className="album-browser" aria-label="Our products">
      {folder === null ? (
        <div className="welcome reveal">
          <p className="welcome-hi">Welcome to {store.name} 👋</p>
          <h2 className="welcome-q">How may I help you?</h2>
          <p className="welcome-select">Our Products 👇</p>
        </div>
      ) : (
        <nav className="crumbs" aria-label="You are here">
          <button className="crumb" onClick={() => open(null)}><Home size={16} />Home</button>
          {inCakes && crumb("🎂 Cakes", CAKES, folder === CAKES)}
          {inCustom && crumb("🎨 Customize cakes", CUSTOM, folder === CUSTOM)}
          {folder === BEST && crumb("⭐ Best sellers", BEST, true)}
          {folder === REGULAR && crumb("Regular cakes", REGULAR, true)}
          {folder === ALL && crumb("🖼️ All cakes", ALL, true)}
          {folder === SPECIAL && crumb("✨ Own cake order", SPECIAL, true)}
          {path.map((c, i) => crumb(c.name, c.id, i === path.length - 1))}
        </nav>
      )}

      {/* Home: Cakes + sections A→Z */}
      {folder === null && (
        <ul className="folder-grid home-boxes">
          <li><FolderTile emoji="🎂" name="Cakes" countText={allCakes.length ? `${allCakes.length} cake${allCakes.length === 1 ? "" : "s"}` : "4 choices"} cover={store.cakes_cover_path ? mediaUrl(store.cakes_cover_path) : firstPhoto([...regular, ...best, ...cakePhotos])} variant="cakes" onClick={() => open(CAKES)} /></li>
          {sections.map((f) => {
            const n = countOf(f.id);
            return <li key={f.id}><FolderTile emoji={sectionEmoji(f.name)} name={f.name} countText={n ? `${n} item${n === 1 ? "" : "s"}` : "Coming soon"} cover={stats.get(f.id)?.cover} sub={childrenOf(folders, f.id).length > 0} onClick={() => open(f.id)} /></li>;
          })}
        </ul>
      )}

      {/* Cakes: Regular | Customize, then Own cake order */}
      {folder === CAKES && (
        <>
          <ul className="folder-grid home-boxes">
            <li className="all-box"><FolderTile emoji="🖼️" name="All cakes" countText={allCakes.length ? `${allCakes.length} photo${allCakes.length === 1 ? "" : "s"} · see everything` : "Coming soon"} cover={firstPhoto(best.length ? best : allCakes)} variant="cakes" onClick={() => open(ALL)} /></li>
            <li><FolderTile emoji="🍰" name="Regular cakes" countText={regular.length ? `${regular.length} cake${regular.length === 1 ? "" : "s"} · sizes & prices` : "Coming soon"} cover={firstPhoto(regular)} variant="regular" onClick={() => open(REGULAR)} /></li>
            <li><FolderTile emoji="🎨" name="Customize cakes" countText={`${cakePhotos.length} design${cakePhotos.length === 1 ? "" : "s"}`} sub cover={firstPhoto(best.length ? best : cakePhotos)} variant="custom" onClick={() => open(CUSTOM)} /></li>
          </ul>
          <button className="special-bar" onClick={() => open(SPECIAL)} aria-label="Own cake order — tell us your own design">
            <span className="special-bar-icon"><Wand2 size={26} /></span>
            <span className="stack" style={{ gap: 0, flex: 1, minWidth: 0 }}>
              <strong>✨ Own cake order</strong>
              <span className="small">Your own design or photo cake</span>
            </span>
            <ChevronRight size={22} />
          </button>
        </>
      )}

      {folder === SPECIAL && <SpecialOrder store={store} />}
      {folder === REGULAR && (regular.length ? <RegularList cakes={regular} onOpen={onOpen} picked={picked} onToggle={onToggle} />
        : <EmptyState icon={<CakeSlice size={30} />} title="Regular cakes coming soon" text="Please look at “Customize cakes”, or chat with us on WhatsApp." />)}

      {(subfolders.length > 0 || (folder === CUSTOM && best.length > 0)) && (
        <ul className="folder-grid">
          {folder === CUSTOM && best.length > 0 && (
            <li><FolderTile name="⭐ Best sellers" countText={`${best.length} photo${best.length === 1 ? "" : "s"}`} cover={firstPhoto(best)} variant="hl" onClick={() => open(BEST)} /></li>
          )}
          {subfolders.map((f) => {
            const st = stats.get(f.id)!;
            return <li key={f.id}><FolderTile name={f.name} countText={`${st.count} ${section ? "item" : "photo"}${st.count === 1 ? "" : "s"}`} cover={st.cover} sub={childrenOf(folders, f.id).length > 0} onClick={() => open(f.id)} /></li>;
          })}
        </ul>
      )}

      {photos.length > 0 && (
        <>
          {subfolders.length > 0 && <h3 className="h3" style={{ margin: "20px 0 10px" }}>{here ? `More ${here}` : "More designs"}</h3>}
          <ul className="album-grid" style={{ marginTop: subfolders.length ? 0 : 12 }}>
            {photos.map((c, i) => (
              <li key={c.id} className="pick-wrap">
                {onToggle && <PickButton picked={!!picked?.has(c.id)} label={titleOf(c)} onToggle={() => onToggle(c)} />}
                <AlbumTile cake={c} title={titleOf(c)} item={isItem(c)} eager={i < 6} onOpen={() => onOpen(c)} />
              </li>
            ))}
          </ul>
        </>
      )}

      {!virtual && subfolders.length === 0 && photos.length === 0 && (
        section
          ? <EmptyState icon={<Gift size={30} />} title={`${here} coming soon`} text="Ask us on WhatsApp — we'll share what's available today." />
          : <EmptyState icon={<CakeSlice size={30} />} title="No photos here yet" text="Try another type of cake, or use “Own cake order”." />
      )}
      {folder === ALL && allCakes.length === 0 && (
        <EmptyState icon={<CakeSlice size={30} />} title="Cake photos coming soon" text="Use “Own cake order” to tell us your idea." />
      )}
      {folder === CUSTOM && subfolders.length === 0 && photos.length === 0 && best.length === 0 && (
        <p className="muted small center" style={{ marginTop: 12 }}>More cake photos are coming soon. Use “Own cake order” to tell us your idea.</p>
      )}
    </section>
  );
}

const EMOJI: [RegExp, string][] = [
  [/chocolate/i, "🍫"], [/decor|balloon|candle|party/i, "🎉"], [/hamper|gift/i, "🎁"], [/cookie|biscuit/i, "🍪"],
  [/pastr|pastry/i, "🧁"], [/brownie/i, "🟫"], [/bread|bun/i, "🍞"], [/flower|bouquet/i, "💐"], [/ice ?cream/i, "🍨"], [/donut|doughnut/i, "🍩"],
];
export function sectionEmoji(name: string): string {
  return EMOJI.find(([re]) => re.test(name))?.[1] ?? "🛍️";
}

function FolderTile({ name, countText, cover, sub, variant, emoji, onClick }: { name: string; countText: string; cover?: string; sub?: boolean; variant?: "hl" | "regular" | "custom" | "cakes"; emoji?: string; onClick: () => void }) {
  return (
    <button className={`folder-tile${variant ? ` ${variant}` : ""}`} onClick={onClick} aria-label={`${name}, ${countText}`}>
      {emoji && <span className="folder-emoji" aria-hidden="true">{emoji}</span>}
      <span className="folder-cover">{cover ? <img src={cover} alt="" loading="lazy" decoding="async" width={320} height={240} /> : <span className="ph-fallback">{variant === "hl" ? <Star size={30} /> : <CakeSlice size={30} />}</span>}</span>
      <span className="folder-body">
        <span className="folder-name">{name}</span>
        <span className="folder-count">{sub ? <Folder size={13} /> : null}{countText}</span>
      </span>
      <ChevronRight size={20} className="folder-go" />
    </button>
  );
}

export function AlbumTile({ cake, title, onOpen, eager, item }: { cake: PublicCake; title: string; onOpen: () => void; eager: boolean; item?: boolean }) {
  const photo = cake.photos[0];
  const src = mediaUrl(photo?.thumb ?? photo?.path);
  const from = cake.is_regular && cake.sizes?.length ? priceRange(cake.sizes).min : null;
  const tag = from !== null ? `From ${formatINR(from)}` : item ? null : `Min ${formatKg(cake.min_weight_kg)} kg`;
  return (
    <button className="album-tile" onClick={onOpen} aria-label={tag ? `${title}, ${tag}` : title}>
      {src ? <img src={src} alt="" width={480} height={480} loading={eager ? "eager" : "lazy"} decoding="async" /> : <div className="ph-fallback"><CakeSlice size={36} /></div>}
      {cake.badge && <span className="album-badge"><CakeBadge badge={cake.badge} /></span>}
      <span className="album-meta">
        {cake.code && <span className="album-code">{cake.code}</span>}
        {tag && <span className="album-min">{tag}</span>}
      </span>
    </button>
  );
}
