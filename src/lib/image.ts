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

export async function compressImage(file: Blob, maxSize = 1200, quality = 0.8): Promise<Blob> {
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

  const blob = await new Promise<Blob | null>((resolve) => canvas.toBlob(resolve, "image/jpeg", quality));
  if (!blob) throw new Error("Could not compress image");
  return blob;
}

/** Full image (1200px) + grid thumbnail (480px) */
export async function makeCakeImages(file: File): Promise<{ full: Blob; thumb: Blob }> {
  const full = await compressImage(file, 1200, 0.8);
  const thumb = await compressImage(full, 480, 0.72);
  return { full, thumb };
}
