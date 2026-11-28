import { useEffect, useState } from "react";
import { ImagePlus, Loader2, MessageCircle, Phone, Wand2, X } from "lucide-react";
import { todayISO } from "../../lib/format";
import { compressImage } from "../../lib/image";
import { logInquiry, uploadSpecialPhoto } from "../../lib/publicApi";
import type { PublicStore } from "../../lib/types";
import { specialInquiryText, waLink } from "../../lib/whatsapp";

const OCCASIONS = ["Birthday", "Anniversary", "Wedding", "Engagement", "Baby shower", "Corporate", "Festival", "Other"];

type PhotoState = { preview: string; status: "uploading" | "done" | "error"; url?: string; error?: string };

export default function SpecialOrder({ store }: { store: PublicStore }) {
  const [name, setName] = useState("");
  const [occasion, setOccasion] = useState("Birthday");
  const [kg, setKg] = useState("1");
  const [date, setDate] = useState("");
  const [design, setDesign] = useState("");
  const [eggless, setEggless] = useState<"" | "yes" | "no">("");
  const [photo, setPhoto] = useState<PhotoState | null>(null);

  useEffect(() => () => { if (photo) URL.revokeObjectURL(photo.preview); }, [photo]);

  async function pickPhoto(file?: File) {
    if (!file || !file.type.startsWith("image/")) return;
    const preview = URL.createObjectURL(file);
    setPhoto({ preview, status: "uploading" });
    try {
      const small = await compressImage(file, 1280, 0.8);
      const url = await uploadSpecialPhoto(store.slug, small);
      setPhoto({ preview, status: "done", url });
    } catch (e) {
      setPhoto({ preview, status: "error", error: (e as Error).message });
    }
  }

  const kgNum = Number(kg) > 0 ? Math.round(Number(kg) * 2) / 2 : null;
  const text = specialInquiryText(store, {
    name, occasion, kg: kgNum, neededOn: date, design,
    eggless: store.all_eggless ? null : eggless === "" ? null : eggless === "yes",
    photoUrl: photo?.status === "done" ? photo.url : null,
  });
  const uploading = photo?.status === "uploading";

  return (
    <section aria-labelledby="special-h" className="card pad-lg stack" style={{ marginTop: 32, background: "linear-gradient(160deg, var(--surface), var(--butter-soft))" }}>
      <div className="row" style={{ alignItems: "flex-start", gap: 14 }}>
        <span className="brand-mark" style={{ background: "var(--butter)", color: "var(--butter-ink)", boxShadow: "none" }}><Wand2 size={22} /></span>
        <div className="stack tight">
          <h2 id="special-h" className="section-title">Special order cake</h2>
          <p className="muted small">Custom design, theme or photo cake? Tell us your idea and add a photo. <span lang="gu">તમારી ડિઝાઇન અને ફોટો મોકલો.</span></p>
        </div>
      </div>
      <div className="grid-2 collapse">
        <label className="field"><span>Your name</span>
          <input className="input" value={name} maxLength={50} onChange={(e) => setName(e.target.value)} autoComplete="name" />
        </label>
        <label className="field"><span>Occasion</span>
          <select className="input" value={occasion} onChange={(e) => setOccasion(e.target.value)}>
            {OCCASIONS.map((o) => <option key={o}>{o}</option>)}
          </select>
        </label>
        <label className="field"><span>Weight (kg)</span>
          <input className="input" type="number" inputMode="decimal" min={0.5} step={0.5} max={50} value={kg} onChange={(e) => setKg(e.target.value)} />
        </label>
        <label className="field"><span>Needed on</span>
          <input className="input" type="date" value={date} min={todayISO()} onChange={(e) => setDate(e.target.value)} />
        </label>
      </div>
      {!store.all_eggless && (
        <label className="field"><span>Eggless?</span>
          <select className="input" value={eggless} onChange={(e) => setEggless(e.target.value as "" | "yes" | "no")}>
            <option value="">No preference</option>
            <option value="yes">Eggless</option>
            <option value="no">With egg</option>
          </select>
        </label>
      )}
      <label className="field"><span>Design idea</span>
        <textarea className="input" value={design} maxLength={500} onChange={(e) => setDesign(e.target.value)} placeholder="Theme, colours, message, number of tiers…" />
      </label>

      <div className="field">
        <span className="label">Reference photo (optional)</span>
        {!photo ? (
          <label className="dropzone">
            <input type="file" accept="image/*" className="sr-only" onChange={(e) => { void pickPhoto(e.target.files?.[0]); e.target.value = ""; }} />
            <ImagePlus size={26} />
            <span>Add a design photo or a photo to print on the cake</span>
            <span className="xs" style={{ fontWeight: 400 }}>Only the shop can open it, through the link in your WhatsApp message.</span>
          </label>
        ) : (
          <div className="row" style={{ alignItems: "center", gap: 12 }}>
            <div className="photo-tile" style={{ width: 96, flexShrink: 0 }}><img src={photo.preview} alt="Your reference photo" /></div>
            <div className="stack tight" style={{ flex: 1 }}>
              {photo.status === "uploading" && <span className="row small muted"><Loader2 size={16} className="spin" />Uploading photo…</span>}
              {photo.status === "done" && <span className="small" style={{ color: "var(--green)", fontWeight: 700 }}>✓ Photo added — the link goes with your WhatsApp message</span>}
              {photo.status === "error" && <span className="small" style={{ color: "var(--red)" }}>{photo.error}</span>}
              <button type="button" className="btn sm" style={{ justifySelf: "start" }} onClick={() => setPhoto(null)} disabled={uploading}><X size={16} />Remove photo</button>
            </div>
          </div>
        )}
      </div>

      {store.whatsapp ? (
        <a className="btn wa lg block" href={uploading ? undefined : waLink(store.whatsapp, text)} target="_blank" rel="noopener noreferrer"
           aria-disabled={uploading} style={uploading ? { opacity: 0.6, pointerEvents: "none" } : undefined}
           onClick={() => logInquiry(store.id, "special", { kg: kgNum, neededOn: date })}>
          {uploading ? <><Loader2 size={22} className="spin" />Uploading photo…</> : <><MessageCircle size={22} />Send special order on WhatsApp</>}
        </a>
      ) : store.phone ? (
        <a className="btn primary lg block" href={`tel:${store.phone.replace(/[^\d+]/g, "")}`}><Phone size={20} /> Call the shop</a>
      ) : null}
    </section>
  );
}
