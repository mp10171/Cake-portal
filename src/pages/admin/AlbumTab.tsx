import { useCallback, useEffect, useMemo, useState } from "react";
import { ArrowDown, ArrowDownAZ, ImageIcon, Camera, LayoutGrid, ArrowUp, CakeSlice, Crop, ChevronRight, EyeOff, FolderPlus, Folder, Home, ImagePlus, Images, Pencil, RefreshCw, Sparkles, Trash2, X } from "lucide-react";
import type { StoreProps } from "./AdminApp";
import type { Cake, Category } from "../../lib/types";
import { errMsg, removeMedia, supabase, uid, uploadMedia } from "../../lib/supabase";
import { autoSquare, compressImage, makeCakeImages } from "../../lib/image";
import PhotoEditor from "../../components/PhotoEditor";
import { watermarkFor } from "../../lib/protect";
import { formatKg } from "../../lib/format";
import { mediaUrl } from "../../config";
import { BADGES, type Badge } from "../../lib/flavours";
import { byName, childrenOf, depthOf, flatTree, inSection, isAZ, MAX_DEPTH, pathLabel, pathOf, subtreeIds, SUGGESTED_FOLDERS, type FolderKind, type TemplateNode } from "../../lib/tree";
import Sheet from "../../components/Sheet";
import EmptyState from "../../components/EmptyState";
import CakeBadge from "../../components/CakeBadge";
import { useFeedback } from "../../components/Feedback";

const WEIGHTS = [0.5, 1, 1.5, 2, 2.5, 3, 4, 5, 6, 8, 10];
const MAX_BATCH = 30;
const norm = (s: string) => s.toLowerCase().replace(/\bcakes?\b/g, "").replace(/[^a-z0-9]+/g, " ").trim();

/** Photo-album mode: folders (up to 4 levels) of cake photos, each with a minimum kg. No names, prices or flavours. */
export default function AlbumTab({ store, reloadStore }: StoreProps) {
  const [cakes, setCakes] = useState<Cake[] | null>(null);
  const [cats, setCats] = useState<Category[]>([]);
  const [folder, setFolder] = useState<string | null>(null);
  const [adding, setAdding] = useState(false);
  const [editing, setEditing] = useState<Cake | null>(null);
  const [naming, setNaming] = useState<{ id?: string; parent: string | null; name: string; kind?: FolderKind } | null>(null);
  const [busy, setBusy] = useState(false);
  const [thumb, setThumb] = useState<{ src: string; target: "cakes" | Category } | null>(null);
  const [thumbMenu, setThumbMenu] = useState<"cakes" | Category | null>(null);
  const { toast, confirm } = useFeedback();

  const load = useCallback(async () => {
    const [c, k] = await Promise.all([
      supabase.from("cakes").select("*, cake_photos(*)").eq("store_id", store.id).order("created_at", { ascending: false }),
      supabase.from("categories").select("*").eq("store_id", store.id).order("sort_order").order("created_at"),
    ]);
    if (c.error) return toast(errMsg(c.error), "err");
    setCakes((c.data as Cake[]).map((x) => ({ ...x, cake_photos: (x.cake_photos ?? []).sort((a, b) => a.sort_order - b.sort_order) })));
    setCats((k.data as Category[]) ?? []);
  }, [store.id, toast]);
  useEffect(() => { void load(); }, [load]);
  useEffect(() => { if (folder && cats.length && !cats.some((c) => c.id === folder)) setFolder(null); }, [cats, folder]);

  const real = useMemo(() => (cakes ?? []).filter((c) => !c.is_sample), [cakes]);
  const samples = (cakes ?? []).filter((c) => c.is_sample);
  const crumbs = pathOf(cats, folder);
  const depth = depthOf(cats, folder);
  const subfolders = childrenOf(cats, folder);
  // Top level is split: main-page sections (always A→Z for customers) and cake folders (inside Cakes › Customize cakes)
  const sectionRoots = folder ? [] : subfolders.filter((f) => f.kind === "section").sort(byName);
  const cakeFolders = folder ? subfolders : subfolders.filter((f) => f.kind !== "section");
  const siblingsOf = (f: Category) => f.parent_id ? childrenOf(cats, f.parent_id) : childrenOf(cats, null).filter((x) => (x.kind === "section") === (f.kind === "section"));
  const isSectionHere = inSection(cats, folder);
  const photos = real.filter((c) => (c.category_id ?? null) === folder);
  const countIn = (id: string) => { const ids = subtreeIds(cats, id); return real.filter((c) => c.category_id && ids.has(c.category_id)).length; };
  const coverIn = (id: string) => { const ids = subtreeIds(cats, id); const p = real.find((c) => c.category_id && ids.has(c.category_id) && c.cake_photos?.[0])?.cake_photos?.[0]; return p ? mediaUrl(p.thumb_path ?? p.path) : undefined; };

  async function saveFolder() {
    if (!naming || !naming.name.trim()) return;
    setBusy(true);
    const name = naming.name.trim().slice(0, 40);
    const kind: FolderKind = naming.parent ? "cake" : naming.kind ?? "cake";
    const sibs = childrenOf(cats, naming.parent).filter((x) => naming.parent || (x.kind === "section") === (kind === "section")).filter((x) => x.id !== naming.id);
    const wasAZ = sibs.length > 1 && isAZ(sibs);
    const res = naming.id
      ? await supabase.from("categories").update({ name, ...(naming.parent ? {} : { kind }) }).eq("id", naming.id).select("*").single()
      : await supabase.from("categories").insert({ store_id: store.id, name, kind, parent_id: naming.parent, sort_order: sibs.length + 1 }).select("*").single();
    if (res.error) { setBusy(false); return toast(errMsg(res.error), "err"); }
    // Folders kept in A→Z order stay A→Z when one is added or renamed
    if (wasAZ) await renumber([...sibs, res.data as Category].sort(byName));
    setBusy(false);
    toast(naming.id ? "Folder renamed" : `Folder “${name}” created`);
    setNaming(null);
    void load();
  }

  /** Owner-chosen thumbnail for a section/folder or the built-in Cakes box. */
  async function saveThumb(target: "cakes" | Category, blob: Blob | null) {
    setBusy(true);
    try {
      const old = target === "cakes" ? store.cakes_cover_path : target.cover_path;
      let path: string | null = null;
      if (blob) {
        path = `${store.id}/thumb-${uid()}.jpg`;
        await uploadMedia(path, await compressImage(blob, 800, 0.85));
      }
      const { error } = target === "cakes"
        ? await supabase.from("stores").update({ cakes_cover_path: path }).eq("id", store.id)
        : await supabase.from("categories").update({ cover_path: path }).eq("id", target.id);
      if (error) throw error;
      await removeMedia([old]);
      toast(blob ? "Thumbnail saved" : "Thumbnail removed — the first photo is used");
      setThumb(null); setThumbMenu(null);
      if (target === "cakes") await reloadStore(); else void load();
    } catch (e) {
      toast(errMsg(e), "err");
    } finally {
      setBusy(false);
    }
  }

  async function renumber(list: Category[]) {
    await Promise.all(list.map((c, idx) => c.sort_order === idx + 1 ? null : supabase.from("categories").update({ sort_order: idx + 1 }).eq("id", c.id)));
  }

  async function sortAZ(list: Category[]) {
    setBusy(true);
    await renumber([...list].sort(byName));
    setBusy(false);
    toast("Sorted A to Z");
    void load();
  }

  async function move(f: Category, dir: -1 | 1) {
    const sib = siblingsOf(f);
    const i = sib.findIndex((x) => x.id === f.id), j = i + dir;
    if (j < 0 || j >= sib.length) return;
    const next = [...sib];
    [next[i], next[j]] = [next[j], next[i]];
    await Promise.all(next.map((c, idx) => supabase.from("categories").update({ sort_order: idx + 1 }).eq("id", c.id)));
    void load();
  }

  async function removeFolder(f: Category) {
    const subs = subtreeIds(cats, f.id).size - 1;
    const n = countIn(f.id);
    const ok = await confirm({
      title: `Delete folder “${f.name}”?`,
      message: `${subs ? `Its ${subs} sub-folder${subs > 1 ? "s" : ""} will also be deleted. ` : ""}${n ? `${n} photo${n > 1 ? "s" : ""} inside will stay in your album without a folder (you can move or delete them).` : "It has no photos."}`,
      confirmLabel: "Delete folder", danger: true,
    });
    if (!ok) return;
    const { error } = await supabase.from("categories").delete().eq("id", f.id);
    if (error) return toast(errMsg(error), "err");
    toast("Folder deleted");
    void load();
  }

  async function createSuggested() {
    setBusy(true);
    try {
      let created = 0;
      const ensure = async (nodes: TemplateNode[], parent: string | null, existing: Category[]) => {
        for (let i = 0; i < nodes.length; i++) {
          const node = nodes[i];
          let match = childrenOf(existing, parent).find((c) => norm(c.name) === norm(node.name));
          if (!match) {
            const { data, error } = await supabase.from("categories")
              .insert({ store_id: store.id, name: node.name, parent_id: parent, sort_order: 100 + i }).select("*").single();
            if (error) throw error;
            match = data as Category;
            existing.push(match);
            created++;
          }
          if (node.children) await ensure(node.children, match.id, existing);
        }
      };
      await ensure(SUGGESTED_FOLDERS, null, [...cats]);
      toast(created ? `${created} folders created — now add photos` : "All suggested folders already exist");
      void load();
    } catch (e) {
      toast(errMsg(e), "err");
    } finally {
      setBusy(false);
    }
  }

  async function removeSamples() {
    const ok = await confirm({ title: `Remove ${samples.length} starter sample cakes?`, message: "These came with the template and have no photos. Your own photos are not affected.", confirmLabel: "Remove", danger: true });
    if (!ok) return;
    const { error } = await supabase.from("cakes").delete().in("id", samples.map((s) => s.id));
    if (error) return toast(errMsg(error), "err");
    toast("Sample cakes removed");
    void load();
  }

  const renderFolders = (list: Category[], fixedOrder: boolean) => (
            <ul className="list" style={{ listStyle: "none", padding: 0, margin: 0 }}>
              {list.map((f, i) => {
                const cover = f.cover_path ? mediaUrl(f.cover_path) : coverIn(f.id);
                const kids = childrenOf(cats, f.id).length;
                return (
                  <li key={f.id} className="card list-item folder-row">
                    <button className="li-btn" onClick={() => setFolder(f.id)} aria-label={`Open folder ${f.name}`}>
                      {cover ? <img className="thumb" src={cover} alt="" width={64} height={64} loading="lazy" /> : <span className="thumb"><Folder size={26} /></span>}
                      <span className="li-main">
                        <span className="li-title">{f.name}</span>
                        <span className="small muted">{kids ? `${kids} sub-folder${kids > 1 ? "s" : ""} · ` : ""}{countIn(f.id)} {f.kind === "section" || isSectionHere ? "item" : "photo"}{countIn(f.id) === 1 ? "" : "s"}</span>
                      </span>
                      <ChevronRight size={20} className="muted" />
                    </button>
                    <div className="row folder-actions" style={{ gap: 0 }}>
                      {!fixedOrder && <>
                      <button className="btn icon-btn ghost" aria-label={`Move ${f.name} up`} disabled={i === 0} onClick={() => move(f, -1)}><ArrowUp size={18} /></button>
                      <button className="btn icon-btn ghost" aria-label={`Move ${f.name} down`} disabled={i === list.length - 1} onClick={() => move(f, 1)}><ArrowDown size={18} /></button>
                      </>}
                      <button className="btn icon-btn ghost" aria-label={`Thumbnail for ${f.name}`} title="Thumbnail" onClick={() => setThumbMenu(f)}><ImageIcon size={18} /></button>
                      <button className="btn icon-btn ghost" aria-label={`Rename ${f.name}`} onClick={() => setNaming({ id: f.id, parent: f.parent_id, name: f.name, kind: f.kind ?? "cake" })}><Pencil size={18} /></button>
                      <button className="btn icon-btn ghost danger" aria-label={`Delete ${f.name}`} onClick={() => removeFolder(f)}><Trash2 size={18} /></button>
                    </div>
                  </li>
                );
              })}
            </ul>
  );

  return (
    <section className="stack">
      <div className="page-head">
        <h1 className="h1">Photo album</h1>
      </div>

      <nav className="crumbs" aria-label="Folder path" style={{ margin: 0 }}>
        <button className="crumb" onClick={() => setFolder(null)}><Home size={16} />Album</button>
        {crumbs.map((c, i) => (
          <span key={c.id} className="row" style={{ gap: 4 }}>
            <ChevronRight size={16} className="muted" />
            {i < crumbs.length - 1 ? <button className="crumb" onClick={() => setFolder(c.id)}>{c.name}</button> : <strong className="crumb current">{c.name}</strong>}
          </span>
        ))}
      </nav>

      <div className="row wrap">
        {depth < MAX_DEPTH && <button className="btn" onClick={() => setNaming({ parent: folder, name: "", kind: "cake" })}><FolderPlus size={18} />New {folder ? "sub-folder" : "folder"}</button>}
        {cakeFolders.length > 1 && !isAZ(cakeFolders) && <button className="btn ghost" disabled={busy} onClick={() => sortAZ(cakeFolders)}><ArrowDownAZ size={18} />Sort A–Z</button>}
        {folder && <button className="btn primary" onClick={() => setAdding(true)}><ImagePlus size={18} />Add photos here</button>}
        {!folder && <button className="btn ghost" onClick={createSuggested} disabled={busy}><Sparkles size={18} />{busy ? "Creating…" : "Suggested folders"}</button>}
      </div>

      {samples.length > 0 && !folder && (
        <div className="banner butter row wrap">
          <span style={{ flex: 1 }}>{samples.length} starter sample cakes (without photos) are hidden in album mode.</span>
          <button className="btn sm" onClick={removeSamples}><Trash2 size={16} />Remove them</button>
        </div>
      )}

      {!cakes ? (
        <div className="list">{[1, 2, 3].map((i) => <div key={i} className="skel" style={{ height: 76, borderRadius: 16 }} />)}</div>
      ) : (
        <>
          {!folder && cakeFolders.length === 0 && (
            <div className="card"><EmptyState icon={<Images size={30} />} title="Create your folders" text="Folders are the types of cake customers choose from — e.g. Birthday cake › Boy. Start with our suggested folders or make your own."
              action={<div className="row wrap" style={{ justifyContent: "center" }}><button className="btn primary" onClick={createSuggested} disabled={busy}><Sparkles size={18} />Use suggested folders</button><button className="btn" onClick={() => setNaming({ parent: null, name: "" })}><FolderPlus size={18} />New folder</button></div>} /></div>
          )}

          {!folder && (
            <div className="stack tight">
              <h2 className="h3 row"><LayoutGrid size={20} />Main page sections</h2>
              <p className="small muted">Customers see 🎂 Cakes first, then these sections A to Z (e.g. Chocolates, Decorations, Gift Hampers).</p>
              <div className="card list-item folder-row">
                <div className="li-btn" style={{ cursor: "default" }}>
                  {store.cakes_cover_path ? <img className="thumb" src={mediaUrl(store.cakes_cover_path)} alt="" width={64} height={64} /> : <span className="thumb" style={{ fontSize: 28 }}>🎂</span>}
                  <span className="li-main">
                    <span className="li-title">Cakes</span>
                    <span className="small muted">Always first · Regular, Customize & Own order</span>
                  </span>
                </div>
                <div className="row folder-actions" style={{ gap: 0 }}>
                  <button className="btn sm ghost" onClick={() => setThumbMenu("cakes")}><ImageIcon size={16} />Thumbnail</button>
                </div>
              </div>
              {sectionRoots.length > 0 ? renderFolders(sectionRoots, true) : <p className="small muted">No sections yet.</p>}
              <button className="btn sm" style={{ alignSelf: "flex-start" }} onClick={() => setNaming({ parent: null, name: "", kind: "section" })}><FolderPlus size={16} />New main page section</button>
            </div>
          )}
          {!folder && <h2 className="h3 row" style={{ marginTop: 12 }}><CakeSlice size={20} />Cake folders <span className="small muted" style={{ fontWeight: 600 }}>· Cakes › Customize cakes</span></h2>}
          {cakeFolders.length > 0 && renderFolders(cakeFolders, false)}

          {(folder || photos.length > 0) && (
            <div className="card pad stack tight">
              <div className="row between"><h2 className="h3">{folder ? `Photos in ${crumbs.at(-1)?.name}` : "Photos without a folder"} <span className="muted small">· {photos.length}</span></h2>
                {folder && <button className="btn sm ghost" onClick={() => setAdding(true)}><ImagePlus size={16} />Add</button>}</div>
              {photos.length === 0 ? <p className="small muted">No photos here yet. {subfolders.length ? "Open a sub-folder above, or add photos directly to this folder." : "Tap “Add photos here”."}</p> : (
                <ul className="album-grid">
                  {photos.map((c) => {
                    const p = c.cake_photos?.[0];
                    return (
                      <li key={c.id}>
                        <button className="album-tile" onClick={() => setEditing(c)} aria-label={`Edit ${c.code ?? "photo"}`} style={!c.is_visible ? { opacity: 0.5 } : undefined}>
                          {p ? <img src={mediaUrl(p.thumb_path ?? p.path)} alt="" loading="lazy" width={240} height={240} /> : <div className="ph-fallback"><CakeSlice size={28} /></div>}
                          {c.badge && <span className="album-badge"><CakeBadge badge={c.badge} /></span>}
                          <span className="album-meta">
                            {c.code && <span className="album-code">{c.code}</span>}
                            <span className="album-min">{!c.is_visible ? <EyeOff size={14} /> : (isSectionHere ? "" : `Min ${formatKg(c.min_weight_kg)} kg`)}</span>
                          </span>
                        </button>
                      </li>
                    );
                  })}
                </ul>
              )}
            </div>
          )}
        </>
      )}

      {naming && (
        <Sheet onClose={() => setNaming(null)} label={naming.id ? "Rename folder" : "New folder"}
          footer={<button className="btn primary lg block" disabled={busy || !naming.name.trim()} onClick={saveFolder}>{naming.id ? "Save name" : "Create folder"}</button>}>
          <form className="sheet-body stack" onSubmit={(e) => { e.preventDefault(); void saveFolder(); }}>
            <h2 className="h2">{naming.id ? "Rename folder" : naming.parent ? `New folder in ${pathLabel(cats, naming.parent)}` : "New folder"}</h2>
            <label className="field"><span>Folder name</span>
              <input className="input" autoFocus maxLength={40} value={naming.name} onChange={(e) => setNaming({ ...naming, name: e.target.value })} placeholder={naming.parent ? "e.g. Boy, Girl, 3D cake" : naming.kind === "section" ? "e.g. Cookies, Pastries, Candles" : "e.g. Birthday cake, Engagement"} />
            </label>
            {!naming.parent && (
              <div className="field">
                <span className="label">Show it where?</span>
                <div className="seg" role="group" aria-label="Where to show this folder">
                  <button type="button" aria-pressed={naming.kind !== "section"} onClick={() => setNaming({ ...naming, kind: "cake" })}>🎂 Inside Cakes</button>
                  <button type="button" aria-pressed={naming.kind === "section"} onClick={() => setNaming({ ...naming, kind: "section" })}>🏠 Main page</button>
                </div>
                <span className="hint">{naming.kind === "section" ? "A main page box next to Cakes, like Chocolates or Gift Hampers. Photos inside are items — customers choose a quantity." : "A cake design folder inside Cakes › Customize cakes. Photos inside have a minimum kg."}</span>
              </div>
            )}
            <p className="hint">Customers will see this name as a choice. Folders can go {MAX_DEPTH} levels deep.</p>
          </form>
        </Sheet>
      )}
      {thumbMenu && (
        <Sheet onClose={() => setThumbMenu(null)} label="Thumbnail">
          <div className="sheet-body stack">
            <h2 className="h2">Thumbnail · {thumbMenu === "cakes" ? "Cakes" : thumbMenu.name}</h2>
            {(() => {
              const cur = thumbMenu === "cakes" ? store.cakes_cover_path : thumbMenu.cover_path;
              const auto = thumbMenu === "cakes" ? undefined : coverIn(thumbMenu.id);
              const shown = cur ? mediaUrl(cur) : auto;
              return (
                <>
                  <div className="photo-tile" style={{ width: 180, alignSelf: "center" }}>
                    {shown ? <img src={shown} alt="" /> : <span className="ph-fallback" style={{ height: "100%" }}><ImageIcon size={36} /></span>}
                  </div>
                  <p className="small muted center">{cur ? "Your chosen thumbnail. Customers see it on the box." : "No thumbnail chosen — the first photo inside is shown."}</p>
                  <div className="grid-2">
                    <label className="btn">
                      <input type="file" accept="image/*" className="sr-only" disabled={busy} onChange={(e) => { const f = e.target.files?.[0]; if (f) setThumb({ src: URL.createObjectURL(f), target: thumbMenu }); e.target.value = ""; }} />
                      <ImagePlus size={18} />Choose photo
                    </label>
                    <label className="btn">
                      <input type="file" accept="image/*" capture="environment" className="sr-only" disabled={busy} onChange={(e) => { const f = e.target.files?.[0]; if (f) setThumb({ src: URL.createObjectURL(f), target: thumbMenu }); e.target.value = ""; }} />
                      <Camera size={18} />Take photo
                    </label>
                  </div>
                  {cur && <button className="btn ghost danger" disabled={busy} onClick={() => saveThumb(thumbMenu, null)}><Trash2 size={18} />Remove thumbnail</button>}
                </>
              );
            })()}
          </div>
        </Sheet>
      )}
      {thumb && (
        <PhotoEditor src={thumb.src} title="Adjust thumbnail" onCancel={() => setThumb(null)} onSave={(blob) => saveThumb(thumb.target, blob)} />
      )}
      {adding && folder && (
        <AddPhotos store={store} cats={cats} initialCat={folder} onClose={() => setAdding(false)}
          onDone={(n, failed) => { setAdding(false); toast(failed ? `${n} photos added, ${failed} failed` : `${n} photo${n > 1 ? "s" : ""} added`, failed ? "err" : "ok"); void load(); }} />
      )}
      {editing && (
        <EditPhoto store={store} cake={editing} cats={cats} onClose={() => setEditing(null)}
          onDone={(msg) => { setEditing(null); toast(msg); void load(); }} />
      )}
    </section>
  );
}

type Pending = { key: string; file: File; preview: string; edited?: Blob };

function AddPhotos({ store, cats, initialCat, onClose, onDone }: {
  store: StoreProps["store"]; cats: Category[]; initialCat: string;
  onClose: () => void; onDone: (n: number, failed: number) => void;
}) {
  const [catId, setCatId] = useState(initialCat);
  const [minKg, setMinKg] = useState("1");
  const [files, setFiles] = useState<Pending[]>([]);
  const [drag, setDrag] = useState(false);
  const [progress, setProgress] = useState<string | null>(null);
  const [err, setErr] = useState<string | null>(null);
  const [adjusting, setAdjusting] = useState<(Pending & { src: string }) | null>(null);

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
    const catName = pathLabel(cats, catId) || "Cake";
    let ok = 0, failed = 0;
    for (let i = 0; i < files.length; i++) {
      setProgress(`Uploading ${i + 1} of ${files.length}…`);
      try {
        const { data: code, error: codeErr } = await supabase.rpc("next_design_code", { p_store: store.id, p_category: catId || null });
        if (codeErr) throw codeErr;
        const { data: cake, error } = await supabase.from("cakes").insert({
          store_id: store.id, category_id: catId || null, code, name: `${catName} ${code}`,
          price_per_kg: 0, min_weight_kg: Number(minKg),
          is_visible: true, is_sample: false,
        }).select("id").single();
        if (error) throw error;
        const square = files[i].edited ?? await autoSquare(files[i].file);
        const wm = watermarkFor(store);
        const { full, thumb } = await makeCakeImages(square, wm);
        const base = `${store.id}/cakes/${cake.id}/${uid()}`;
        await uploadMedia(`${base}.jpg`, full);
        await uploadMedia(`${base}_t.jpg`, thumb);
        const { error: pErr } = await supabase.from("cake_photos").insert({ store_id: store.id, cake_id: cake.id, path: `${base}.jpg`, thumb_path: `${base}_t.jpg`, sort_order: 0, watermarked: !!wm });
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
        {(
          <div className="grid-2 collapse">
            <label className="field"><span>Folder</span>
              <FolderSelect cats={cats} value={catId} onChange={setCatId} />
            </label>
            {inSection(cats, catId) ? <p className="hint" style={{ alignSelf: "end" }}>Items (no minimum kg) — customers choose a quantity.</p> : (
            <label className="field"><span>Minimum weight</span>
              <select className="input" value={minKg} onChange={(e) => setMinKg(e.target.value)}>
                {WEIGHTS.map((w) => <option key={w} value={String(w)}>{formatKg(w)} kg</option>)}
              </select>
            </label>
            )}
          </div>
        )}
        <label className={`dropzone${drag ? " drag" : ""}`}
          onDragOver={(e) => { e.preventDefault(); setDrag(true); }} onDragLeave={() => setDrag(false)}
          onDrop={(e) => { e.preventDefault(); setDrag(false); add(e.dataTransfer.files); }}>
          <input type="file" accept="image/*" multiple className="sr-only" onChange={(e) => { add(e.target.files); e.target.value = ""; }} />
          <ImagePlus size={28} />
          <span>Drop photos here or <u>tap to choose</u> — many at once</span>
          <span className="xs" style={{ fontWeight: 400 }}>Each photo gets a design code ({(pathOf(cats, catId)[0]?.name ?? "D").replace(/[^A-Za-z]/g, "").charAt(0).toUpperCase() || "D"}-1, -2 …). Use only your own photos.</span>
        </label>
        <label className="btn camera-btn">
          <input type="file" accept="image/*" capture="environment" className="sr-only" onChange={(e) => { add(e.target.files); e.target.value = ""; }} />
          <Camera size={20} />Take photo with camera
        </label>
        {files.length > 0 && (
          <ul className="album-grid">
            {files.map((f) => (
              <li key={f.key} className="photo-tile">
                <img src={f.preview} alt="" style={{ objectFit: "cover" }} />
                {f.edited && <span className="tag butter cover">Adjusted</span>}
                <div className="acts">
                  <button type="button" aria-label="Adjust photo (crop, zoom)" disabled={!!progress} onClick={() => setAdjusting({ ...f, src: URL.createObjectURL(f.file) })}><Crop size={18} /></button>
                  <button type="button" aria-label="Remove" disabled={!!progress} onClick={() => { URL.revokeObjectURL(f.preview); setFiles((cur) => cur.filter((x) => x.key !== f.key)); }}><X size={18} /></button>
                </div>
              </li>
            ))}
          </ul>
        )}
        {files.length > 0 && <p className="hint">Tap <Crop size={13} style={{ verticalAlign: -2 }} /> on a photo to crop / zoom it. Photos you don’t adjust are centred automatically into a square.</p>}
        {err && <p className="banner err" role="alert">{err}</p>}
      </div>
      {adjusting && (
        <PhotoEditor src={adjusting.src} onCancel={() => setAdjusting(null)}
          onSave={(blob) => {
            setFiles((cur) => cur.map((x) => (x.key === adjusting.key ? { ...x, edited: blob, preview: URL.createObjectURL(blob) } : x)));
            setAdjusting(null);
          }} />
      )}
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
  const [busy, setBusy] = useState<string | null>(null);
  const [err, setErr] = useState<string | null>(null);
  const [editorSrc, setEditorSrc] = useState<{ src: string; fresh: boolean } | null>(null);
  const photo = cake.cake_photos?.[0];

  async function save() {
    setBusy("Saving…"); setErr(null);
    const catName = pathLabel(cats, catId || null) || "Cake";
    const { error } = await supabase.from("cakes").update({
      category_id: catId || null, min_weight_kg: Number(minKg), badge: badge || null, is_visible: visible,
      name: `${catName} ${cake.code ?? ""}`.trim(),
    }).eq("id", cake.id);
    setBusy(null);
    if (error) return setErr(errMsg(error));
    onDone("Saved");
  }

  /** Save an adjusted/replaced square photo. `fresh` = a newly chosen file (never watermarked yet). */
  async function savePhoto(blob: Blob, fresh: boolean) {
    setBusy("Saving photo…"); setErr(null);
    try {
      const already = !fresh && !!photo?.watermarked;
      const wm = already ? undefined : watermarkFor(store);
      const { full, thumb } = await makeCakeImages(blob, wm);
      const base = `${store.id}/cakes/${cake.id}/${uid()}`;
      await uploadMedia(`${base}.jpg`, full);
      await uploadMedia(`${base}_t.jpg`, thumb);
      const watermarked = already || !!wm;
      if (photo) {
        const { error } = await supabase.from("cake_photos").update({ path: `${base}.jpg`, thumb_path: `${base}_t.jpg`, watermarked }).eq("id", photo.id);
        if (error) throw error;
        await removeMedia([photo.path, photo.thumb_path]);
      } else {
        const { error } = await supabase.from("cake_photos").insert({ store_id: store.id, cake_id: cake.id, path: `${base}.jpg`, thumb_path: `${base}_t.jpg`, sort_order: 0, watermarked });
        if (error) throw error;
      }
      setEditorSrc(null);
      onDone(fresh ? "Photo replaced" : "Photo adjusted");
    } catch (e) {
      setErr(errMsg(e));
      setBusy(null);
      throw e;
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
          <div className="row" style={{ gap: 6 }}>
            {photo && <button className="btn sm" disabled={!!busy} onClick={() => setEditorSrc({ src: mediaUrl(photo.path)!, fresh: false })}><Crop size={16} />Adjust photo</button>}
            <label className="btn sm">
              <input type="file" accept="image/*" className="sr-only" disabled={!!busy} onChange={(e) => { const f = e.target.files?.[0]; if (f) setEditorSrc({ src: URL.createObjectURL(f), fresh: true }); e.target.value = ""; }} />
              <RefreshCw size={16} />Replace photo
            </label>
            <label className="btn sm" aria-label="Take new photo with camera">
              <input type="file" accept="image/*" capture="environment" className="sr-only" disabled={!!busy} onChange={(e) => { const f = e.target.files?.[0]; if (f) setEditorSrc({ src: URL.createObjectURL(f), fresh: true }); e.target.value = ""; }} />
              <Camera size={16} />Camera
            </label>
          </div>
        </div>
        <div className="grid-2 collapse">
          <label className="field"><span>Folder</span>
            <FolderSelect cats={cats} value={catId} onChange={setCatId} allowNone />
          </label>
          {!inSection(cats, catId) && (
          <label className="field"><span>Minimum weight</span>
            <select className="input" value={minKg} onChange={(e) => setMinKg(e.target.value)}>
              {WEIGHTS.map((w) => <option key={w} value={String(w)}>{formatKg(w)} kg</option>)}
              {!WEIGHTS.includes(Number(minKg)) && <option value={minKg}>{minKg} kg</option>}
            </select>
          </label>
          )}
        </div>
        <div className="field">
          <span className="label">Badge</span>
          <div className="seg" role="group" aria-label="Badge">
            <button type="button" aria-pressed={badge === ""} onClick={() => setBadge("")}>None</button>
            <button type="button" aria-pressed={badge === "bestseller"} onClick={() => setBadge("bestseller")}>{BADGES.bestseller.emoji} {BADGES.bestseller.label}</button>
            <button type="button" aria-pressed={badge === "recommended"} onClick={() => setBadge("recommended")}>{BADGES.recommended.emoji} {BADGES.recommended.label}</button>
          </div>
        </div>
        <label className="check" style={{ justifyContent: "space-between" }}><span>Show in album</span>
          <span className="switch"><input type="checkbox" checked={visible} onChange={(e) => setVisible(e.target.checked)} /><span /></span></label>
        {err && <p className="banner err" role="alert">{err}</p>}
      </div>
      {editorSrc && (
        <PhotoEditor src={editorSrc.src} title={editorSrc.fresh ? "Set up new photo" : "Adjust photo"}
          onCancel={() => setEditorSrc(null)} onSave={(blob) => savePhoto(blob, editorSrc.fresh)} />
      )}
    </Sheet>
  );
}

/** <select> with the whole folder tree, indented by level. */
export function FolderSelect({ cats, value, onChange, allowNone }: { cats: Category[]; value: string; onChange: (v: string) => void; allowNone?: boolean }) {
  return (
    <select className="input" value={value} onChange={(e) => onChange(e.target.value)}>
      {allowNone && <option value="">No folder</option>}
      {flatTree(cats).map(({ folder, depth }) => (
        <option key={folder.id} value={folder.id}>{"\u00a0\u00a0\u00a0".repeat(depth - 1)}{depth > 1 ? "└ " : ""}{folder.name}</option>
      ))}
    </select>
  );
}
