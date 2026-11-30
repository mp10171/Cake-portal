import { useEffect, useMemo, useState } from "react";
import { CakeSlice, ChevronRight, Folder, Home, Star, Wand2 } from "lucide-react";
import SpecialOrder from "./SpecialOrder";
import { RegularList } from "./RegularCakes";
import { mediaUrl } from "../../config";
import { formatKg } from "../../lib/format";
import { childrenOf, pathOf, subtreeIds, type FolderLike } from "../../lib/tree";
import type { PublicCake, PublicStore } from "../../lib/types";
import CakeBadge from "../../components/CakeBadge";
import EmptyState from "../../components/EmptyState";

const BEST = "__best";
export const SPECIAL = "__special";
export const REGULAR = "__regular";
export const CUSTOM = "__custom";

/**
 * Folder-style cake album for customers: Welcome → type of cake → sub-type → photos.
 * Each folder level is a browser-history entry, so the phone's back button goes up one level.
 */
export default function AlbumBrowser({ store, folders, cakes, regular, onOpen, titleOf }: {
  store: PublicStore; folders: FolderLike[]; cakes: PublicCake[]; regular: PublicCake[];
  onOpen: (c: PublicCake) => void; titleOf: (c: PublicCake) => string;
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
    window.scrollTo({ top: document.getElementById("album-top")?.offsetTop ?? 0, behavior: "smooth" });
  };

  // photos + cover per folder (whole sub-tree), hide empty folders from customers
  const stats = useMemo(() => {
    const m = new Map<string, { count: number; cover?: string }>();
    for (const f of folders) {
      const ids = subtreeIds(folders, f.id);
      const items = cakes.filter((c) => c.category_id && ids.has(c.category_id));
      const ph = items.find((c) => c.photos[0])?.photos[0];
      m.set(f.id, { count: items.length, cover: mediaUrl(ph?.thumb ?? ph?.path) });
    }
    return m;
  }, [folders, cakes]);

  const best = cakes.filter((c) => c.badge === "bestseller");
  // Main page = two boxes: Regular cakes | Customize cake designs (all folders live inside the second).
  const root = folder === null;
  const inCustom = folder !== null && folder !== REGULAR; // folders, best sellers, special order
  const level = folder === CUSTOM ? null : folder; // tree level shown inside "Customize"
  const virtual = folder === BEST || folder === SPECIAL || folder === REGULAR;
  const crumbs = level && !virtual ? pathOf(folders, level) : [];
  const subfolders = root || virtual ? [] : childrenOf(folders, level).filter((f) => (stats.get(f.id)?.count ?? 0) > 0);
  const photos = root || folder === SPECIAL || folder === REGULAR ? [] : folder === BEST ? best : cakes.filter((c) => (c.category_id ?? null) === level);
  const here = folder === BEST ? "⭐ Best sellers" : crumbs.at(-1)?.name;
  const firstPhoto = (list: PublicCake[]) => { const ph = list.find((c) => c.photos[0])?.photos[0]; return mediaUrl(ph?.thumb ?? ph?.path); };

  return (
    <section id="album-top" className="album-browser" aria-label="Cake album">
      {folder === null ? (
        <div className="welcome reveal">
          <p className="welcome-hi">Welcome to {store.name} 👋</p>
          <h2 className="welcome-q">How may I help you?</h2>
          <p className="welcome-select">Select type of cake 👇</p>
        </div>
      ) : (
        <nav className="crumbs" aria-label="You are here">
          <button className="crumb" onClick={() => open(null)}><Home size={16} />Home</button>
          {inCustom && (
            <span className="row" style={{ gap: 4 }}>
              <ChevronRight size={16} className="muted" />
              {folder === CUSTOM ? <strong className="crumb current">🎨 Customize cake designs</strong> : <button className="crumb" onClick={() => open(CUSTOM)}>🎨 Customize</button>}
            </span>
          )}
          {crumbs.map((c, i) => (
            <span key={c.id} className="row" style={{ gap: 4 }}>
              <ChevronRight size={16} className="muted" />
              {i < crumbs.length - 1 ? <button className="crumb" onClick={() => open(c.id)}>{c.name}</button> : <strong className="crumb current">{c.name}</strong>}
            </span>
          ))}
          {folder === BEST && <><ChevronRight size={16} className="muted" /><strong className="crumb current">⭐ Best sellers</strong></>}
          {folder === SPECIAL && <><ChevronRight size={16} className="muted" /><strong className="crumb current">✨ Special cake order</strong></>}
          {folder === REGULAR && <><ChevronRight size={16} className="muted" /><strong className="crumb current">🎂 Regular cakes</strong></>}
        </nav>
      )}

      {folder === SPECIAL && <SpecialOrder store={store} />}
      {folder === REGULAR && <RegularList cakes={regular} onOpen={onOpen} />}

      {folder === REGULAR && regular.length === 0 && (
        <EmptyState icon={<CakeSlice size={30} />} title="Regular cakes coming soon" text="Please look at “Customize cake designs”, or chat with us on WhatsApp." />
      )}

      {root && (
        <ul className="folder-grid home-boxes">
          <li><FolderTile name="🎂 Regular cakes" count={regular.length} cover={firstPhoto(regular)} regular onClick={() => open(REGULAR)} /></li>
          <li><FolderTile name="🎨 Customize cake designs" count={cakes.length} cover={firstPhoto(best.length ? best : cakes)} custom onClick={() => open(CUSTOM)} /></li>
        </ul>
      )}

      {(subfolders.length > 0 || folder === CUSTOM) && (
        <ul className="folder-grid">
          {folder === CUSTOM && best.length > 0 && (
            <li><FolderTile name="⭐ Best sellers" count={best.length} cover={mediaUrl(best[0].photos[0]?.thumb ?? best[0].photos[0]?.path)} highlight onClick={() => open(BEST)} /></li>
          )}
          {subfolders.map((f) => {
            const st = stats.get(f.id)!;
            return <li key={f.id}><FolderTile name={f.name} count={st.count} cover={st.cover} sub={childrenOf(folders, f.id).length > 0} onClick={() => open(f.id)} /></li>;
          })}
          {folder === CUSTOM && (
            <li><SpecialTile onClick={() => open(SPECIAL)} /></li>
          )}
        </ul>
      )}

      {photos.length > 0 && (
        <>
          {subfolders.length > 0 && <h3 className="h3" style={{ margin: "20px 0 10px" }}>{here ? `More ${here}` : "More cakes"}</h3>}
          <ul className="album-grid" style={{ marginTop: subfolders.length ? 0 : 12 }}>
            {photos.map((c, i) => (
              <li key={c.id}><AlbumTile cake={c} title={titleOf(c)} eager={i < 6} onOpen={() => onOpen(c)} /></li>
            ))}
          </ul>
        </>
      )}

      {folder !== null && folder !== CUSTOM && folder !== SPECIAL && folder !== REGULAR && subfolders.length === 0 && photos.length === 0 && (
        <EmptyState icon={<CakeSlice size={30} />} title="No photos here yet" text="Try another type of cake, or use “Special cake order” in Customize cake designs." />
      )}
      {folder === CUSTOM && subfolders.length === 0 && photos.length === 0 && best.length === 0 && (
        <p className="muted small center" style={{ marginTop: 12 }}>More cake photos are coming soon. Tap “Special cake order” to tell us your idea.</p>
      )}
    </section>
  );
}

function SpecialTile({ onClick }: { onClick: () => void }) {
  return (
    <button className="folder-tile special" onClick={onClick} aria-label="Special cake order — tell us your own design">
      <span className="folder-cover special-cover"><span className="special-inner"><Wand2 size={40} /><span>Custom design or photo cake</span></span></span>
      <span className="folder-body">
        <span className="folder-name">✨ Special cake order</span>
        <span className="folder-count">Your own design</span>
      </span>
      <ChevronRight size={20} className="folder-go" />
    </button>
  );
}

function FolderTile({ name, count, cover, sub, highlight, regular, custom, onClick }: { name: string; count: number; cover?: string; sub?: boolean; highlight?: boolean; regular?: boolean; custom?: boolean; onClick: () => void }) {
  const countText = regular ? (count ? `${count} cake${count === 1 ? "" : "s"} · sizes & prices` : "Coming soon")
    : custom ? "All designs · special order" : `${count} photo${count === 1 ? "" : "s"}`;
  return (
    <button className={`folder-tile${highlight ? " hl" : ""}${regular ? " regular" : ""}${custom ? " custom" : ""}`} onClick={onClick} aria-label={`${name}, ${countText}`}>
      <span className="folder-cover">{cover ? <img src={cover} alt="" loading="lazy" decoding="async" width={320} height={240} /> : <span className="ph-fallback">{highlight ? <Star size={30} /> : <CakeSlice size={30} />}</span>}</span>
      <span className="folder-body">
        <span className="folder-name">{name}</span>
        <span className="folder-count">{sub || custom ? <Folder size={13} /> : null}{countText}</span>
      </span>
      <ChevronRight size={20} className="folder-go" />
    </button>
  );
}

export function AlbumTile({ cake, title, onOpen, eager }: { cake: PublicCake; title: string; onOpen: () => void; eager: boolean }) {
  const photo = cake.photos[0];
  const src = mediaUrl(photo?.thumb ?? photo?.path);
  return (
    <button className="album-tile" onClick={onOpen} aria-label={`${title}, minimum ${formatKg(cake.min_weight_kg)} kg`}>
      {src ? <img src={src} alt="" width={480} height={480} loading={eager ? "eager" : "lazy"} decoding="async" /> : <div className="ph-fallback"><CakeSlice size={36} /></div>}
      {cake.badge && <span className="album-badge"><CakeBadge badge={cake.badge} /></span>}
      <span className="album-meta">
        {cake.code && <span className="album-code">{cake.code}</span>}
        <span className="album-min">Min {formatKg(cake.min_weight_kg)} kg</span>
      </span>
    </button>
  );
}
