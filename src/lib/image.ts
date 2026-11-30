// Client-side image compression: downscale to maxSize px (longest side) and encode JPEG.

async function loadBitmap(file: Blob): Promise<ImageBitmap | HTMLImageElement> {
  if ("createImageBitmap" in window) {
    try {
      return await createImageBitmap(file, { imageOrientation: "from-image" } as ImageBitmapOptions);
    } catch {
      /* fall through for older WebViews / HEIC etc. */
    }
  }
  const url = URL.createObjectURL(file);
  try {
    const img = new Image();
    img.decoding = "async";
    img.src = url;
    await img.decode();
    return img;
  } finally {
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  }
}

/**
 * Burn a watermark into the photo: faint diagonal repeated shop name + a clear label bottom-right.
 * Screenshots or downloads of the photo therefore always show whose design it is.
 */
export function drawWatermark(ctx: CanvasRenderingContext2D, w: number, h: number, text: string): void {
  const label = text.trim().slice(0, 48);
  if (!label) return;
  const base = Math.max(14, Math.round(Math.min(w, h) / 22));
  ctx.save();
  // diagonal tiled text
  ctx.translate(w / 2, h / 2);
  ctx.rotate(-Math.PI / 6);
  ctx.font = `700 ${base}px "Baloo Bhai 2", system-ui, sans-serif`;
  ctx.textAlign = "center";
  ctx.textBaseline = "middle";
  const stepX = ctx.measureText(label).width + base * 3;
  const stepY = base * 4.2;
  const span = Math.hypot(w, h);
  for (let y = -span / 2, row = 0; y < span / 2; y += stepY, row++) {
    for (let x = -span / 2 + (row % 2 ? stepX / 2 : 0); x < span / 2; x += stepX) {
      ctx.fillStyle = "rgba(255,255,255,0.20)";
      ctx.fillText(label, x, y);
      ctx.strokeStyle = "rgba(0,0,0,0.10)";
      ctx.lineWidth = 1;
      ctx.strokeText(label, x, y);
    }
  }
  ctx.restore();
  // bottom-right label
  ctx.save();
  const fs = Math.max(13, Math.round(base * 0.9));
  ctx.font = `700 ${fs}px "Baloo Bhai 2", system-ui, sans-serif`;
  const tw = ctx.measureText(`© ${label}`).width;
  const pad = fs * 0.6;
  const bw = tw + pad * 2, bh = fs * 1.7;
  const x = w - bw - fs * 0.6, y = h - bh - fs * 0.6;
  ctx.fillStyle = "rgba(0,0,0,0.45)";
  ctx.beginPath();
  ctx.roundRect?.(x, y, bw, bh, bh / 2);
  if (!ctx.roundRect) ctx.rect(x, y, bw, bh);
  ctx.fill();
  ctx.fillStyle = "rgba(255,255,255,0.95)";
  ctx.textBaseline = "middle";
  ctx.fillText(`© ${label}`, x + pad, y + bh / 2);
  ctx.restore();
}

export async function compressImage(file: Blob, maxSize = 1200, quality = 0.8, watermark?: string): Promise<Blob> {
  const src = await loadBitmap(file);
  const w = "naturalWidth" in src ? src.naturalWidth : src.width;
  const h = "naturalHeight" in src ? src.naturalHeight : src.height;
  if (!w || !h) throw new Error("Could not read this image. Please choose a JPG or PNG photo.");
  const scale = Math.min(1, maxSize / Math.max(w, h));
  const cw = Math.max(1, Math.round(w * scale));
  const ch = Math.max(1, Math.round(h * scale));

  const canvas = document.createElement("canvas");
  canvas.width = cw;
  canvas.height = ch;
  const ctx = canvas.getContext("2d");
  if (!ctx) throw new Error("Canvas not supported");
  ctx.fillStyle = "#ffffff"; // transparent PNG logos must not turn black in JPEG
  ctx.fillRect(0, 0, cw, ch);
  ctx.imageSmoothingQuality = "high";
  ctx.drawImage(src as CanvasImageSource, 0, 0, cw, ch);
  if ("close" in src) src.close();
  if (watermark) {
    try { await document.fonts?.load(`700 32px "Baloo Bhai 2"`); } catch { /* fallback font is fine */ }
    drawWatermark(ctx, cw, ch, watermark);
  }

  const blob = await new Promise<Blob | null>((resolve) => canvas.toBlob(resolve, "image/jpeg", quality));
  if (!blob) throw new Error("Could not compress image");
  return blob;
}

/** Full image (1200px) + grid thumbnail (480px). With `watermark`, the shop name is burned into both. */
export async function makeCakeImages(file: Blob, watermark?: string): Promise<{ full: Blob; thumb: Blob }> {
  const full = await compressImage(file, 1200, 0.8, watermark);
  const thumb = await compressImage(full, 480, 0.72);
  return { full, thumb };
}

/* ---------- Square crop (photo editor + automatic centre crop) ---------- */
export interface CropState { scale: number; x: number; y: number; rotate: number } // x/y in frame px, rotate in degrees (0/90/180/270)

export async function loadImageEl(src: string): Promise<HTMLImageElement> {
  const img = new Image();
  img.crossOrigin = "anonymous"; // Supabase public storage sends CORS headers, so the canvas stays exportable
  img.decoding = "async";
  img.src = src;
  await img.decode();
  return img;
}

/** Rotated natural size. */
export function rotatedSize(img: { naturalWidth: number; naturalHeight: number }, rotate: number) {
  const r = ((rotate % 360) + 360) % 360;
  return r === 90 || r === 270 ? { w: img.naturalHeight, h: img.naturalWidth } : { w: img.naturalWidth, h: img.naturalHeight };
}

export function coverScale(w: number, h: number, frame: number) { return Math.max(frame / w, frame / h); }
export function containScale(w: number, h: number, frame: number) { return Math.min(frame / w, frame / h); }

/** Keep the photo covering the frame where it is big enough; centre it on an axis where it is smaller. */
export function clampCrop(c: CropState, w: number, h: number, frame: number): CropState {
  const sw = w * c.scale, sh = h * c.scale;
  const mx = Math.max(0, (sw - frame) / 2), my = Math.max(0, (sh - frame) / 2);
  return { ...c, x: sw <= frame ? 0 : Math.min(mx, Math.max(-mx, c.x)), y: sh <= frame ? 0 : Math.min(my, Math.max(-my, c.y)) };
}

/** Render the square crop to a JPEG (white background where the photo does not cover). */
export async function renderSquareCrop(img: HTMLImageElement, c: CropState, frame: number, out = 1600): Promise<Blob> {
  const k = out / frame;
  const canvas = document.createElement("canvas");
  canvas.width = out; canvas.height = out;
  const ctx = canvas.getContext("2d")!;
  ctx.fillStyle = "#ffffff";
  ctx.fillRect(0, 0, out, out);
  ctx.imageSmoothingQuality = "high";
  ctx.translate(out / 2 + c.x * k, out / 2 + c.y * k);
  ctx.rotate((c.rotate * Math.PI) / 180);
  ctx.scale(c.scale * k, c.scale * k);
  ctx.drawImage(img, -img.naturalWidth / 2, -img.naturalHeight / 2);
  const blob = await new Promise<Blob | null>((r) => canvas.toBlob(r, "image/jpeg", 0.92));
  if (!blob) throw new Error("Could not process photo");
  return blob;
}

/** Automatic centre "fill square" crop for photos the owner did not adjust. */
export async function autoSquare(file: Blob): Promise<Blob> {
  const url = URL.createObjectURL(file);
  try {
    const img = await loadImageEl(url);
    const frame = 1000;
    const s = coverScale(img.naturalWidth, img.naturalHeight, frame);
    return await renderSquareCrop(img, { scale: s, x: 0, y: 0, rotate: 0 }, frame);
  } finally {
    URL.revokeObjectURL(url);
  }
}
