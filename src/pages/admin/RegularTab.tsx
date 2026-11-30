import { useCallback, useEffect, useState } from "react";
import { Camera, CakeSlice, Crop, ImagePlus, Plus, RefreshCw, Trash2, X } from "lucide-react";
import type { StoreProps } from "./AdminApp";
import type { Cake } from "../../lib/types";
import { errMsg, removeMedia, supabase, uid, uploadMedia } from "../../lib/supabase";
import { makeCakeImages } from "../../lib/image";
import { formatINR } from "../../lib/format";
import { mediaUrl } from "../../config";
import { FLAVOURS } from "../../lib/flavours";
import { COMMON_SIZES, gramsOf, SIZE_PRESETS, sortSizes, type CakeSize } from "../../lib/regular";
import { watermarkFor } from "../../lib/protect";
import Sheet from "../../components/Sheet";
import EmptyState from "../../components/EmptyState";
import PhotoEditor from "../../components/PhotoEditor";
import { useFeedback } from "../../components/Feedback";

/** Regular (everyday) cakes: no category; each has sizes with prices. Customers order them for pickup on WhatsApp. */
export default function RegularTab({ store }: StoreProps) {
  const [cakes, setCakes] = useState<Cake[] | null>(null);
  const [editing, setEditing] = useState<Cake | "new" | null>(null);
  const { toast } = useFeedback();

  const load = useCallback(async () => {
    const { data, error } = await supabase.from("cakes").select("*, cake_photos(*)").eq("store_id", store.id).eq("is_regular", true).order("sort_order").order("created_at");
    if (error) return toast(errMsg(error), "err");
    setCakes(data as Cake[]);
  }, [store.id, toast]);
  useEffect(() => { void load(); }, [load]);

  async function toggle(c: Cake) {
    setCakes((l) => l?.map((x) => (x.id === c.id ? { ...x, is_visible: !c.is_visible } : x)) ?? null);
    const { error } = await supabase.from("cakes").update({ is_visible: !c.is_visible }).eq("id", c.id);
    if (error) { toast(errMsg(error), "err"); void load(); } else toast(c.is_visible ? `“${c.name}” hidden` : `“${c.name}” is on the menu`);
  }

  return (
    <section className="stack">
      <div className="page-head">
        <h1 className="h1">Regular cakes</h1>
        <button className="btn primary" onClick={() => setEditing("new")}><Plus size={18} />Add regular cake</button>
      </div>
      <p className="muted">Everyday cakes you always keep in the shop — small to large sizes with prices. Customers choose a size and order on WhatsApp for pickup. No categories needed.</p>
      {!cakes ? <div className="list">{[1, 2].map((i) => <div key={i} className="skel" style={{ height: 96, borderRadius: 16 }} />)}</div>
        : cakes.length === 0 ? (
          <div className="card"><EmptyState icon={<CakeSlice size={30} />} title="No regular cakes yet" text="Add your everyday cakes, e.g. Chocolate Truffle: 500 g ₹250 · 1 kg ₹480 · 2 kg ₹950."
            action={<button className="btn primary" onClick={() => setEditing("new")}><Plus size={18} />Add regular cake</button>} /></div>
        ) : (
          <div className="list">
            {cakes.map((c) => {
              const p = c.cake_photos?.[0];
              const sizes = sortSizes(c.sizes ?? []);
              return (
                <div key={c.id} className="card list-item">
                  <button className="li-btn" onClick={() => setEditing(c)} aria-label={`Edit ${c.name}`}>
                    {p ? <img className="thumb" src={mediaUrl(p.thumb_path ?? p.path)} alt="" width={64} height={64} loading="lazy" /> : <span className="thumb"><CakeSlice size={24} /></span>}
                    <span className="li-main">
                      <span className="li-title">{c.name}</span>
                      {c.flavour && <span className="small muted">{c.flavour}</span>}
                      <span className="regular-sizes">{sizes.map((s) => <span key={s.label} className="size-chip">{s.label} <b>{formatINR(s.price)}</b></span>)}</span>
                    </span>
                  </button>
                  <label className="switch" title={c.is_visible ? "Shown on menu" : "Hidden"}>
                    <input type="checkbox" checked={c.is_visible} onChange={() => toggle(c)} aria-label={`Show ${c.name} on menu`} /><span />
                  </label>
                </div>
              );
            })}
          </div>
        )}
      {editing && <RegularForm store={store} cake={editing === "new" ? null : editing} onClose={() => setEditing(null)} onSaved={(m) => { setEditing(null); toast(m); void load(); }} />}
    </section>
  );
}

type Row = { key: string; label: string; custom: boolean; price: string };
const presetLabels = SIZE_PRESETS.map((p) => p.label);
const toRow = (s: CakeSize): Row => ({ key: uid(), label: s.label, custom: !presetLabels.includes(s.label), price: String(s.price) });

function RegularForm({ store, cake, onClose, onSaved }: { store: StoreProps["store"]; cake: Cake | null; onClose: () => void; onSaved: (msg: string) => void }) {
  const { confirm } = useFeedback();
  const [name, setName] = useState(cake?.name ?? "");
  const [flavour, setFlavour] = useState(cake?.flavour ?? "");
  const [visible, setVisible] = useState(cake?.is_visible ?? true);
  const [rows, setRows] = useState<Row[]>(() => (cake?.sizes?.length ? sortSizes(cake.sizes).map(toRow) : COMMON_SIZES.map((l) => ({ key: uid(), label: l, custom: false, price: "" }))));
  const existing = cake?.cake_photos?.[0];
  const [photo, setPhoto] = useState<{ blob: Blob; preview: string } | null>(null);
  const [editor, setEditor] = useState<string | null>(null);
  const [busy, setBusy] = useState<string | null>(null);
  const [err, setErr] = useState<string | null>(null);

  const setRow = (key: string, patch: Partial<Row>) => setRows((r) => r.map((x) => (x.key === key ? { ...x, ...patch } : x)));

  async function save() {
    setErr(null);
    if (!name.trim()) return setErr("Enter the cake name");
    const sizes: CakeSize[] = [];
    for (const r of rows) {
      const label = r.label.trim();
      if (!label && !r.price) continue;
      const price = Number(r.price);
      if (!label) return setErr("Every size needs a name, e.g. 500 g");
      if (!(price > 0)) return setErr(`Enter the price for ${label}`);
      if (sizes.some((s) => s.label.toLowerCase() === label.toLowerCase())) return setErr(`${label} is listed twice`);
      sizes.push({ label: label.slice(0, 20), grams: gramsOf(label), price: Math.round(price) });
    }
    if (!sizes.length) return setErr("Add at least one size with a price");
    const sorted = sortSizes(sizes);

    try {
      setBusy("Saving…");
      const row = {
        store_id: store.id, name: name.trim(), flavour: flavour.trim() || null, is_regular: true, sizes: sorted,
        category_id: null, price_per_kg: 0, min_weight_kg: 0.5, is_visible: visible, is_sample: false,
      };
      let id = cake?.id;
      if (id) {
        const { error } = await supabase.from("cakes").update(row).eq("id", id);
        if (error) throw error;
      } else {
        const { data, error } = await supabase.from("cakes").insert(row).select("id").single();
        if (error) throw error;
        id = data.id as string;
      }
      if (photo) {
        setBusy("Uploading photo…");
        const wm = watermarkFor(store);
        const { full, thumb } = await makeCakeImages(photo.blob, wm);
        const base = `${store.id}/cakes/${id}/${uid()}`;
        await uploadMedia(`${base}.jpg`, full);
        await uploadMedia(`${base}_t.jpg`, thumb);
        if (existing) {
          const { error } = await supabase.from("cake_photos").update({ path: `${base}.jpg`, thumb_path: `${base}_t.jpg`, watermarked: !!wm }).eq("id", existing.id);
          if (error) throw error;
          await removeMedia([existing.path, existing.thumb_path]);
        } else {
          const { error } = await supabase.from("cake_photos").insert({ store_id: store.id, cake_id: id, path: `${base}.jpg`, thumb_path: `${base}_t.jpg`, sort_order: 0, watermarked: !!wm });
          if (error) throw error;
        }
      }
      onSaved(cake ? "Regular cake saved" : "Regular cake added");
    } catch (e) {
      setErr(errMsg(e));
    } finally {
      setBusy(null);
    }
  }

  async function del() {
    if (!cake) return;
    const ok = await confirm({ title: `Delete “${cake.name}”?`, message: "It will be removed from your regular cakes.", confirmLabel: "Delete", danger: true });
    if (!ok) return;
    setBusy("Deleting…");
    const { error } = await supabase.from("cakes").delete().eq("id", cake.id);
    if (error) { setBusy(null); return setErr(errMsg(error)); }
    await removeMedia((cake.cake_photos ?? []).flatMap((p) => [p.path, p.thumb_path]));
    onSaved("Regular cake deleted");
  }

  const preview = photo?.preview ?? (existing ? mediaUrl(existing.thumb_path ?? existing.path) : undefined);

  return (
    <Sheet onClose={onClose} label={cake ? "Edit regular cake" : "Add regular cake"}
      footer={<div className="row">{cake && <button className="btn danger" onClick={del} disabled={!!busy}><Trash2 size={18} />Delete</button>}<span className="spacer" /><button className="btn primary" onClick={save} disabled={!!busy}>{busy ?? (cake ? "Save" : "Add cake")}</button></div>}>
      <div className="sheet-body stack">
        <h2 className="h2">{cake ? "Edit regular cake" : "Add regular cake"}</h2>

        <div className="row" style={{ gap: 12, alignItems: "center" }}>
          <div className="photo-tile" style={{ width: 112, flexShrink: 0 }}>
            {preview ? <img src={preview} alt="" /> : <span className="ph-fallback" style={{ height: "100%" }}><CakeSlice size={30} /></span>}
          </div>
          <div className="stack tight">
            <label className="btn sm">
              <input type="file" accept="image/*" className="sr-only" onChange={(e) => { const f = e.target.files?.[0]; if (f) setEditor(URL.createObjectURL(f)); e.target.value = ""; }} />
              {preview ? <><RefreshCw size={16} />Change photo</> : <><ImagePlus size={16} />Add photo</>}
            </label>
            <label className="btn sm">
              <input type="file" accept="image/*" capture="environment" className="sr-only" onChange={(e) => { const f = e.target.files?.[0]; if (f) setEditor(URL.createObjectURL(f)); e.target.value = ""; }} />
              <Camera size={16} />Take photo
            </label>
            {existing && !photo && <button className="btn sm" onClick={() => setEditor(mediaUrl(existing.path)!)}><Crop size={16} />Adjust photo</button>}
          </div>
        </div>

        <label className="field"><span>Cake name *</span>
          <input className="input" maxLength={80} value={name} onChange={(e) => setName(e.target.value)} placeholder="e.g. Chocolate Truffle" />
        </label>
        <label className="field"><span>Flavour</span>
          <input className="input" list="flavour-list" maxLength={60} value={flavour} onChange={(e) => setFlavour(e.target.value)} placeholder="Choose or type, e.g. Pineapple" />
          <datalist id="flavour-list">{FLAVOURS.map((f) => <option key={f} value={f} />)}</datalist>
        </label>

        <div className="field">
          <span className="label">Sizes & prices (small to large)</span>
          <div className="stack tight">
            {rows.map((r) => (
              <div key={r.key} className="size-row">
                {r.custom ? (
                  <input className="input" maxLength={20} value={r.label} onChange={(e) => setRow(r.key, { label: e.target.value })} placeholder="e.g. Pastry box" aria-label="Size name" />
                ) : (
                  <select className="input" value={r.label} aria-label="Size" onChange={(e) => e.target.value === "__other" ? setRow(r.key, { custom: true, label: "" }) : setRow(r.key, { label: e.target.value })}>
                    {SIZE_PRESETS.map((p) => <option key={p.label} value={p.label}>{p.label}</option>)}
                    <option value="__other">Other…</option>
                  </select>
                )}
                <div className="input-affix"><span className="affix">₹</span>
                  <input className="input" type="number" inputMode="numeric" min={1} value={r.price} onChange={(e) => setRow(r.key, { price: e.target.value })} placeholder="Price" aria-label={`Price for ${r.label || "size"}`} />
                </div>
                <button className="btn icon-btn ghost danger" aria-label="Remove size" onClick={() => setRows((x) => x.filter((y) => y.key !== r.key))}><X size={18} /></button>
              </div>
            ))}
          </div>
          <div className="row wrap">
            <button className="btn sm" onClick={() => setRows((x) => {
              const biggest = Math.max(0, ...x.map((y) => gramsOf(y.label) ?? 0));
              const next = SIZE_PRESETS.find((p) => p.grams > biggest) ?? SIZE_PRESETS.find((p) => !x.some((y) => y.label === p.label));
              return [...x, next ? { key: uid(), label: next.label, custom: false, price: "" } : { key: uid(), label: "", custom: true, price: "" }];
            })}><Plus size={16} />Add size</button>
          </div>
        </div>

        <label className="check" style={{ justifyContent: "space-between" }}><span>Show on menu</span>
          <span className="switch"><input type="checkbox" checked={visible} onChange={(e) => setVisible(e.target.checked)} /><span /></span></label>
        {err && <p className="banner err" role="alert">{err}</p>}
      </div>
      {editor && (
        <PhotoEditor src={editor} onCancel={() => setEditor(null)}
          onSave={(blob) => { setPhoto({ blob, preview: URL.createObjectURL(blob) }); setEditor(null); }} />
      )}
    </Sheet>
  );
}
