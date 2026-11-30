import type { BasketItem } from "../../lib/basket";
import PickButton from "./PickButton";
import DeliveryFields from "./DeliveryFields";
import { pickDelivery, type CustomerLocation } from "../../lib/delivery";
import { useEffect, useRef, useState } from "react";
import { CakeSlice, Check, MessageCircle, Minus, Phone, Plus, Share2, ShoppingBag } from "lucide-react";
import Sheet from "../../components/Sheet";
import EmptyState from "../../components/EmptyState";
import { cakeUrl, mediaUrl } from "../../config";
import { formatINR, todayISO } from "../../lib/format";
import { logInquiry, logView } from "../../lib/publicApi";
import { priceRange, regularOrderText, sortSizes, type CakeSize } from "../../lib/regular";
import type { PublicCake, PublicStore } from "../../lib/types";
import { waLink } from "../../lib/whatsapp";

const TIMES = ["Morning (10–12)", "Afternoon (12–4)", "Evening (4–8)", "Night (8–10)"];

/** Everyday cakes kept in the shop: photo, name, flavour and size/price options. No categories. */
export function RegularList({ cakes, onOpen, picked, onToggle }: { cakes: PublicCake[]; onOpen: (c: PublicCake) => void; picked?: Set<string>; onToggle?: (c: PublicCake) => void }) {
  if (!cakes.length) return <EmptyState icon={<CakeSlice size={30} />} title="No regular cakes yet" text="Please check again soon." />;
  return (
    <section aria-label="Regular cakes" className="stack" style={{ marginTop: 12 }}>
      <p className="muted small">Ready-to-order cakes we keep every day. Tap a cake to choose size, or ➕ to add it to your list and order many together.</p>
      <ul className="regular-list">
        {cakes.map((c, i) => {
          const sizes = sortSizes(c.sizes ?? []);
          const ph = c.photos[0];
          const src = mediaUrl(ph?.thumb ?? ph?.path);
          return (
            <li key={c.id} className="pick-wrap">
              {onToggle && <PickButton picked={!!picked?.has(c.id)} label={c.name} onToggle={() => onToggle(c)} />}
              <button className="regular-card" onClick={() => onOpen(c)} aria-label={`${c.name}, from ${formatINR(priceRange(sizes).min)}`}>
                <span className="regular-photo cake-photo">
                  {src ? <img src={src} alt="" width={240} height={240} loading={i < 4 ? "eager" : "lazy"} decoding="async" /> : <span className="ph-fallback"><CakeSlice size={32} /></span>}
                </span>
                <span className="regular-body">
                  <span className="cake-name">{c.name}</span>
                  {c.flavour && <span className="xs muted">{c.flavour}</span>}
                  <span className="regular-sizes">
                    {sizes.slice(0, 4).map((s) => <span key={s.label} className="size-chip">{s.label} <b>{formatINR(s.price)}</b></span>)}
                    {sizes.length > 4 && <span className="size-chip">+{sizes.length - 4} more</span>}
                  </span>
                </span>
              </button>
            </li>
          );
        })}
      </ul>
    </section>
  );
}

export function RegularSheet({ store, cake, onClose, onAdd }: { store: PublicStore; cake: PublicCake; onClose: () => void; onAdd?: (item: BasketItem) => void }) {
  const sizes = sortSizes(cake.sizes ?? []);
  const [size, setSize] = useState<CakeSize | null>(sizes[0] ?? null);
  const [qty, setQty] = useState(1);
  const [message, setMessage] = useState("");
  const [mode, setMode] = useState<"pickup" | "delivery">("pickup");
  const [address, setAddress] = useState("");
  const [distance, setDistance] = useState("");
  const [location, setLocation] = useState<CustomerLocation | null>(null);
  const [date, setDate] = useState("");
  const [time, setTime] = useState("");
  const [customer, setCustomer] = useState("");
  const [slide, setSlide] = useState(0);
  const [shared, setShared] = useState(false);
  const galleryRef = useRef<HTMLDivElement>(null);
  const photos = cake.photos.slice(0, 5);
  const link = cakeUrl(store.slug, cake.id);

  useEffect(() => { logView(store.id, cake.id); }, [store.id, cake.id]);

  const delivering = !!store.delivery_available && mode === "delivery";
  const pick = delivering ? pickDelivery(store.delivery_rates, distance) : null;
  const deliveryCharge = pick?.charge ?? 0;
  const grand = (size?.price ?? 0) * qty + deliveryCharge;
  const text = size ? regularOrderText(store, { delivery: pick, location: delivering ? location : null,
    name: cake.name, flavour: cake.flavour, size, qty, message,
    mode: store.delivery_available ? mode : "pickup", address, date, time, customer, cakeLink: link,
  }) : "";
  const href = store.whatsapp && size ? waLink(store.whatsapp, text) : undefined;

  async function share() {
    try {
      if (navigator.share) await navigator.share({ title: cake.name, text: `${cake.name} at ${store.name}`, url: link });
      else { await navigator.clipboard.writeText(link); setShared(true); setTimeout(() => setShared(false), 2000); }
    } catch { /* cancelled */ }
  }

  return (
    <Sheet onClose={onClose} label={cake.name}
      footer={href ? (
        <div className="grid-2" style={{ gridTemplateColumns: onAdd ? "auto 1fr" : "1fr" }}>
          {onAdd && size && (
            <button className="btn lg" aria-label="Add to order list" onClick={() => onAdd({
              key: `${cake.id}-${Date.now()}`, cakeId: cake.id, name: cake.name, flavour: cake.flavour ?? null,
              pricePerKg: 0, kg: qty, message, unit: "size", sizeLabel: size.label, unitPrice: size.price,
            })}><ShoppingBag size={20} /><span className="hide-xs">Add to list</span></button>
          )}
          <a className="btn wa lg block" href={href} target="_blank" rel="noopener noreferrer"
             onClick={() => logInquiry(store.id, "cake", { cakeId: cake.id, total: grand, neededOn: date })}>
            <MessageCircle size={22} />Order{size ? ` · ${formatINR(grand)}` : " on WhatsApp"}
          </a>
        </div>
      ) : store.phone ? (
        <a className="btn primary lg block" href={`tel:${store.phone.replace(/[^\d+]/g, "")}`}><Phone size={20} />Call to order</a>
      ) : null}>
      <div className="gallery-wrap" onContextMenu={(e) => e.preventDefault()}>
        <div className="gallery" ref={galleryRef} onScroll={() => { const g = galleryRef.current; if (g) setSlide(Math.round(g.scrollLeft / g.clientWidth)); }} aria-label="Cake photos">
          {photos.length ? photos.map((p, i) => (
            <img key={p.path} src={mediaUrl(p.path)} alt={`${cake.name} photo ${i + 1}`} width={1200} height={1200} loading={i === 0 ? "eager" : "lazy"} decoding="async" />
          )) : <div className="ph-fallback"><CakeSlice size={64} /></div>}
        </div>
      </div>
      {photos.length > 1 && (
        <div className="dots">{photos.map((p, i) => <button key={p.path} aria-label={`Show photo ${i + 1}`} aria-current={slide === i}
          onClick={() => galleryRef.current?.scrollTo({ left: i * galleryRef.current.clientWidth, behavior: "smooth" })} />)}</div>
      )}

      <div className="sheet-body stack">
        <div className="row" style={{ alignItems: "flex-start" }}>
          <div className="stack tight" style={{ flex: 1, minWidth: 0 }}>
            <h2 className="h2">{cake.name}</h2>
            {cake.flavour && <span className="muted">{cake.flavour}</span>}
          </div>
          <button className="btn icon-btn" onClick={share} aria-label="Share this cake">{shared ? <Check size={20} /> : <Share2 size={20} />}</button>
        </div>

        <div className="field">
          <span className="label">Choose size</span>
          <div className="size-options" role="radiogroup" aria-label="Size">
            {sizes.map((s) => (
              <button key={s.label} type="button" role="radio" aria-checked={size?.label === s.label} className="size-option" onClick={() => setSize(s)}>
                <span className="size-label">{s.label}</span><span className="size-price">{formatINR(s.price)}</span>
              </button>
            ))}
          </div>
        </div>

        <div className="price-panel">
          <div className="stack tight">
            <span className="label" id="qty-l">Quantity</span>
            <div className="stepper" role="group" aria-labelledby="qty-l">
              <button type="button" aria-label="Less" disabled={qty <= 1} onClick={() => setQty((q) => Math.max(1, q - 1))}><Minus size={20} /></button>
              <output aria-live="polite">{qty}</output>
              <button type="button" aria-label="More" disabled={qty >= 20} onClick={() => setQty((q) => Math.min(20, q + 1))}><Plus size={20} /></button>
            </div>
          </div>
          <div style={{ textAlign: "right" }} className="stack tight">
            <span className="label">{deliveryCharge ? "Total + delivery" : "Total"}</span>
            <span className="total" aria-live="polite">{formatINR(grand)}</span>
            {deliveryCharge > 0 && <span className="xs muted">incl. {formatINR(deliveryCharge)} delivery</span>}
          </div>
        </div>

        <label className="field"><span>Message on cake (optional)</span>
          <input className="input" value={message} maxLength={60} onChange={(e) => setMessage(e.target.value)} placeholder="e.g. Happy Birthday Riya" />
        </label>

        <DeliveryFields store={store} mode={mode} setMode={setMode} distance={distance} setDistance={setDistance} address={address} setAddress={setAddress} location={location} setLocation={setLocation} />
        <div className="grid-2 collapse">
          <label className="field"><span>{mode === "delivery" && store.delivery_available ? "Delivery date" : "Pickup date"}</span>
            <input className="input" type="date" value={date} min={todayISO()} onChange={(e) => setDate(e.target.value)} />
          </label>
          <label className="field"><span>Time</span>
            <select className="input" value={time} onChange={(e) => setTime(e.target.value)}>
              <option value="">Any time</option>
              {TIMES.map((t) => <option key={t}>{t}</option>)}
            </select>
          </label>
        </div>
        <label className="field"><span>Your name</span>
          <input className="input" value={customer} maxLength={50} onChange={(e) => setCustomer(e.target.value)} autoComplete="name" />
        </label>
        <p className="xs muted">The shop confirms your order on WhatsApp. Ordering more products? Tap <strong>Add to list</strong> and send everything in one message.</p>
      </div>
    </Sheet>
  );
}
