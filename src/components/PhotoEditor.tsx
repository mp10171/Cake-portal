import { useEffect, useLayoutEffect, useRef, useState } from "react";
import { Check, Maximize, Minimize, Minus, Plus, RotateCw, Undo2 } from "lucide-react";
import Sheet from "./Sheet";
import { clampCrop, containScale, coverScale, loadImageEl, renderSquareCrop, rotatedSize, type CropState } from "../lib/image";

/**
 * Square photo editor: drag to move, pinch / slider / buttons to zoom, rotate,
 * "Fit whole cake" (contain) and "Fill square" (cover). Saves a square JPEG.
 */
export default function PhotoEditor({ src, onCancel, onSave, title = "Adjust photo" }: {
  src: string; onCancel: () => void; onSave: (blob: Blob) => void | Promise<void>; title?: string;
}) {
  const frameRef = useRef<HTMLDivElement>(null);
  const [img, setImg] = useState<HTMLImageElement | null>(null);
  const [frame, setFrame] = useState(320);
  const [crop, setCrop] = useState<CropState>({ scale: 1, x: 0, y: 0, rotate: 0 });
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  const pointers = useRef(new Map<number, { x: number; y: number }>());
  const pinch = useRef<{ dist: number; scale: number } | null>(null);

  useEffect(() => {
    let alive = true;
    loadImageEl(src).then((i) => { if (alive) setImg(i); }).catch(() => setErr("Could not open this photo"));
    return () => { alive = false; };
  }, [src]);

  useLayoutEffect(() => {
    const el = frameRef.current;
    if (!el) return;
    const measure = () => setFrame(el.clientWidth || 320);
    measure();
    const ro = new ResizeObserver(measure);
    ro.observe(el);
    return () => ro.disconnect();
  }, []);

  const dims = img ? rotatedSize(img, crop.rotate) : { w: 1, h: 1 };
  const minS = img ? containScale(dims.w, dims.h, frame) : 1;
  const fillS = img ? coverScale(dims.w, dims.h, frame) : 1;
  const maxS = fillS * 4;

  // start at "fill square" whenever the photo, frame size or rotation changes
  useEffect(() => {
    if (!img) return;
    setCrop((c) => clampCrop({ ...c, scale: coverScale(rotatedSize(img, c.rotate).w, rotatedSize(img, c.rotate).h, frame), x: 0, y: 0 }, dims.w, dims.h, frame));
  }, [img, frame, crop.rotate]); // eslint-disable-line react-hooks/exhaustive-deps

  const set = (patch: Partial<CropState>) => setCrop((c) => clampCrop({ ...c, ...patch, scale: Math.min(maxS, Math.max(minS, patch.scale ?? c.scale)) }, dims.w, dims.h, frame));
  const zoomBy = (f: number) => set({ scale: crop.scale * f });

  function onDown(e: React.PointerEvent) {
    (e.target as Element).setPointerCapture?.(e.pointerId);
    pointers.current.set(e.pointerId, { x: e.clientX, y: e.clientY });
    if (pointers.current.size === 2) {
      const [a, b] = [...pointers.current.values()];
      pinch.current = { dist: Math.hypot(a.x - b.x, a.y - b.y), scale: crop.scale };
    }
  }
  function onMove(e: React.PointerEvent) {
    const prev = pointers.current.get(e.pointerId);
    if (!prev) return;
    pointers.current.set(e.pointerId, { x: e.clientX, y: e.clientY });
    if (pointers.current.size === 2 && pinch.current) {
      const [a, b] = [...pointers.current.values()];
      set({ scale: pinch.current.scale * (Math.hypot(a.x - b.x, a.y - b.y) / pinch.current.dist) });
    } else if (pointers.current.size === 1) {
      set({ x: crop.x + (e.clientX - prev.x), y: crop.y + (e.clientY - prev.y) });
    }
  }
  function onUp(e: React.PointerEvent) {
    pointers.current.delete(e.pointerId);
    if (pointers.current.size < 2) pinch.current = null;
  }

  async function save() {
    if (!img) return;
    setBusy(true); setErr(null);
    try { await onSave(await renderSquareCrop(img, crop, frame)); }
    catch (e) { setErr((e as Error).message); setBusy(false); }
  }

  const pct = Math.round(((crop.scale - minS) / Math.max(1e-6, maxS - minS)) * 100);

  return (
    <Sheet onClose={onCancel} label={title}
      footer={<div className="row"><button className="btn" onClick={onCancel} disabled={busy}>Cancel</button><span className="spacer" /><button className="btn primary" onClick={save} disabled={busy || !img}><Check size={18} />{busy ? "Saving…" : "Save photo"}</button></div>}>
      <div className="sheet-body stack">
        <h2 className="h2">{title}</h2>
        <p className="small muted">Drag to move · pinch or use the slider to zoom. Customers see exactly this square.</p>
        <div ref={frameRef} className="crop-frame" onPointerDown={onDown} onPointerMove={onMove} onPointerUp={onUp} onPointerCancel={onUp}
             onWheel={(e) => zoomBy(e.deltaY < 0 ? 1.06 : 1 / 1.06)} role="img" aria-label="Photo crop area">
          {img ? (
            <img src={src} alt="" draggable={false} style={{
              width: img.naturalWidth, height: img.naturalHeight,
              transform: `translate(-50%, -50%) translate(${crop.x}px, ${crop.y}px) rotate(${crop.rotate}deg) scale(${crop.scale})`,
            }} />
          ) : <div className="spinner" />}
          <span className="crop-grid" aria-hidden />
        </div>
        <div className="row" style={{ gap: 8 }}>
          <button className="btn icon-btn" aria-label="Zoom out" onClick={() => zoomBy(1 / 1.15)}><Minus size={18} /></button>
          <input type="range" min={0} max={100} value={pct} aria-label="Zoom" style={{ flex: 1, accentColor: "var(--primary)" }}
            onChange={(e) => set({ scale: minS + (Number(e.target.value) / 100) * (maxS - minS) })} />
          <button className="btn icon-btn" aria-label="Zoom in" onClick={() => zoomBy(1.15)}><Plus size={18} /></button>
        </div>
        <div className="crop-actions">
          <button className="btn sm" onClick={() => set({ scale: minS, x: 0, y: 0 })}><Minimize size={16} />Fit whole cake</button>
          <button className="btn sm" onClick={() => set({ scale: fillS, x: 0, y: 0 })}><Maximize size={16} />Fill square</button>
          <button className="btn sm" onClick={() => setCrop((c) => ({ ...c, rotate: (c.rotate + 90) % 360 }))}><RotateCw size={16} />Rotate</button>
          <button className="btn sm ghost" onClick={() => { if (img) setCrop({ scale: coverScale(img.naturalWidth, img.naturalHeight, frame), x: 0, y: 0, rotate: 0 }); }}><Undo2 size={16} />Reset</button>
        </div>
        {err && <p className="banner err" role="alert">{err}</p>}
      </div>
    </Sheet>
  );
}
