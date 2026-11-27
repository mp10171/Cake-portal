import { useCallback, useEffect, useState } from "react";
import type { StoreProps } from "./AdminApp";
import type { Cake, CakePhoto, Category } from "../../lib/types";
import { errMsg, removeMedia, supabase, uid, uploadMedia } from "../../lib/supabase";
import { makeCakeImages } from "../../lib/image";
import { formatINR, formatKg } from "../../lib/format";
import { mediaUrl, PLANS } from "../../config";
import { CakeIcon, PlusIcon } from "../../components/Icons";
import EggTag from "../../components/EggTag";
import Sheet from "../../components/Sheet";
import { useToast } from "../../components/Toast";

export default function CakesTab({ store }: StoreProps) {
  const [cakes, setCakes] = useState<Cake[] | null>(null);
  const [cats, setCats] = useState<Category[]>([]);
  const [editing, setEditing] = useState<Cake | "new" | null>(null);
  const [filter, setFilter] = useState("");
  const toast = useToast();

  const load = useCallback(async () => {
    const [c, k] = await Promise.all([
      supabase.from("cakes").select("*, cake_photos(*)").eq("store_id", store.id).order("sort_order").order("name"),
      supabase.from("categories").select("*").eq("store_id", store.id).order("sort_order"),
    ]);
    if (c.error) return toast.show(errMsg(c.error));
    setCakes((c.data as Cake[]).map((x) => ({ ...x, cake_photos: (x.cake_photos ?? []).sort((a, b) => a.sort_order - b.sort_order) })));
    setCats((k.data as Category[]) ?? []);
  }, [store.id, toast.show]);

  useEffect(() => { void load(); }, [load]);

  async function toggleVisible(c: Cake) {
    setCakes((list) => list?.map((x) => (x.id === c.id ? { ...x, is_visible: !c.is_visible } : x)) ?? null);
    const { error } = await supabase.from("cakes").update({ is_visible: !c.is_visible }).eq("id", c.id);
    if (error) { toast.show(errMsg(error)); void load(); }
  }

  const catName = (id: string | null) => cats.find((c) => c.id === id)?.name ?? "Uncategorised";
  const shown = (cakes ?? []).filter((c) => !filter || c.name.toLowerCase().includes(filter.toLowerCase()));

  return (
    <section className="stack">
      <div className="row">
        <h1 style={{ fontSize: 22 }}>Cakes</h1>
        <span className="spacer" />
        <button className="btn primary" onClick={() => setEditing("new")}><PlusIcon /> Add cake</button>
      </div>
      {cakes && cakes.some((c) => c.is_sample) && (
        <p className="banner info small">Items marked <strong>Sample</strong> came with the starter menu. Edit their price and photos, or delete them.</p>
      )}
      {cakes && cakes.length > 6 && (
        <input className="input" type="search" placeholder="Find a cake…" value={filter} onChange={(e) => setFilter(e.target.value)} aria-label="Find a cake" />
      )}
      {!cakes ? <div className="spinner" role="status" aria-label="Loading" /> : cakes.length === 0 ? (
        <div className="empty card">No cakes yet. Tap “Add cake” to create your first one.</div>
      ) : (
        <div className="list">
          {shown.map((c) => {
            const p = c.cake_photos?.[0];
            return (
              <div key={c.id} className="card list-item">
                <button className="btn ghost" style={{ padding: 0, flex: 1, justifyContent: "flex-start", textAlign: "left", minWidth: 0 }} onClick={() => setEditing(c)}>
                  {p ? <img className="thumb" src={mediaUrl(p.thumb_path ?? p.path)} alt="" loading="lazy" width={56} height={56} /> : <span className="thumb"><CakeIcon /></span>}
                  <span className="li-main">
                    <span className="t" style={{ display: "block" }}>{c.name}</span>
                    <span className="small muted" style={{ display: "block" }}>{formatINR(c.price_per_kg)}/kg · min {formatKg(c.min_weight_kg)} kg · {catName(c.category_id)}</span>
                    <span className="row wrap" style={{ gap: 4, marginTop: 2 }}>
                      <EggTag eggless={c.is_eggless} />
                      {c.is_featured && <span className="tag neutral">★ Featured</span>}
                      {c.is_sample && <span className="tag neutral">Sample</span>}
                      {!c.is_visible && <span className="tag egg">Hidden</span>}
                    </span>
                  </span>
                </button>
                <label className="check" title="Show on menu">
                  <input type="checkbox" checked={c.is_visible} onChange={() => toggleVisible(c)} aria-label={`Show ${c.name} on menu`} />
                </label>
              </div>
            );
          })}
        </div>
      )}
      {editing && (
        <CakeForm
          storeId={store.id}
          photoLimit={PLANS[store.plan].photos}
          cake={editing === "new" ? null : editing}
          categories={cats}
          onClose={() => setEditing(null)}
          onSaved={(msg) => { setEditing(null); toast.show(msg); void load(); }}
        />
      )}
      {toast.node}
    </section>
  );
}

type PhotoItem = { kind: "existing"; photo: CakePhoto; preview: string } | { kind: "new"; key: string; file: File; preview: string };

function CakeForm({ storeId, photoLimit, cake, categories, onClose, onSaved }: {
  storeId: string; photoLimit: number; cake: Cake | null; categories: Category[];
  onClose: () => void; onSaved: (msg: string) => void;
}) {
  const [f, setF] = useState({
    name: cake?.name ?? "",
    category_id: cake?.category_id ?? categories[0]?.id ?? "",
    flavour: cake?.flavour ?? "",
    description: cake?.description ?? "",
    price_per_kg: cake ? String(cake.price_per_kg) : "",
    min_weight_kg: cake ? String(cake.min_weight_kg) : "0.5",
    is_eggless: cake?.is_eggless ?? true,
    is_featured: cake?.is_featured ?? false,
    is_visible: cake?.is_visible ?? true,
  });
  const [photos, setPhotos] = useState<PhotoItem[]>(() =>
    (cake?.cake_photos ?? []).map((p) => ({ kind: "existing", photo: p, preview: mediaUrl(p.thumb_path ?? p.path)! })),
  );
  const [removed, setRemoved] = useState<CakePhoto[]>([]);
  const [busy, setBusy] = useState<string | null>(null);
  const [err, setErr] = useState<string | null>(null);

  useEffect(() => () => photos.forEach((p) => p.kind === "new" && URL.revokeObjectURL(p.preview)), []); // eslint-disable-line react-hooks/exhaustive-deps

  const set = <K extends keyof typeof f>(k: K, v: (typeof f)[K]) => setF((s) => ({ ...s, [k]: v }));

  function addFiles(files: FileList | null) {
    if (!files) return;
    const room = photoLimit - photos.length;
    const list = Array.from(files).filter((x) => x.type.startsWith("image/")).slice(0, Math.max(0, room));
    if (files.length > room) setErr(`Your plan allows ${photoLimit} photos per cake.`);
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
    if (!(price >= 0)) return setErr("Enter a valid price per kg");
    if (!(min >= 0.5)) return setErr("Minimum weight must be at least 0.5 kg");

    const row = {
      store_id: storeId,
      name: f.name.trim(),
      category_id: f.category_id || null,
      flavour: f.flavour.trim() || null,
      description: f.description.trim() || null,
      price_per_kg: price,
      min_weight_kg: min,
      is_eggless: f.is_eggless,
      is_featured: f.is_featured,
      is_visible: f.is_visible,
      is_sample: false,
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

      for (let i = 0; i < photos.length; i++) {
        const item = photos[i];
        if (item.kind === "existing") {
          if (item.photo.sort_order !== i) await supabase.from("cake_photos").update({ sort_order: i }).eq("id", item.photo.id);
          continue;
        }
        setBusy(`Uploading photo ${i + 1} of ${photos.length}…`);
        const { full, thumb } = await makeCakeImages(item.file);
        const base = `${storeId}/cakes/${cakeId}/${uid()}`;
        await uploadMedia(`${base}.jpg`, full);
        await uploadMedia(`${base}_t.jpg`, thumb);
        const { error } = await supabase.from("cake_photos").insert({ store_id: storeId, cake_id: cakeId, path: `${base}.jpg`, thumb_path: `${base}_t.jpg`, sort_order: i });
        if (error) { await removeMedia([`${base}.jpg`, `${base}_t.jpg`]); throw error; }
      }
      onSaved(cake ? "Cake updated" : "Cake added");
    } catch (e2) {
      setErr(errMsg(e2));
    } finally {
      setBusy(null);
    }
  }

  async function del() {
    if (!cake || !confirm(`Delete “${cake.name}”? This cannot be undone.`)) return;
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
          {cake && <button type="button" className="btn danger" onClick={del} disabled={!!busy}>Delete</button>}
          <span className="spacer" />
          <button type="submit" form="cake-form" className="btn primary" disabled={!!busy}>{busy ?? "Save cake"}</button>
        </div>
      }>
      <form id="cake-form" className="sheet-body stack" onSubmit={save}>
        <h2 style={{ fontSize: 22 }}>{cake ? "Edit cake" : "Add cake"}</h2>
        <label className="field"><span>Cake name *</span>
          <input className="input" required maxLength={80} value={f.name} onChange={(e) => set("name", e.target.value)} placeholder="e.g. Belgian Chocolate / ચોકલેટ કેક" />
        </label>
        <div className="grid-2 collapse">
          <label className="field"><span>Category</span>
            <select className="input" value={f.category_id} onChange={(e) => set("category_id", e.target.value)}>
              <option value="">Uncategorised</option>
              {categories.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
            </select>
          </label>
          <label className="field"><span>Flavour</span>
            <input className="input" maxLength={60} value={f.flavour} onChange={(e) => set("flavour", e.target.value)} placeholder="e.g. Pineapple" />
          </label>
          <label className="field"><span>Price per kg (₹) *</span>
            <input className="input" required type="number" inputMode="decimal" min={0} step="1" value={f.price_per_kg} onChange={(e) => set("price_per_kg", e.target.value)} />
          </label>
          <label className="field"><span>Minimum weight (kg) *</span>
            <select className="input" value={f.min_weight_kg} onChange={(e) => set("min_weight_kg", e.target.value)}>
              {[0.5, 1, 1.5, 2, 2.5, 3, 4, 5, 6, 8, 10].map((w) => <option key={w} value={String(w)}>{formatKg(w)} kg</option>)}
              {![0.5, 1, 1.5, 2, 2.5, 3, 4, 5, 6, 8, 10].includes(Number(f.min_weight_kg)) && <option value={f.min_weight_kg}>{f.min_weight_kg} kg</option>}
            </select>
          </label>
        </div>
        <label className="field"><span>Description / requirements</span>
          <textarea className="input" maxLength={1000} value={f.description} onChange={(e) => set("description", e.target.value)} placeholder="Layers, cream, shape, notice needed…" />
        </label>
        <div className="seg" role="group" aria-label="Egg or eggless">
          <button type="button" aria-pressed={f.is_eggless} onClick={() => set("is_eggless", true)}>Eggless</button>
          <button type="button" aria-pressed={!f.is_eggless} onClick={() => set("is_eggless", false)}>With egg</button>
        </div>
        <label className="check"><input type="checkbox" checked={f.is_featured} onChange={(e) => set("is_featured", e.target.checked)} /> Featured (shown first)</label>
        <label className="check"><input type="checkbox" checked={f.is_visible} onChange={(e) => set("is_visible", e.target.checked)} /> Show on menu</label>

        <div>
          <div className="row"><strong>Photos</strong><span className="small muted">{photos.length}/{photoLimit} · first photo is the cover</span></div>
          <div className="photos" style={{ marginTop: 8 }}>
            {photos.map((p, i) => (
              <div key={p.kind === "new" ? p.key : p.photo.id} className="photo-tile">
                <img src={p.preview} alt={`Photo ${i + 1}`} />
                <div className="acts">
                  <button type="button" aria-label="Move left" onClick={() => movePhoto(i, -1)} disabled={i === 0}>‹</button>
                  <button type="button" aria-label="Remove photo" onClick={() => removePhoto(i)}>✕</button>
                  <button type="button" aria-label="Move right" onClick={() => movePhoto(i, 1)} disabled={i === photos.length - 1}>›</button>
                </div>
              </div>
            ))}
            {photos.length < photoLimit && (
              <label className="upload-tile">
                <input type="file" accept="image/*" multiple className="sr-only" onChange={(e) => { addFiles(e.target.files); e.target.value = ""; }} />
                <span><PlusIcon /><br />Add photo</span>
              </label>
            )}
          </div>
          <p className="small muted">Photos are resized to 1200px on your phone before upload. Use only your own photos.</p>
        </div>
        {err && <p className="banner err" role="alert">{err}</p>}
      </form>
    </Sheet>
  );
}
