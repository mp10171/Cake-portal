import { useCallback, useEffect, useState } from "react";
import { Camera, CakeSlice, ChevronLeft, ChevronRight, Crop, ImagePlus, Plus, Search, Star, Trash2, X } from "lucide-react";
import type { StoreProps } from "./AdminApp";
import type { Cake, CakePhoto, Category } from "../../lib/types";
import { errMsg, removeMedia, supabase, uid, uploadMedia } from "../../lib/supabase";
import { makeCakeImages } from "../../lib/image";
import PhotoEditor from "../../components/PhotoEditor";
import { watermarkFor } from "../../lib/protect";
import { formatINR, formatKg } from "../../lib/format";
import { mediaUrl, PLANS } from "../../config";
import CakeBadge from "../../components/CakeBadge";
import { BADGES, FLAVOURS, type Badge } from "../../lib/flavours";
import { pathLabel } from "../../lib/tree";
import { FolderSelect } from "./AlbumTab";
import Sheet from "../../components/Sheet";
import EmptyState from "../../components/EmptyState";
import { useFeedback } from "../../components/Feedback";

export default function CakesTab({ store, go }: StoreProps) {
  const [cakes, setCakes] = useState<Cake[] | null>(null);
  const [cats, setCats] = useState<Category[]>([]);
  const [editing, setEditing] = useState<Cake | "new" | null>(null);
  const [filter, setFilter] = useState("");
  const { toast } = useFeedback();

  const load = useCallback(async () => {
    const [c, k] = await Promise.all([
      supabase.from("cakes").select("*, cake_photos(*)").eq("store_id", store.id).order("sort_order").order("name"),
      supabase.from("categories").select("*").eq("store_id", store.id).order("sort_order"),
    ]);
    if (c.error) return toast(errMsg(c.error), "err");
    setCakes((c.data as Cake[]).map((x) => ({ ...x, cake_photos: (x.cake_photos ?? []).sort((a, b) => a.sort_order - b.sort_order) })));
    setCats((k.data as Category[]) ?? []);
  }, [store.id, toast]);

  useEffect(() => { void load(); }, [load]);

  async function toggleVisible(c: Cake) {
    setCakes((list) => list?.map((x) => (x.id === c.id ? { ...x, is_visible: !c.is_visible } : x)) ?? null);
    const { error } = await supabase.from("cakes").update({ is_visible: !c.is_visible }).eq("id", c.id);
    if (error) { toast(errMsg(error), "err"); void load(); }
    else toast(c.is_visible ? `“${c.name}” hidden from menu` : `“${c.name}” is now on the menu`);
  }

  const catName = (id: string | null) => pathLabel(cats, id) || "Uncategorised";
  const shown = (cakes ?? []).filter((c) => !filter || c.name.toLowerCase().includes(filter.toLowerCase()));

  return (
    <section className="stack">
      <div className="page-head">
        <h1 className="h1">Cakes</h1>
        <button className="btn sm" onClick={() => go("categories")}>Categories</button>
        <button className="btn primary" onClick={() => setEditing("new")}><Plus size={18} />Add cake</button>
      </div>
      {cakes && cakes.some((c) => c.is_sample) && (
        <p className="banner butter small"><Star size={18} /><span>Items marked <strong>Sample</strong> came with your starter menu. Edit the price and photos, or delete them.</span></p>
      )}
      {cakes && cakes.length > 6 && (
        <label className="input-icon"><span className="sr-only">Find a cake</span><Search size={18} />
          <input className="input" type="search" placeholder="Find a cake…" value={filter} onChange={(e) => setFilter(e.target.value)} />
        </label>
      )}
      {!cakes ? (
        <div className="list">{[1, 2, 3].map((i) => <div key={i} className="skel" style={{ height: 84, borderRadius: 16 }} />)}</div>
      ) : cakes.length === 0 ? (
        <div className="card"><EmptyState icon={<CakeSlice size={30} />} title="No cakes yet" text="Add your first cake with a photo, price per kg and minimum weight."
          action={<button className="btn primary" onClick={() => setEditing("new")}><Plus size={18} />Add cake</button>} /></div>
      ) : (
        <div className="list">
          {shown.map((c) => {
            const p = c.cake_photos?.[0];
            return (
              <div key={c.id} className="card list-item">
                <button className="li-btn" onClick={() => setEditing(c)} aria-label={`Edit ${c.name}`}>
                  {p ? <img className="thumb" src={mediaUrl(p.thumb_path ?? p.path)} alt="" loading="lazy" width={64} height={64} /> : <span className="thumb"><CakeSlice size={24} /></span>}
                  <span className="li-main">
                    <span className="li-title">{c.name}</span>
                    <span className="small muted">{formatINR(c.price_per_kg)}/kg · min {formatKg(c.min_weight_kg)} kg · {catName(c.category_id)}</span>
                    <span className="row wrap" style={{ gap: 4 }}>
                      <CakeBadge badge={c.badge} />
                      {c.is_featured && <span className="tag neutral"><Star size={12} />Featured</span>}
                      {c.is_sample && <span className="tag neutral">Sample</span>}
                      {!c.is_visible && <span className="tag egg">Hidden</span>}
                    </span>
                  </span>
                </button>
                <label className="switch" title={c.is_visible ? "Shown on menu" : "Hidden"}>
                  <input type="checkbox" checked={c.is_visible} onChange={() => toggleVisible(c)} aria-label={`Show ${c.name} on menu`} />
                  <span />
                </label>
              </div>
            );
          })}
        </div>
      )}
      {editing && (
        <CakeForm
          storeId={store.id}
          watermark={watermarkFor(store)}
          photoLimit={PLANS[store.plan].photos}
          cake={editing === "new" ? null : editing}
          categories={cats}
          usedFlavours={[...new Set((cakes ?? []).map((c) => c.flavour).filter((x): x is string => !!x))]}
          onClose={() => setEditing(null)}
          onSaved={(msg) => { setEditing(null); toast(msg); void load(); }}
        />
      )}
    </section>
  );
}

type PhotoItem = { kind: "existing"; photo: CakePhoto; preview: string } | { kind: "new"; key: string; file: File; preview: string; edited?: Blob };
const WEIGHTS = [0.5, 1, 1.5, 2, 2.5, 3, 4, 5, 6, 8, 10];

function CakeForm({ storeId, watermark, photoLimit, cake, categories, usedFlavours, onClose, onSaved }: {
  storeId: string; watermark?: string; photoLimit: number; cake: Cake | null; categories: Category[]; usedFlavours: string[];
  onClose: () => void; onSaved: (msg: string) => void;
}) {
  const { confirm, toast } = useFeedback();
  const [f, setF] = useState({
    name: cake?.name ?? "",
    category_id: cake?.category_id ?? categories[0]?.id ?? "",
    flavour: cake?.flavour ?? "",
    description: cake?.description ?? "",
    price_per_kg: cake ? String(cake.price_per_kg) : "",
    min_weight_kg: cake ? String(Number(cake.min_weight_kg)) : "0.5",
    is_featured: cake?.is_featured ?? false,
    is_visible: cake?.is_visible ?? true,
    badge: (cake?.badge ?? "") as Badge | "",
  });
  // Flavour dropdown: standard list + this shop's own flavours; "Other…" switches to free text
  const flavourOptions = [...new Set([...FLAVOURS, ...usedFlavours])].sort((a, b) => a.localeCompare(b));
  const [customFlavour, setCustomFlavour] = useState(() => !!cake?.flavour && !flavourOptions.includes(cake.flavour));
  const [photos, setPhotos] = useState<PhotoItem[]>(() =>
    (cake?.cake_photos ?? []).map((p) => ({ kind: "existing", photo: p, preview: mediaUrl(p.thumb_path ?? p.path)! })),
  );
  const [removed, setRemoved] = useState<CakePhoto[]>([]);
  const [busy, setBusy] = useState<string | null>(null);
  const [err, setErr] = useState<string | null>(null);
  const [drag, setDrag] = useState(false);
  const [adjust, setAdjust] = useState<{ key: string; src: string } | null>(null);

  useEffect(() => () => photos.forEach((p) => p.kind === "new" && URL.revokeObjectURL(p.preview)), []); // eslint-disable-line react-hooks/exhaustive-deps

  const set = <K extends keyof typeof f>(k: K, v: (typeof f)[K]) => setF((s) => ({ ...s, [k]: v }));

  function addFiles(files: FileList | File[] | null) {
    if (!files) return;
    const images = Array.from(files).filter((x) => x.type.startsWith("image/"));
    const room = photoLimit - photos.length;
    if (images.length > room) toast(`Your plan allows ${photoLimit} photos per cake.`, "err");
    const list = images.slice(0, Math.max(0, room));
    setPhotos((p) => [...p, ...list.map((file) => ({ kind: "new" as const, key: uid(), file, preview: URL.createObjectURL(file) }))]);
  }

  function removePhoto(i: number) {
    const item = photos[i];
    if (item.kind === "existing") setRemoved((r) => [...r, item.photo]);
    else URL.revokeObjectURL(item.preview);
    setPhotos((p) => p.filter((_, j) => j !== i));
  }

  function movePhoto(i: number, dir: -1 | 1) {
    setPhotos((p) => {
      const j = i + dir;
      if (j < 0 || j >= p.length) return p;
      const n = [...p];
      [n[i], n[j]] = [n[j], n[i]];
      return n;
    });
  }

  async function save(e: React.FormEvent) {
    e.preventDefault();
    setErr(null);
    const price = Number(f.price_per_kg);
    const min = Math.round(Number(f.min_weight_kg) * 2) / 2;
    if (!f.name.trim()) return setErr("Enter the cake name");
    if (f.price_per_kg === "" || !(price >= 0)) return setErr("Enter a valid price per kg");
    if (!(min >= 0.5)) return setErr("Minimum weight must be at least 0.5 kg");

    const row = {
      store_id: storeId, name: f.name.trim(), category_id: f.category_id || null,
      flavour: f.flavour.trim() || null, description: f.description.trim() || null,
      price_per_kg: price, min_weight_kg: min,
      is_featured: f.is_featured, is_visible: f.is_visible, is_sample: false, badge: f.badge || null,
    };

    try {
      setBusy("Saving…");
      let cakeId = cake?.id;
      if (cakeId) {
        const { error } = await supabase.from("cakes").update(row).eq("id", cakeId);
        if (error) throw error;
      } else {
        const { data, error } = await supabase.from("cakes").insert(row).select("id").single();
        if (error) throw error;
        cakeId = data.id as string;
      }

      if (removed.length) {
        const { error } = await supabase.from("cake_photos").delete().in("id", removed.map((p) => p.id));
        if (error) throw error;
        await removeMedia(removed.flatMap((p) => [p.path, p.thumb_path]));
      }

      const newCount = photos.filter((p) => p.kind === "new").length;
      let uploaded = 0;
      for (let i = 0; i < photos.length; i++) {
        const item = photos[i];
        if (item.kind === "existing") {
          if (item.photo.sort_order !== i) await supabase.from("cake_photos").update({ sort_order: i }).eq("id", item.photo.id);
          continue;
        }
        setBusy(`Uploading photo ${++uploaded} of ${newCount}…`);
        const { full, thumb } = await makeCakeImages(item.edited ?? item.file, watermark);
        const base = `${storeId}/cakes/${cakeId}/${uid()}`;
        await uploadMedia(`${base}.jpg`, full);
        await uploadMedia(`${base}_t.jpg`, thumb);
        const { error } = await supabase.from("cake_photos").insert({ store_id: storeId, cake_id: cakeId, path: `${base}.jpg`, thumb_path: `${base}_t.jpg`, sort_order: i, watermarked: !!watermark });
        if (error) { await removeMedia([`${base}.jpg`, `${base}_t.jpg`]); throw error; }
      }
      onSaved(cake ? "Cake saved" : "Cake added to your menu");
    } catch (e2) {
      setErr(errMsg(e2));
    } finally {
      setBusy(null);
    }
  }

  async function del() {
    if (!cake) return;
    const ok = await confirm({ title: `Delete “${cake.name}”?`, message: "The cake and its photos will be removed from your menu. This cannot be undone.", confirmLabel: "Delete", danger: true });
    if (!ok) return;
    setBusy("Deleting…");
    const paths = (cake.cake_photos ?? []).flatMap((p) => [p.path, p.thumb_path]);
    const { error } = await supabase.from("cakes").delete().eq("id", cake.id);
    setBusy(null);
    if (error) return setErr(errMsg(error));
    await removeMedia(paths);
    onSaved("Cake deleted");
  }

  return (
    <Sheet onClose={onClose} label={cake ? "Edit cake" : "Add cake"}
      footer={
        <div className="row">
          {cake && <button type="button" className="btn danger" onClick={del} disabled={!!busy}><Trash2 size={18} />Delete</button>}
          <span className="spacer" />
          <button type="submit" form="cake-form" className="btn primary" disabled={!!busy}>{busy ?? (cake ? "Save changes" : "Add cake")}</button>
        </div>
      }>
      <form id="cake-form" className="sheet-body stack" onSubmit={save}>
        <h2 className="h2">{cake ? "Edit cake" : "Add a cake"}</h2>

        <div className="stack tight">
          <div className="row between"><span className="label">Photos</span><span className="xs muted">{photos.length}/{photoLimit} · first photo is the cover</span></div>
          {photos.length > 0 && (
            <div className="photos">
              {photos.map((p, i) => (
                <div key={p.kind === "new" ? p.key : p.photo.id} className="photo-tile">
                  <img src={p.preview} alt={`Photo ${i + 1}`} />
                  {i === 0 && <span className="tag butter cover">Cover</span>}
                  <div className="acts">
                    <button type="button" aria-label="Move photo left" onClick={() => movePhoto(i, -1)} disabled={i === 0}><ChevronLeft size={20} /></button>
                    {p.kind === "new" && <button type="button" aria-label="Adjust photo (crop, zoom)" onClick={() => setAdjust({ key: p.key, src: URL.createObjectURL(p.file) })}><Crop size={18} /></button>}
                    <button type="button" aria-label="Remove photo" onClick={() => removePhoto(i)}><X size={20} /></button>
                    <button type="button" aria-label="Move photo right" onClick={() => movePhoto(i, 1)} disabled={i === photos.length - 1}><ChevronRight size={20} /></button>
                  </div>
                </div>
              ))}
            </div>
          )}
          {photos.length < photoLimit && (
            <label className={`dropzone${drag ? " drag" : ""}`}
              onDragOver={(e) => { e.preventDefault(); setDrag(true); }}
              onDragLeave={() => setDrag(false)}
              onDrop={(e) => { e.preventDefault(); setDrag(false); addFiles(e.dataTransfer.files); }}>
              <input type="file" accept="image/*" multiple className="sr-only" onChange={(e) => { addFiles(e.target.files); e.target.value = ""; }} />
              <ImagePlus size={28} />
              <span>Drop photos here or <u>tap to choose</u></span>
              <span className="xs" style={{ fontWeight: 400 }}>Resized to 1200px on your phone before upload · your own photos only</span>
            </label>
          )}
          {photos.length < photoLimit && (
            <label className="btn camera-btn">
              <input type="file" accept="image/*" capture="environment" className="sr-only" onChange={(e) => { addFiles(e.target.files); e.target.value = ""; }} />
              <Camera size={20} />Take photo with camera
            </label>
          )}
        </div>

        <label className="field"><span>Cake name *</span>
          <input className="input" required maxLength={80} value={f.name} onChange={(e) => set("name", e.target.value)} placeholder="e.g. Belgian Chocolate / ચોકલેટ કેક" />
        </label>
        <div className="grid-2 collapse">
          <label className="field"><span>Price per kg (₹) *</span>
            <input className="input" required type="number" inputMode="decimal" min={0} step="1" value={f.price_per_kg} onChange={(e) => set("price_per_kg", e.target.value)} />
          </label>
          <label className="field"><span>Minimum weight *</span>
            <select className="input" value={f.min_weight_kg} onChange={(e) => set("min_weight_kg", e.target.value)}>
              {WEIGHTS.map((w) => <option key={w} value={String(w)}>{formatKg(w)} kg</option>)}
              {!WEIGHTS.includes(Number(f.min_weight_kg)) && <option value={f.min_weight_kg}>{f.min_weight_kg} kg</option>}
            </select>
          </label>
          <label className="field"><span>Category</span>
            <FolderSelect cats={categories} value={f.category_id} onChange={(v) => set("category_id", v)} allowNone />
          </label>
          <label className="field"><span>Flavour</span>
            {customFlavour ? (
              <div className="row">
                <input className="input" maxLength={60} autoFocus value={f.flavour} onChange={(e) => set("flavour", e.target.value)} placeholder="Type flavour, e.g. Anjeer" />
                <button type="button" className="btn sm ghost" onClick={() => { setCustomFlavour(false); set("flavour", ""); }}>List</button>
              </div>
            ) : (
              <select className="input" value={f.flavour} onChange={(e) => {
                if (e.target.value === "__other") { setCustomFlavour(true); set("flavour", ""); } else set("flavour", e.target.value);
              }}>
                <option value="">— Choose flavour —</option>
                {flavourOptions.map((x) => <option key={x} value={x}>{x}</option>)}
                <option value="__other">Other… (type your own)</option>
              </select>
            )}
          </label>
        </div>
        <label className="field"><span>Description / requirements</span>
          <textarea className="input" maxLength={1000} value={f.description} onChange={(e) => set("description", e.target.value)} placeholder="Layers, cream, shape, notice needed…" />
        </label>
        <div className="field">
          <span className="label">Badge on menu</span>
          <div className="seg" role="group" aria-label="Badge on menu">
            <button type="button" aria-pressed={f.badge === ""} onClick={() => set("badge", "")}>None</button>
            <button type="button" aria-pressed={f.badge === "bestseller"} onClick={() => set("badge", "bestseller")}>{BADGES.bestseller.emoji} {BADGES.bestseller.label}</button>
            <button type="button" aria-pressed={f.badge === "recommended"} onClick={() => set("badge", "recommended")}>{BADGES.recommended.emoji} {BADGES.recommended.label}</button>
          </div>
        </div>
        <div className="card" style={{ padding: "4px 16px", boxShadow: "none" }}>
          <label className="check" style={{ justifyContent: "space-between" }}><span>Featured (shown first)</span>
            <span className="switch"><input type="checkbox" checked={f.is_featured} onChange={(e) => set("is_featured", e.target.checked)} /><span /></span></label>
          <label className="check" style={{ justifyContent: "space-between", borderTop: "1px solid var(--border)" }}><span>Show on menu</span>
            <span className="switch"><input type="checkbox" checked={f.is_visible} onChange={(e) => set("is_visible", e.target.checked)} /><span /></span></label>
        </div>
        {err && <p className="banner err" role="alert">{err}</p>}
      </form>
      {adjust && (
        <PhotoEditor src={adjust.src} onCancel={() => setAdjust(null)}
          onSave={(blob) => {
            setPhotos((cur) => cur.map((x) => (x.kind === "new" && x.key === adjust.key ? { ...x, edited: blob, preview: URL.createObjectURL(blob) } : x)));
            setAdjust(null);
          }} />
      )}
    </Sheet>
  );
}
