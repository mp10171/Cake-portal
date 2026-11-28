import { useCallback, useEffect, useState } from "react";
import { CakeSlice, EyeOff, ImagePlus, Images, RefreshCw, Trash2, X } from "lucide-react";
import type { StoreProps } from "./AdminApp";
import type { Cake, Category } from "../../lib/types";
import { errMsg, removeMedia, supabase, uid, uploadMedia } from "../../lib/supabase";
import { makeCakeImages } from "../../lib/image";
import { formatKg } from "../../lib/format";
import { mediaUrl } from "../../config";
import { BADGES, type Badge } from "../../lib/flavours";
import Sheet from "../../components/Sheet";
import EmptyState from "../../components/EmptyState";
import CakeBadge from "../../components/CakeBadge";
import { useFeedback } from "../../components/Feedback";

const WEIGHTS = [0.5, 1, 1.5, 2, 2.5, 3, 4, 5, 6, 8, 10];
const MAX_BATCH = 30;

/** Photo-album mode: category-wise cake photos with a minimum kg. No names, prices or flavours. */
export default function AlbumTab({ store, go }: StoreProps) {
  const [cakes, setCakes] = useState<Cake[] | null>(null);
  const [cats, setCats] = useState<Category[]>([]);
  const [adding, setAdding] = useState<string | null>(null); // category id to preselect, or "" for none
  const [editing, setEditing] = useState<Cake | null>(null);
  const { toast, confirm } = useFeedback();

  const load = useCallback(async () => {
    const [c, k] = await Promise.all([
      supabase.from("cakes").select("*, cake_photos(*)").eq("store_id", store.id).order("created_at", { ascending: false }),
      supabase.from("categories").select("*").eq("store_id", store.id).order("sort_order"),
    ]);
    if (c.error) return toast(errMsg(c.error), "err");
    setCakes((c.data as Cake[]).map((x) => ({ ...x, cake_photos: (x.cake_photos ?? []).sort((a, b) => a.sort_order - b.sort_order) })));
    setCats((k.data as Category[]) ?? []);
  }, [store.id, toast]);
  useEffect(() => { void load(); }, [load]);

  const samples = (cakes ?? []).filter((c) => c.is_sample);
  async function removeSamples() {
    const ok = await confirm({ title: `Remove ${samples.length} starter sample cakes?`, message: "These came with the template and have no photos. Your own photos are not affected.", confirmLabel: "Remove", danger: true });
    if (!ok) return;
    const { error } = await supabase.from("cakes").delete().in("id", samples.map((s) => s.id));
    if (error) return toast(errMsg(error), "err");
    toast("Sample cakes removed");
    void load();
  }

  const groups = [
    ...cats.map((c) => ({ id: c.id, name: c.name, items: (cakes ?? []).filter((x) => x.category_id === c.id && !x.is_sample) })),
    { id: "", name: "No category", items: (cakes ?? []).filter((x) => !x.category_id && !x.is_sample) },
  ];
  const total = groups.reduce((n, g) => n + g.items.length, 0);

  return (
    <section className="stack">
      <div className="page-head">
        <h1 className="h1">Cake album</h1>
        <button className="btn sm" onClick={() => go("categories")}>Categories</button>
        <button className="btn primary" onClick={() => setAdding(cats[0]?.id ?? "")}><ImagePlus size={18} />Add photos</button>
      </div>
      <p className="muted">Customers see your photos category-wise with the design code and minimum kg, and send the photo to you on WhatsApp. No names or prices are shown.</p>

      {samples.length > 0 && (
        <div className="banner butter row wrap">
          <span style={{ flex: 1 }}>{samples.length} starter sample cakes (without photos) are hidden in album mode.</span>
          <button className="btn sm" onClick={removeSamples}><Trash2 size={16} />Remove them</button>
        </div>
      )}

      {!cakes ? (
        <div className="album-grid">{Array.from({ length: 6 }, (_, i) => <div key={i} className="skel" style={{ aspectRatio: "1 / 1", borderRadius: 14 }} />)}</div>
      ) : total === 0 ? (
        <div className="card"><EmptyState icon={<Images size={30} />} title="Your album is empty" text="Add photos of your cakes. Choose a category and a minimum weight, then pick many photos at once."
          action={<button className="btn primary" onClick={() => setAdding(cats[0]?.id ?? "")}><ImagePlus size={18} />Add photos</button>} /></div>
      ) : (
        groups.filter((g) => g.items.length || g.id).map((g) => (
          <div key={g.id || "none"} className="card pad stack tight">
            <div className="row between">
              <h2 className="h3">{g.name} <span className="muted small">· {g.items.length}</span></h2>
              {g.id && <button className="btn sm ghost" onClick={() => setAdding(g.id)}><ImagePlus size={16} />Add</button>}
            </div>
            {g.items.length === 0 ? <p className="small muted">No photos yet.</p> : (
              <ul className="album-grid">
                {g.items.map((c) => {
                  const p = c.cake_photos?.[0];
                  return (
                    <li key={c.id}>
                      <button className="album-tile" onClick={() => setEditing(c)} aria-label={`Edit ${c.code ?? "photo"}`} style={!c.is_visible ? { opacity: 0.5 } : undefined}>
                        {p ? <img src={mediaUrl(p.thumb_path ?? p.path)} alt="" loading="lazy" width={240} height={240} /> : <div className="ph-fallback"><CakeSlice size={28} /></div>}
                        {c.badge && <span className="album-badge"><CakeBadge badge={c.badge} /></span>}
                        <span className="album-meta">
                          {c.code && <span className="album-code">{c.code}</span>}
                          <span className="album-min">{!c.is_visible ? <EyeOff size={14} /> : `Min ${formatKg(c.min_weight_kg)} kg`}</span>
                        </span>
                      </button>
                    </li>
                  );
                })}
              </ul>
            )}
          </div>
        ))
      )}

      {adding !== null && (
        <AddPhotos store={store} cats={cats} initialCat={adding} onClose={() => setAdding(null)}
          onDone={(n, failed) => { setAdding(null); toast(failed ? `${n} photos added, ${failed} failed` : `${n} photo${n > 1 ? "s" : ""} added to your album`, failed ? "err" : "ok"); void load(); }}
          goCategories={() => { setAdding(null); go("categories"); }} />
      )}
      {editing && (
        <EditPhoto store={store} cake={editing} cats={cats} onClose={() => setEditing(null)}
          onDone={(msg) => { setEditing(null); toast(msg); void load(); }} />
      )}
    </section>
  );
}

type Pending = { key: string; file: File; preview: string };

function AddPhotos({ store, cats, initialCat, onClose, onDone, goCategories }: {
  store: StoreProps["store"]; cats: Category[]; initialCat: string;
  onClose: () => void; onDone: (n: number, failed: number) => void; goCategories: () => void;
}) {
  const [catId, setCatId] = useState(initialCat);
  const [minKg, setMinKg] = useState("1");
  const [eggless, setEggless] = useState(true);
  const [files, setFiles] = useState<Pending[]>([]);
  const [drag, setDrag] = useState(false);
  const [progress, setProgress] = useState<string | null>(null);
  const [err, setErr] = useState<string | null>(null);

  useEffect(() => () => files.forEach((f) => URL.revokeObjectURL(f.preview)), []); // eslint-disable-line react-hooks/exhaustive-deps

  function add(list: FileList | File[] | null) {
    if (!list) return;
    const imgs = Array.from(list).filter((f) => f.type.startsWith("image/"));
    const room = MAX_BATCH - files.length;
    if (imgs.length > room) setErr(`You can add up to ${MAX_BATCH} photos at a time.`);
    setFiles((cur) => [...cur, ...imgs.slice(0, Math.max(0, room)).map((file) => ({ key: uid(), file, preview: URL.createObjectURL(file) }))]);
  }

  async function upload() {
    setErr(null);
    if (!files.length) return setErr("Choose at least one photo");
    const catName = cats.find((c) => c.id === catId)?.name ?? "Cake";
    let ok = 0, failed = 0;
    for (let i = 0; i < files.length; i++) {
      setProgress(`Uploading ${i + 1} of ${files.length}…`);
      try {
        const { data: code, error: codeErr } = await supabase.rpc("next_design_code", { p_store: store.id, p_category: catId || null });
        if (codeErr) throw codeErr;
        const { data: cake, error } = await supabase.from("cakes").insert({
          store_id: store.id, category_id: catId || null, code, name: `${catName} ${code}`,
          price_per_kg: 0, min_weight_kg: Number(minKg), is_eggless: store.all_eggless ? true : eggless,
          is_visible: true, is_sample: false,
        }).select("id").single();
        if (error) throw error;
        const { full, thumb } = await makeCakeImages(files[i].file);
        const base = `${store.id}/cakes/${cake.id}/${uid()}`;
        await uploadMedia(`${base}.jpg`, full);
        await uploadMedia(`${base}_t.jpg`, thumb);
        const { error: pErr } = await supabase.from("cake_photos").insert({ store_id: store.id, cake_id: cake.id, path: `${base}.jpg`, thumb_path: `${base}_t.jpg`, sort_order: 0 });
        if (pErr) { await supabase.from("cakes").delete().eq("id", cake.id); throw pErr; }
        ok++;
      } catch (e) {
        failed++;
        console.error(e);
      }
    }
    setProgress(null);
    onDone(ok, failed);
  }

  return (
    <Sheet onClose={() => !progress && onClose()} label="Add photos to album"
      footer={<button className="btn primary lg block" disabled={!!progress || !files.length} onClick={upload}><ImagePlus size={20} />{progress ?? `Add ${files.length || ""} photo${files.length === 1 ? "" : "s"}`}</button>}>
      <div className="sheet-body stack">
        <h2 className="h2">Add photos</h2>
        {cats.length === 0 ? (
          <p className="banner info">Create categories first (e.g. Birthday, Anniversary). <button className="btn sm" onClick={goCategories}>Open Categories</button></p>
        ) : (
          <div className="grid-2 collapse">
            <label className="field"><span>Category</span>
              <select className="input" value={catId} onChange={(e) => setCatId(e.target.value)}>
                {cats.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
              </select>
            </label>
            <label className="field"><span>Minimum weight</span>
              <select className="input" value={minKg} onChange={(e) => setMinKg(e.target.value)}>
                {WEIGHTS.map((w) => <option key={w} value={String(w)}>{formatKg(w)} kg</option>)}
              </select>
            </label>
          </div>
        )}
        {!store.all_eggless && (
          <div className="seg" role="group" aria-label="Egg or eggless">
            <button type="button" aria-pressed={eggless} onClick={() => setEggless(true)}>Eggless</button>
            <button type="button" aria-pressed={!eggless} onClick={() => setEggless(false)}>With egg</button>
          </div>
        )}
        <label className={`dropzone${drag ? " drag" : ""}`}
          onDragOver={(e) => { e.preventDefault(); setDrag(true); }} onDragLeave={() => setDrag(false)}
          onDrop={(e) => { e.preventDefault(); setDrag(false); add(e.dataTransfer.files); }}>
          <input type="file" accept="image/*" multiple className="sr-only" onChange={(e) => { add(e.target.files); e.target.value = ""; }} />
          <ImagePlus size={28} />
          <span>Drop photos here or <u>tap to choose</u> — many at once</span>
          <span className="xs" style={{ fontWeight: 400 }}>Each photo gets a design code ({(cats.find((c) => c.id === catId)?.name ?? "D").replace(/[^A-Za-z]/g, "").charAt(0).toUpperCase() || "D"}-1, -2 …). Use only your own photos.</span>
        </label>
        {files.length > 0 && (
          <ul className="album-grid">
            {files.map((f) => (
              <li key={f.key} className="photo-tile">
                <img src={f.preview} alt="" />
                <div className="acts" style={{ justifyContent: "flex-end" }}>
                  <button type="button" aria-label="Remove" disabled={!!progress} onClick={() => { URL.revokeObjectURL(f.preview); setFiles((cur) => cur.filter((x) => x.key !== f.key)); }}><X size={18} /></button>
                </div>
              </li>
            ))}
          </ul>
        )}
        {err && <p className="banner err" role="alert">{err}</p>}
      </div>
    </Sheet>
  );
}

function EditPhoto({ store, cake, cats, onClose, onDone }: {
  store: StoreProps["store"]; cake: Cake; cats: Category[]; onClose: () => void; onDone: (msg: string) => void;
}) {
  const { confirm } = useFeedback();
  const [catId, setCatId] = useState(cake.category_id ?? "");
  const [minKg, setMinKg] = useState(String(Number(cake.min_weight_kg)));
  const [badge, setBadge] = useState<Badge | "">(cake.badge ?? "");
  const [visible, setVisible] = useState(cake.is_visible);
  const [eggless, setEggless] = useState(cake.is_eggless);
  const [busy, setBusy] = useState<string | null>(null);
  const [err, setErr] = useState<string | null>(null);
  const photo = cake.cake_photos?.[0];

  async function save() {
    setBusy("Saving…"); setErr(null);
    const catName = cats.find((c) => c.id === catId)?.name ?? "Cake";
    const { error } = await supabase.from("cakes").update({
      category_id: catId || null, min_weight_kg: Number(minKg), badge: badge || null, is_visible: visible,
      is_eggless: store.all_eggless ? true : eggless, name: `${catName} ${cake.code ?? ""}`.trim(),
    }).eq("id", cake.id);
    setBusy(null);
    if (error) return setErr(errMsg(error));
    onDone("Saved");
  }

  async function replace(file?: File) {
    if (!file) return;
    setBusy("Uploading…"); setErr(null);
    try {
      const { full, thumb } = await makeCakeImages(file);
      const base = `${store.id}/cakes/${cake.id}/${uid()}`;
      await uploadMedia(`${base}.jpg`, full);
      await uploadMedia(`${base}_t.jpg`, thumb);
      if (photo) {
        const { error } = await supabase.from("cake_photos").update({ path: `${base}.jpg`, thumb_path: `${base}_t.jpg` }).eq("id", photo.id);
        if (error) throw error;
        await removeMedia([photo.path, photo.thumb_path]);
      } else {
        const { error } = await supabase.from("cake_photos").insert({ store_id: store.id, cake_id: cake.id, path: `${base}.jpg`, thumb_path: `${base}_t.jpg`, sort_order: 0 });
        if (error) throw error;
      }
      onDone("Photo replaced");
    } catch (e) {
      setErr(errMsg(e));
      setBusy(null);
    }
  }

  async function del() {
    const ok = await confirm({ title: `Delete ${cake.code ?? "this photo"}?`, message: "The photo is removed from your album. This cannot be undone.", confirmLabel: "Delete", danger: true });
    if (!ok) return;
    setBusy("Deleting…");
    const { error } = await supabase.from("cakes").delete().eq("id", cake.id);
    if (error) { setBusy(null); return setErr(errMsg(error)); }
    await removeMedia((cake.cake_photos ?? []).flatMap((p) => [p.path, p.thumb_path]));
    onDone("Photo deleted");
  }

  return (
    <Sheet onClose={onClose} label={`Edit ${cake.code ?? "photo"}`}
      footer={<div className="row"><button className="btn danger" onClick={del} disabled={!!busy}><Trash2 size={18} />Delete</button><span className="spacer" /><button className="btn primary" onClick={save} disabled={!!busy}>{busy ?? "Save"}</button></div>}>
      {photo ? <img src={mediaUrl(photo.path)} alt="" style={{ width: "100%", aspectRatio: "1 / 1", objectFit: "cover" }} /> : <div className="ph-fallback" style={{ aspectRatio: "1 / 1" }}><CakeSlice size={48} /></div>}
      <div className="sheet-body stack">
        <div className="row between">
          <h2 className="h2">{cake.code ?? "Photo"}</h2>
          <label className="btn sm">
            <input type="file" accept="image/*" className="sr-only" disabled={!!busy} onChange={(e) => { void replace(e.target.files?.[0]); e.target.value = ""; }} />
            <RefreshCw size={16} />Replace photo
          </label>
        </div>
        <div className="grid-2 collapse">
          <label className="field"><span>Category</span>
            <select className="input" value={catId} onChange={(e) => setCatId(e.target.value)}>
              <option value="">No category</option>
              {cats.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
            </select>
          </label>
          <label className="field"><span>Minimum weight</span>
            <select className="input" value={minKg} onChange={(e) => setMinKg(e.target.value)}>
              {WEIGHTS.map((w) => <option key={w} value={String(w)}>{formatKg(w)} kg</option>)}
              {!WEIGHTS.includes(Number(minKg)) && <option value={minKg}>{minKg} kg</option>}
            </select>
          </label>
        </div>
        <div className="field">
          <span className="label">Badge</span>
          <div className="seg" role="group" aria-label="Badge">
            <button type="button" aria-pressed={badge === ""} onClick={() => setBadge("")}>None</button>
            <button type="button" aria-pressed={badge === "bestseller"} onClick={() => setBadge("bestseller")}>{BADGES.bestseller.emoji} {BADGES.bestseller.label}</button>
            <button type="button" aria-pressed={badge === "recommended"} onClick={() => setBadge("recommended")}>{BADGES.recommended.emoji} {BADGES.recommended.label}</button>
          </div>
        </div>
        {!store.all_eggless && (
          <div className="seg" role="group" aria-label="Egg or eggless">
            <button type="button" aria-pressed={eggless} onClick={() => setEggless(true)}>Eggless</button>
            <button type="button" aria-pressed={!eggless} onClick={() => setEggless(false)}>With egg</button>
          </div>
        )}
        <label className="check" style={{ justifyContent: "space-between" }}><span>Show in album</span>
          <span className="switch"><input type="checkbox" checked={visible} onChange={(e) => setVisible(e.target.checked)} /><span /></span></label>
        {err && <p className="banner err" role="alert">{err}</p>}
      </div>
    </Sheet>
  );
}
