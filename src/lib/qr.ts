// QR code PNG + printable A5 table standee PDF (used by store admin and super admin).
import { mediaUrl, PORTAL_NAME, storeUrl } from "../config";

export interface QrStore { slug: string; name: string; branch: string | null; phone?: string | null; logo_path?: string | null }

export async function qrDataUrl(text: string, width: number): Promise<string> {
  const QR = await import("qrcode");
  return QR.toDataURL(text, { width, margin: 2, errorCorrectionLevel: "M", color: { dark: "#000000", light: "#ffffff" } });
}

export function download(href: string, filename: string) {
  const a = document.createElement("a");
  a.href = href;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  a.remove();
}

function loadImage(src: string, cors = false): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const img = new Image();
    if (cors) img.crossOrigin = "anonymous";
    img.onload = () => resolve(img);
    img.onerror = reject;
    img.src = src;
  });
}

function fitText(ctx: CanvasRenderingContext2D, text: string, maxWidth: number, startPx: number, weight = 700): number {
  let px = startPx;
  do {
    ctx.font = `${weight} ${px}px "Baloo Bhai 2", sans-serif`;
    if (ctx.measureText(text).width <= maxWidth) break;
    px -= 4;
  } while (px > 24);
  return px;
}

/** A5 portrait at 300 dpi, drawn on canvas so Gujarati text renders with the web font. */
async function drawStandee(store: QrStore): Promise<HTMLCanvasElement> {
  const W = 1748, H = 2480;
  const c = document.createElement("canvas");
  c.width = W; c.height = H;
  const ctx = c.getContext("2d")!;
  await Promise.all([
    document.fonts.load('700 80px "Baloo Bhai 2"', "Scan મેનુ"),
    document.fonts.load('400 48px "Baloo Bhai 2"', "Scan મેનુ"),
  ]).catch(() => undefined);

  ctx.fillStyle = "#ffffff"; ctx.fillRect(0, 0, W, H);
  ctx.fillStyle = "#c92e57"; ctx.fillRect(0, 0, W, 520);
  ctx.fillStyle = "#ffd66b"; ctx.fillRect(0, 520, W, 18);
  ctx.fillStyle = "#c92e57";
  ctx.fillRect(0, H - 140, W, 140);
  ctx.textAlign = "center"; ctx.textBaseline = "middle";

  let y = 140;
  if (store.logo_path) {
    try {
      const logo = await loadImage(mediaUrl(store.logo_path)!, true);
      ctx.save();
      ctx.beginPath(); ctx.arc(W / 2, 200, 130, 0, Math.PI * 2); ctx.closePath();
      ctx.fillStyle = "#fff"; ctx.fill(); ctx.clip();
      ctx.drawImage(logo, W / 2 - 130, 70, 260, 260);
      ctx.restore();
      y = 400;
    } catch { /* logo is optional */ }
  }
  ctx.fillStyle = "#ffffff";
  fitText(ctx, store.name, W - 200, 120);
  ctx.fillText(store.name, W / 2, y === 140 ? 230 : y);
  if (store.branch) {
    ctx.font = '400 60px "Baloo Bhai 2", sans-serif';
    ctx.fillText(store.branch, W / 2, y === 140 ? 360 : y + 90);
  }

  ctx.fillStyle = "#3a221c";
  ctx.font = '700 96px "Baloo Bhai 2", sans-serif';
  ctx.fillText("Scan to see our cake menu", W / 2, 680);
  ctx.font = '600 72px "Baloo Bhai 2", sans-serif';
  ctx.fillStyle = "#735248";
  ctx.fillText("કેક મેનુ જોવા માટે સ્કેન કરો", W / 2, 800);

  const qr = await loadImage(await qrDataUrl(storeUrl(store.slug), 1100));
  ctx.drawImage(qr, (W - 1100) / 2, 900, 1100, 1100);

  ctx.fillStyle = "#3a221c";
  ctx.font = '600 56px "Baloo Bhai 2", sans-serif';
  ctx.fillText("Order on WhatsApp in 1 tap · WhatsApp પર ઓર્ડર કરો", W / 2, 2100);
  ctx.font = '400 44px "Baloo Bhai 2", sans-serif';
  ctx.fillStyle = "#735248";
  ctx.fillText(storeUrl(store.slug).replace(/^https?:\/\//, ""), W / 2, 2190);
  if (store.phone) ctx.fillText(`Phone: ${store.phone}`, W / 2, 2260);

  ctx.fillStyle = "#ffffff";
  ctx.font = '400 40px "Baloo Bhai 2", sans-serif';
  ctx.fillText(`Powered by ${PORTAL_NAME}`, W / 2, H - 70);
  return c;
}


export async function downloadQrPng(store: QrStore): Promise<void> {
  download(await qrDataUrl(storeUrl(store.slug), 1024), `${store.slug}-qr.png`);
}

export async function downloadStandeePdf(store: QrStore): Promise<void> {
  const [canvas, { jsPDF }] = await Promise.all([drawStandee(store), import("jspdf")]);
  const doc = new jsPDF({ orientation: "portrait", unit: "mm", format: "a5" });
  doc.addImage(canvas.toDataURL("image/jpeg", 0.92), "JPEG", 0, 0, 148, 210);
  doc.save(`${store.slug}-standee-A5.pdf`);
}
