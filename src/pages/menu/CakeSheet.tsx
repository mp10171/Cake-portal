import { useEffect, useRef, useState } from "react";
import Sheet from "../../components/Sheet";
import { CakeIcon, PhoneIcon, WhatsAppIcon } from "../../components/Icons";
import { mediaUrl } from "../../config";
import { clampWeight, estimateTotal, formatINR, formatKg, todayISO } from "../../lib/format";
import { logInquiry, logView } from "../../lib/publicApi";
import type { PublicCake, PublicStore } from "../../lib/types";
import { cakeInquiryText, waLink } from "../../lib/whatsapp";
import EggTag from "../../components/EggTag";

export default function CakeSheet({ store, cake, onClose }: { store: PublicStore; cake: PublicCake; onClose: () => void }) {
  const min = Number(cake.min_weight_kg) || 0.5;
  const [kg, setKg] = useState(min);
  const [message, setMessage] = useState("");
  const [name, setName] = useState("");
  const [date, setDate] = useState("");
  const [slide, setSlide] = useState(0);
  const galleryRef = useRef<HTMLDivElement>(null);

  useEffect(() => { logView(store.id, cake.id); }, [store.id, cake.id]);

  const total = estimateTotal(cake.price_per_kg, kg);
  const text = cakeInquiryText(store, cake, { kg, message, neededOn: date, name });
  const href = store.whatsapp ? waLink(store.whatsapp, text) : undefined;

  const onScroll = () => {
    const g = galleryRef.current;
    if (g) setSlide(Math.round(g.scrollLeft / g.clientWidth));
  };
  const goTo = (i: number) => {
    const g = galleryRef.current;
    if (g) g.scrollTo({ left: i * g.clientWidth, behavior: "smooth" });
  };

  const footer = href ? (
    <a className="btn wa block" href={href} target="_blank" rel="noopener noreferrer"
       onClick={() => logInquiry(store.id, "cake", { cakeId: cake.id, kg, total, neededOn: date })}>
      <WhatsAppIcon /> Send inquiry on WhatsApp
    </a>
  ) : store.phone ? (
    <a className="btn primary block" href={`tel:${store.phone.replace(/[^\d+]/g, "")}`}><PhoneIcon /> Call to order</a>
  ) : null;

  return (
    <Sheet onClose={onClose} label={cake.name} footer={footer}>
      <div className="gallery" ref={galleryRef} onScroll={onScroll} aria-label="Cake photos">
        {cake.photos.length ? cake.photos.slice(0, 5).map((p, i) => (
          <img key={p.path} src={mediaUrl(p.path)} alt={`${cake.name} photo ${i + 1}`} width={1200} height={900}
               loading={i === 0 ? "eager" : "lazy"} decoding="async" />
        )) : <div className="ph-fallback"><CakeIcon size={56} /></div>}
      </div>
      {cake.photos.length > 1 && (
        <div className="dots">
          {cake.photos.slice(0, 5).map((p, i) => (
            <button key={p.path} aria-label={`Photo ${i + 1}`} aria-current={slide === i} onClick={() => goTo(i)} />
          ))}
        </div>
      )}

      <div className="sheet-body stack">
        <div>
          <h2 style={{ fontSize: 22 }}>{cake.name}</h2>
          <div className="row wrap" style={{ marginTop: 4 }}>
            {cake.flavour && <span className="tag neutral">{cake.flavour}</span>}
            <EggTag eggless={cake.is_eggless} />
          </div>
        </div>
        {cake.description && <p style={{ margin: 0, whiteSpace: "pre-line" }}>{cake.description}</p>}

        <div className="row" style={{ justifyContent: "space-between" }}>
          <div><div className="small muted">Price</div><strong>{formatINR(cake.price_per_kg)} / kg</strong></div>
          <div><div className="small muted">Minimum order</div><strong>{formatKg(min)} kg</strong></div>
        </div>

        <div className="row" style={{ justifyContent: "space-between", flexWrap: "wrap" }}>
          <div>
            <div className="small muted" id="wlabel">Weight</div>
            <div className="stepper" role="group" aria-labelledby="wlabel">
              <button type="button" aria-label="Decrease weight by 0.5 kg" disabled={kg <= min} onClick={() => setKg((k) => clampWeight(k - 0.5, min))}>−</button>
              <output aria-live="polite">{formatKg(kg)} kg</output>
              <button type="button" aria-label="Increase weight by 0.5 kg" disabled={kg >= 50} onClick={() => setKg((k) => clampWeight(k + 0.5, min))}>+</button>
            </div>
          </div>
          <div style={{ textAlign: "right" }}>
            <div className="small muted">Estimated total</div>
            <div className="total" aria-live="polite">≈ {formatINR(total)}</div>
          </div>
        </div>

        <label className="field"><span>Message on cake</span>
          <input className="input" value={message} maxLength={60} onChange={(e) => setMessage(e.target.value)} placeholder="e.g. Happy Birthday Riya" />
        </label>
        <div className="grid-2 collapse">
          <label className="field"><span>Your name</span>
            <input className="input" value={name} maxLength={50} onChange={(e) => setName(e.target.value)} autoComplete="name" />
          </label>
          <label className="field"><span>Needed on</span>
            <input className="input" type="date" value={date} min={todayISO()} onChange={(e) => setDate(e.target.value)} />
          </label>
        </div>
        {store.order_note && <p className="small muted" style={{ margin: 0 }}>{store.order_note}</p>}
        <p className="small muted" style={{ margin: 0 }}>Final price is confirmed by the shop on WhatsApp.</p>
      </div>
    </Sheet>
  );
}
