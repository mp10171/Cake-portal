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
export async function makeCakeImages(file: File, watermark?: string): Promise<{ full: Blob; thumb: Blob }> {
  const full = await compressImage(file, 1200, 0.8, watermark);
  const thumb = await compressImage(full, 480, 0.72);
  return { full, thumb };
}
