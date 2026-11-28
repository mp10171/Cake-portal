import { useEffect, useState } from "react";
import type { StoreProps } from "./AdminApp";
import { storeUrl } from "../../config";
import { downloadQrPng, downloadStandeePdf, qrDataUrl } from "../../lib/qr";
import { Download, FileText, Share2 } from "lucide-react";
import { useFeedback } from "../../components/Feedback";

export default function QrTab({ store }: StoreProps) {
  const url = storeUrl(store.slug);
  const [preview, setPreview] = useState<string | null>(null);
  const [busy, setBusy] = useState<string | null>(null);
  const { toast } = useFeedback();

  useEffect(() => { qrDataUrl(url, 480).then(setPreview).catch(() => setPreview(null)); }, [url]);

  async function png() {
    setBusy("png");
    try { await downloadQrPng(store); } finally { setBusy(null); }
  }

  async function pdf() {
    setBusy("pdf");
    try {
      await downloadStandeePdf(store);
    } catch (e) {
      toast("Could not create PDF: " + (e as Error).message, "err");
    } finally { setBusy(null); }
  }

  async function share() {
    try {
      if (navigator.share) await navigator.share({ title: store.name, text: `Our cake menu – ${store.name}`, url });
      else { await navigator.clipboard.writeText(url); toast("Menu link copied"); }
    } catch { /* cancelled */ }
  }

  return (
    <section className="stack">
      <div className="page-head"><h1 className="h1">QR code</h1></div>
      <div className="card pad-lg stack center" style={{ justifyItems: "center" }}>
        <div className="qr-preview">{preview ? <img src={preview} alt={`QR code for ${url}`} width={240} height={240} /> : <div className="spinner" />}</div>
        <a href={url} target="_blank" rel="noopener noreferrer" style={{ wordBreak: "break-all" }}>{url}</a>
        <div className="grid-2 collapse" style={{ width: "100%", maxWidth: 480 }}>
          <button className="btn" onClick={png} disabled={!!busy}><Download size={18} />{busy === "png" ? "Preparing…" : "QR as PNG"}</button>
          <button className="btn primary" onClick={pdf} disabled={!!busy}><FileText size={18} />{busy === "pdf" ? "Preparing…" : "A5 standee PDF"}</button>
        </div>
        <button className="btn ghost" onClick={share}><Share2 size={18} />Share menu link</button>
        <p className="small muted">Print the A5 PDF on thick paper and put it in a table standee or at the counter.</p>
      </div>
    </section>
  );
}
