import DeliveryFields from "./DeliveryFields";
import { pickDelivery, type CustomerLocation } from "../../lib/delivery";
import { useState } from "react";
import { MessageCircle, Minus, Plus, ShoppingBag, Trash2 } from "lucide-react";
import Sheet from "../../components/Sheet";
import { cakeUrl } from "../../config";
import { clampWeight, formatINR, formatKg, todayISO } from "../../lib/format";
import { allPriced, basketTotal, linePrice, type BasketItem } from "../../lib/basket";
import { logInquiry } from "../../lib/publicApi";
import type { PublicStore } from "../../lib/types";
import { basketInquiryText, waLink } from "../../lib/whatsapp";

const TIMES = ["Morning (10–12)", "Afternoon (12–4)", "Evening (4–8)", "Night (8–10)"];

export default function BasketSheet({ store, items, onChange, onClose, onSent, album = false }: {
  album?: boolean; store: PublicStore; items: BasketItem[]; onChange: (items: BasketItem[]) => void; onClose: () => void; onSent: () => void;
}) {
  const [mode, setMode] = useState<"pickup" | "delivery">("pickup");
  const [address, setAddress] = useState("");
  const [distance, setDistance] = useState("");
  const [location, setLocation] = useState<CustomerLocation | null>(null);
  const [date, setDate] = useState("");
  const [time, setTime] = useState("");
  const [name, setName] = useState("");

  const total = basketTotal(items);
  const anyPriced = items.some((i) => linePrice(i) != null);
  const full = allPriced(items);
  const update = (key: string, patch: Partial<BasketItem>) => onChange(items.map((i) => (i.key === key ? { ...i, ...patch } : i)));
  const remove = (key: string) => { const next = items.filter((i) => i.key !== key); onChange(next); if (!next.length) onClose(); };

  const text = basketInquiryText(store, items, { mode: store.delivery_available ? mode : undefined, address, delivery: store.delivery_available && mode === "delivery" ? pickDelivery(store.delivery_rates, distance) : null, location: store.delivery_available && mode === "delivery" ? location : null, neededOn: date, time, name }, (id) => cakeUrl(store.slug, id), { prices: !album });
  const href = store.whatsapp ? waLink(store.whatsapp, text) : null;

  function sent() {
    items.forEach((i) => logInquiry(store.id, "cake", { cakeId: i.cakeId, kg: i.kg, total: linePrice(i) ?? 0, neededOn: date }));
    setTimeout(onSent, 300);
  }

  return (
    <Sheet onClose={onClose} label="Your order list"
      footer={href ? (
        <a className="btn wa lg block" href={href} target="_blank" rel="noopener noreferrer" onClick={sent}>
          <MessageCircle size={22} />Send {items.length} product{items.length > 1 ? "s" : ""} on WhatsApp{anyPriced && full ? ` · ${formatINR(total)}` : ""}
        </a>
      ) : null}>
      <div className="sheet-body stack">
        <h2 className="h2 row"><ShoppingBag size={24} />Your order list</h2>
        <ul className="list" style={{ listStyle: "none", padding: 0, margin: 0 }}>
          {items.map((i) => (
            <li key={i.key} className="card basket-item">
              <div className="row" style={{ alignItems: "flex-start" }}>
                <div className="li-main">
                  <span className="li-title">{i.title ?? i.name}</span>
                  <span className="xs muted">{i.unit === "size" ? `${i.flavour ? `${i.flavour} · ` : ""}${i.sizeLabel} · ${formatINR(i.unitPrice ?? 0)} each`
                    : i.unit === "qty" ? "Price on WhatsApp"
                    : album || !(i.pricePerKg > 0) ? (i.minKg ? `Minimum ${formatKg(i.minKg)} kg` : "") : `${i.flavour ? `${i.flavour} · ` : ""}${formatINR(i.pricePerKg)}/kg`}</span>
                </div>
                <button className="btn icon-btn ghost danger" onClick={() => remove(i.key)} aria-label={`Remove ${i.name}`}><Trash2 size={18} /></button>
              </div>
              <div className="row between wrap">
                {i.unit === "qty" || i.unit === "size" ? (
                  <div className="stepper" role="group" aria-label={`Quantity for ${i.title ?? i.name}`}>
                    <button type="button" aria-label="Less" disabled={i.kg <= 1} onClick={() => update(i.key, { kg: Math.max(1, i.kg - 1) })}><Minus size={18} /></button>
                    <output>Qty {i.kg}</output>
                    <button type="button" aria-label="More" disabled={i.kg >= 50} onClick={() => update(i.key, { kg: Math.min(50, i.kg + 1) })}><Plus size={18} /></button>
                  </div>
                ) : (
                <div className="stepper" role="group" aria-label={`Weight for ${i.name}`}>
                  <button type="button" aria-label="Less" disabled={i.kg <= (i.minKg ?? 0.5)} onClick={() => update(i.key, { kg: clampWeight(i.kg - 0.5, i.minKg ?? 0.5) })}><Minus size={18} /></button>
                  <output>{formatKg(i.kg)} kg</output>
                  <button type="button" aria-label="More" onClick={() => update(i.key, { kg: clampWeight(i.kg + 0.5, i.minKg ?? 0.5) })}><Plus size={18} /></button>
                </div>
                )}
                {linePrice(i) != null && <strong>{i.unit === "size" ? "" : "≈ "}{formatINR(linePrice(i)!)}</strong>}
              </div>
              {i.unit !== "qty" && <input className="input" placeholder="Message on cake (optional)" maxLength={60} value={i.message} onChange={(e) => update(i.key, { message: e.target.value })} aria-label={`Message on ${i.name}`} />}
            </li>
          ))}
        </ul>

        {anyPriced && <div className="price-panel"><span className="label">{full ? "Total" : "Total of priced items"}</span><span className="total">{formatINR(total)}</span></div>}

        <DeliveryFields store={store} mode={mode} setMode={setMode} distance={distance} setDistance={setDistance} address={address} setAddress={setAddress} location={location} setLocation={setLocation} pickupLabel="Pickup" />
        <div className="grid-2 collapse">
          <label className="field"><span>Needed on</span>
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
          <input className="input" value={name} maxLength={50} onChange={(e) => setName(e.target.value)} autoComplete="name" />
        </label>
        <p className="xs muted">All {items.length} products go in one WhatsApp message with their photos. {full ? "The shop confirms the final price on WhatsApp." : "The shop will tell you the price of the others on WhatsApp."}</p>
      </div>
    </Sheet>
  );
}
