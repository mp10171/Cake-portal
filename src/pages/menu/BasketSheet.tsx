import { useState } from "react";
import { Bike, MessageCircle, Minus, Plus, ShoppingBag, Store as StoreIcon, Trash2 } from "lucide-react";
import Sheet from "../../components/Sheet";
import { cakeUrl } from "../../config";
import { clampWeight, estimateTotal, formatINR, formatKg, todayISO } from "../../lib/format";
import { basketTotal, type BasketItem } from "../../lib/basket";
import { logInquiry } from "../../lib/publicApi";
import type { PublicStore } from "../../lib/types";
import { basketInquiryText, waLink } from "../../lib/whatsapp";

const TIMES = ["Morning (10–12)", "Afternoon (12–4)", "Evening (4–8)", "Night (8–10)"];

export default function BasketSheet({ store, items, onChange, onClose, onSent, album = false }: {
  album?: boolean; store: PublicStore; items: BasketItem[]; onChange: (items: BasketItem[]) => void; onClose: () => void; onSent: () => void;
}) {
  const [mode, setMode] = useState<"pickup" | "delivery">("pickup");
  const [address, setAddress] = useState("");
  const [date, setDate] = useState("");
  const [time, setTime] = useState("");
  const [name, setName] = useState("");

  const total = basketTotal(items);
  const update = (key: string, patch: Partial<BasketItem>) => onChange(items.map((i) => (i.key === key ? { ...i, ...patch } : i)));
  const remove = (key: string) => { const next = items.filter((i) => i.key !== key); onChange(next); if (!next.length) onClose(); };

  const text = basketInquiryText(store, items, { mode, address, neededOn: date, time, name }, (id) => cakeUrl(store.slug, id), { prices: !album });
  const href = store.whatsapp ? waLink(store.whatsapp, text) : null;

  function sent() {
    items.forEach((i) => logInquiry(store.id, "cake", { cakeId: i.cakeId, kg: i.kg, total: estimateTotal(i.pricePerKg, i.kg), neededOn: date }));
    setTimeout(onSent, 300);
  }

  return (
    <Sheet onClose={onClose} label="Your inquiry list"
      footer={href ? (
        <a className="btn wa lg block" href={href} target="_blank" rel="noopener noreferrer" onClick={sent}>
          <MessageCircle size={22} />Send {items.length} cake{items.length > 1 ? "s" : ""} on WhatsApp{album ? "" : ` · ≈ ${formatINR(total)}`}
        </a>
      ) : null}>
      <div className="sheet-body stack">
        <h2 className="h2 row"><ShoppingBag size={24} />Your inquiry list</h2>
        <ul className="list" style={{ listStyle: "none", padding: 0, margin: 0 }}>
          {items.map((i) => (
            <li key={i.key} className="card basket-item">
              <div className="row" style={{ alignItems: "flex-start" }}>
                <div className="li-main">
                  <span className="li-title">{i.title ?? i.name}</span>
                  <span className="xs muted">{album ? `${i.isEggless ? "Eggless" : "With egg"}${i.minKg ? ` · min ${formatKg(i.minKg)} kg` : ""}` : `${[i.flavour, i.isEggless ? "Eggless" : "With egg"].filter(Boolean).join(" · ")} · ${formatINR(i.pricePerKg)}/kg`}</span>
                </div>
                <button className="btn icon-btn ghost danger" onClick={() => remove(i.key)} aria-label={`Remove ${i.name}`}><Trash2 size={18} /></button>
              </div>
              <div className="row between wrap">
                <div className="stepper" role="group" aria-label={`Weight for ${i.name}`}>
                  <button type="button" aria-label="Less" disabled={i.kg <= (i.minKg ?? 0.5)} onClick={() => update(i.key, { kg: clampWeight(i.kg - 0.5, i.minKg ?? 0.5) })}><Minus size={18} /></button>
                  <output>{formatKg(i.kg)} kg</output>
                  <button type="button" aria-label="More" onClick={() => update(i.key, { kg: clampWeight(i.kg + 0.5, i.minKg ?? 0.5) })}><Plus size={18} /></button>
                </div>
                {!album && <strong>≈ {formatINR(estimateTotal(i.pricePerKg, i.kg))}</strong>}
              </div>
              <input className="input" placeholder="Message on cake (optional)" maxLength={60} value={i.message} onChange={(e) => update(i.key, { message: e.target.value })} aria-label={`Message on ${i.name}`} />
            </li>
          ))}
        </ul>

        {!album && <div className="price-panel"><span className="label">Approx total</span><span className="total">{formatINR(total)}</span></div>}

        <div className="field">
          <span className="label">Pickup or delivery?</span>
          <div className="seg" role="group" aria-label="Pickup or delivery">
            <button type="button" aria-pressed={mode === "pickup"} onClick={() => setMode("pickup")}><StoreIcon size={16} style={{ verticalAlign: -3, marginRight: 6 }} />Pickup</button>
            {store.delivery_available && <button type="button" aria-pressed={mode === "delivery"} onClick={() => setMode("delivery")}><Bike size={16} style={{ verticalAlign: -3, marginRight: 6 }} />Home delivery</button>}
          </div>
          {mode === "delivery" && store.delivery_note && <span className="hint">{store.delivery_note}</span>}
        </div>
        {mode === "delivery" && (
          <label className="field"><span>Delivery address</span>
            <textarea className="input" rows={2} maxLength={200} value={address} onChange={(e) => setAddress(e.target.value)} placeholder="House, society, area, landmark" autoComplete="street-address" />
          </label>
        )}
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
        <p className="xs muted">Photos of each cake go with your message. {album ? "The shop will tell you the price on WhatsApp." : "The shop confirms the final price on WhatsApp."}</p>
      </div>
    </Sheet>
  );
}
