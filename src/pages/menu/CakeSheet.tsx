import { useEffect, useRef, useState } from "react";
import { CakeSlice, Check, MessageCircle, Minus, Phone, Plus, Share2, ShoppingBag } from "lucide-react";
import Sheet from "../../components/Sheet";
import CakeBadge from "../../components/CakeBadge";
import { cakeUrl, mediaUrl } from "../../config";
import { clampWeight, estimateTotal, formatINR, formatKg, todayISO } from "../../lib/format";
import { logInquiry, logView } from "../../lib/publicApi";
import type { PublicCake, PublicStore } from "../../lib/types";
import type { BasketItem } from "../../lib/basket";
import { albumInquiryText, cakeInquiryText, waLink } from "../../lib/whatsapp";

export default function CakeSheet({ store, cake, onClose, onAdd, album = false, title }: {
  store: PublicStore; cake: PublicCake; onClose: () => void; onAdd: (item: BasketItem) => void; album?: boolean; title?: string;
}) {
  const heading = title ?? cake.name;
  const min = Number(cake.min_weight_kg) || 0.5;
  const [kg, setKg] = useState(min);
  const [message, setMessage] = useState("");
  const [name, setName] = useState("");
  const [date, setDate] = useState("");
  const [slide, setSlide] = useState(0);
  // "Press & hold to view": photos stay blurred unless a finger/mouse is held on them, so screenshots come out blurred
  const holdToView = store.protect_photos !== false;
  const [reveal, setReveal] = useState(false);
  useEffect(() => {
    if (!reveal) return;
    const hide = () => setReveal(false);
    window.addEventListener("pointerup", hide);
    window.addEventListener("pointercancel", hide);
    window.addEventListener("blur", hide);
    document.addEventListener("visibilitychange", hide);
    return () => {
      window.removeEventListener("pointerup", hide);
      window.removeEventListener("pointercancel", hide);
      window.removeEventListener("blur", hide);
      document.removeEventListener("visibilitychange", hide);
    };
  }, [reveal]);
  const [shared, setShared] = useState(false);
  const galleryRef = useRef<HTMLDivElement>(null);
  const photos = cake.photos.slice(0, 5);
  const link = cakeUrl(store.slug, cake.id);

  useEffect(() => { logView(store.id, cake.id); }, [store.id, cake.id]);

  const total = estimateTotal(cake.price_per_kg, kg);
  // The link shows the cake photo as a preview inside the shop's WhatsApp chat
  const text = album
    ? albumInquiryText(store, { title: heading, minKg: min }, { kg, message, neededOn: date, name, cakeLink: link })
    : cakeInquiryText(store, cake, { kg, message, neededOn: date, name, cakeLink: link });
  const href = store.whatsapp ? waLink(store.whatsapp, text) : undefined;

  const onScroll = () => {
    const g = galleryRef.current;
    if (g) setSlide(Math.round(g.scrollLeft / g.clientWidth));
  };
  const goTo = (i: number) => galleryRef.current?.scrollTo({ left: i * galleryRef.current.clientWidth, behavior: "smooth" });

  async function share() {
    const data = { title: heading, text: album ? `${heading} at ${store.name}` : `${cake.name} – ${formatINR(cake.price_per_kg)}/kg at ${store.name}`, url: link };
    try {
      if (navigator.share) await navigator.share(data);
      else { await navigator.clipboard.writeText(link); setShared(true); setTimeout(() => setShared(false), 2000); }
    } catch { /* cancelled */ }
  }

  const add = () => onAdd({
    key: `${cake.id}-${Date.now()}`, cakeId: cake.id, name: cake.name, flavour: cake.flavour,
    pricePerKg: album ? 0 : cake.price_per_kg, kg, message,
    ...(album ? { title: heading, minKg: min } : {}),
  });

  const footer = (
    <div className="stack tight">
      {href ? (
        <div className="grid-2" style={{ gridTemplateColumns: "auto 1fr" }}>
          <button className="btn lg" onClick={add} aria-label="Add to inquiry list"><ShoppingBag size={20} /><span className="hide-xs">Add to list</span></button>
          <a className="btn wa lg block" href={href} target="_blank" rel="noopener noreferrer"
             onClick={() => logInquiry(store.id, "cake", { cakeId: cake.id, kg, total, neededOn: date })}>
            <MessageCircle size={22} />Send on WhatsApp
          </a>
        </div>
      ) : store.phone ? (
        <a className="btn primary lg block" href={`tel:${store.phone.replace(/[^\d+]/g, "")}`}><Phone size={20} /> Call to order</a>
      ) : null}
    </div>
  );

  return (
    <Sheet onClose={onClose} label={cake.name} footer={footer}>
      <div className={`gallery-wrap${holdToView ? " hold" : ""}${reveal ? " reveal" : ""}`}
        onPointerDown={holdToView ? () => setReveal(true) : undefined}
        onTouchEnd={holdToView ? () => setReveal(false) : undefined}
        onContextMenu={(e) => e.preventDefault()}>
        {holdToView && !reveal && photos.length > 0 && (
          <span className="hold-hint" aria-hidden><span>👆 Press &amp; hold to see the cake</span></span>
        )}
      <div className="gallery" ref={galleryRef} onScroll={onScroll} aria-label="Cake photos — swipe for more">
        {photos.length ? photos.map((p, i) => (
          <img key={p.path} src={mediaUrl(p.path)} alt={`${cake.name} photo ${i + 1} of ${photos.length}`} width={1200} height={1200}
               loading={i === 0 ? "eager" : "lazy"} decoding="async" />
        )) : <div className="ph-fallback"><CakeSlice size={64} /></div>}
      </div>
      </div>
      {photos.length > 1 && (
        <div className="dots">
          {photos.map((p, i) => (
            <button key={p.path} aria-label={`Show photo ${i + 1}`} aria-current={slide === i} onClick={() => goTo(i)} />
          ))}
        </div>
      )}

      <div className="sheet-body stack">
        <div className="row" style={{ alignItems: "flex-start" }}>
          <div className="stack tight" style={{ flex: 1, minWidth: 0 }}>
            <h2 className="h2">{heading}</h2>
            <div className="row wrap">
              <CakeBadge badge={cake.badge} />
              {!album && cake.flavour && <span className="tag neutral">{cake.flavour}</span>}
              <span className="tag neutral">Min {formatKg(min)} kg</span>
            </div>
          </div>
          <button className="btn icon-btn" onClick={share} aria-label="Share this cake">{shared ? <Check size={20} /> : <Share2 size={20} />}</button>
        </div>
        {!album && cake.description && <p className="muted" style={{ whiteSpace: "pre-line" }}>{cake.description}</p>}

        <div className="price-panel">
          <div className="stack tight">
            <span className="label" id="wlabel">{album ? `Weight (minimum ${formatKg(min)} kg)` : `Weight · ${formatINR(cake.price_per_kg)}/kg`}</span>
            <div className="stepper" role="group" aria-labelledby="wlabel">
              <button type="button" aria-label="Decrease weight by 0.5 kg" disabled={kg <= min} onClick={() => setKg((k) => clampWeight(k - 0.5, min))}><Minus size={20} /></button>
              <output aria-live="polite">{formatKg(kg)} kg</output>
              <button type="button" aria-label="Increase weight by 0.5 kg" disabled={kg >= 50} onClick={() => setKg((k) => clampWeight(k + 0.5, min))}><Plus size={20} /></button>
            </div>
          </div>
          {!album && (
            <div style={{ textAlign: "right" }} className="stack tight">
              <span className="label">Estimated total</span>
              <span className="total" aria-live="polite">{formatINR(total)}</span>
            </div>
          )}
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
        {store.order_note && <p className="small muted">{store.order_note}</p>}
        <p className="xs muted">The cake photo goes with your WhatsApp message. Ordering more than one cake? Tap <strong>Add to list</strong>. {album ? "The shop will tell you the price on WhatsApp." : "Final price is confirmed by the shop on WhatsApp."}</p>
      </div>
    </Sheet>
  );
}
