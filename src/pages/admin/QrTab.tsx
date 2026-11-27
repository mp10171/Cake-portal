import { useEffect, useState } from "react";
import type { StoreProps } from "./AdminApp";
import { mediaUrl, PORTAL_NAME, storeUrl } from "../../config";
import { useToast } from "../../components/Toast";

async function qrDataUrl(text: string, width: number): Promise<string> {
  const QR = await import("qrcode");
  return QR.toDataURL(text, { width, margin: 2, errorCorrectionLevel: "M", color: { dark: "#000000", light: "#ffffff" } });
}

function download(href: string, filename: string) {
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
async function drawStandee(store: StoreProps["store"]): Promise<HTMLCanvasElement> {
  const W = 1748, H = 2480;
  const c = document.createElement("canvas");
  c.width = W; c.height = H;
  const ctx = c.getContext("2d")!;
  await Promise.all([
    document.fonts.load('700 80px "Baloo Bhai 2"', "Scan મેનુ"),
    document.fonts.load('400 48px "Baloo Bhai 2"', "Scan મેનુ"),
  ]).catch(() => undefined);

  ctx.fillStyle = "#ffffff"; ctx.fillRect(0, 0, W, H);
  ctx.fillStyle = "#b4235a"; ctx.fillRect(0, 0, W, 520);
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

  ctx.fillStyle = "#2b1d1a";
  ctx.font = '700 96px "Baloo Bhai 2", sans-serif';
  ctx.fillText("Scan to see our cake menu", W / 2, 680);
  ctx.font = '600 72px "Baloo Bhai 2", sans-serif';
  ctx.fillStyle = "#6d5852";
  ctx.fillText("કેક મેનુ જોવા માટે સ્કેન કરો", W / 2, 800);

  const qr = await loadImage(await qrDataUrl(storeUrl(store.slug), 1100));
  ctx.drawImage(qr, (W - 1100) / 2, 900, 1100, 1100);

  ctx.fillStyle = "#2b1d1a";
  ctx.font = '600 56px "Baloo Bhai 2", sans-serif';
  ctx.fillText("Order on WhatsApp in 1 tap · WhatsApp પર ઓર્ડર કરો", W / 2, 2100);
  ctx.font = '400 44px "Baloo Bhai 2", sans-serif';
  ctx.fillStyle = "#6d5852";
  ctx.fillText(storeUrl(store.slug).replace(/^https?:\/\//, ""), W / 2, 2190);
  if (store.phone) ctx.fillText(`Phone: ${store.phone}`, W / 2, 2260);

  ctx.fillStyle = "#ffffff";
  ctx.font = '400 40px "Baloo Bhai 2", sans-serif';
  ctx.fillText(`Powered by ${PORTAL_NAME}`, W / 2, H - 70);
  return c;
}

export default function QrTab({ store }: StoreProps) {
  const url = storeUrl(store.slug);
  const [preview, setPreview] = useState<string | null>(null);
  const [busy, setBusy] = useState<string | null>(null);
  const toast = useToast();

  useEffect(() => { qrDataUrl(url, 480).then(setPreview).catch(() => setPreview(null)); }, [url]);

  async function png() {
    setBusy("png");
    try { download(await qrDataUrl(url, 1024), `${store.slug}-qr.png`); } finally { setBusy(null); }
  }

  async function pdf() {
    setBusy("pdf");
    try {
      const [canvas, { jsPDF }] = await Promise.all([drawStandee(store), import("jspdf")]);
      const doc = new jsPDF({ orientation: "portrait", unit: "mm", format: "a5" });
      doc.addImage(canvas.toDataURL("image/jpeg", 0.92), "JPEG", 0, 0, 148, 210);
      doc.save(`${store.slug}-standee-A5.pdf`);
    } catch (e) {
      toast.show("Could not create PDF: " + (e as Error).message);
    } finally { setBusy(null); }
  }

  async function share() {
    try {
      if (navigator.share) await navigator.share({ title: store.name, text: `Our cake menu – ${store.name}`, url });
      else { await navigator.clipboard.writeText(url); toast.show("Link copied"); }
    } catch { /* cancelled */ }
  }

  return (
    <section className="stack">
      <h1 style={{ fontSize: 22 }}>QR code</h1>
      <div className="card pad stack center">
        <div className="qr-preview">{preview ? <img src={preview} alt={`QR code for ${url}`} width={240} height={240} /> : <div className="spinner" />}</div>
        <a href={url} target="_blank" rel="noopener noreferrer" style={{ wordBreak: "break-all" }}>{url}</a>
        <div className="grid-2 collapse">
          <button className="btn" onClick={png} disabled={!!busy}>{busy === "png" ? "Preparing…" : "Download PNG"}</button>
          <button className="btn primary" onClick={pdf} disabled={!!busy}>{busy === "pdf" ? "Preparing…" : "A5 standee PDF"}</button>
        </div>
        <button className="btn ghost" onClick={share}>Share menu link</button>
        <p className="small muted" style={{ margin: 0 }}>Print the A5 PDF on thick paper and put it in a table standee or at the counter.</p>
      </div>
      {toast.node}
    </section>
  );
}
