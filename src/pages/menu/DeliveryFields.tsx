import { Bike, Store as StoreIcon } from "lucide-react";
import { formatINR } from "../../lib/format";
import { cleanRates, rangeLabel, type DistanceChoice } from "../../lib/delivery";
import type { PublicStore } from "../../lib/types";

/** Pickup / Home delivery choice, distance range (charge) and address — shared by the order sheets. */
export default function DeliveryFields({ store, mode, setMode, distance, setDistance, address, setAddress, pickupLabel = "Pickup from shop" }: {
  store: PublicStore; mode: "pickup" | "delivery"; setMode: (m: "pickup" | "delivery") => void;
  distance: DistanceChoice; setDistance: (d: DistanceChoice) => void; address: string; setAddress: (a: string) => void; pickupLabel?: string;
}) {
  const rates = cleanRates(store.delivery_rates);
  if (!store.delivery_available)
    return <p className="banner info small" style={{ margin: 0 }}><StoreIcon size={18} /><span><strong>Pickup from shop</strong>{store.address ? ` — ${store.address}` : ""}</span></p>;
  return (
    <>
      <div className="field">
        <span className="label">Pickup or delivery?</span>
        <div className="seg" role="group" aria-label="Pickup or delivery">
          <button type="button" aria-pressed={mode === "pickup"} onClick={() => setMode("pickup")}><StoreIcon size={16} style={{ verticalAlign: -3, marginRight: 6 }} />{pickupLabel}</button>
          <button type="button" aria-pressed={mode === "delivery"} onClick={() => setMode("delivery")}><Bike size={16} style={{ verticalAlign: -3, marginRight: 6 }} />Home delivery</button>
        </div>
        {mode === "delivery" && store.delivery_note && <span className="hint">{store.delivery_note}</span>}
      </div>
      {mode === "delivery" && rates.length > 0 && (
        <label className="field"><span>Distance from shop</span>
          <select className="input" value={distance} onChange={(e) => setDistance(e.target.value)}>
            <option value="">Choose distance…</option>
            {rates.map((r, i) => <option key={i} value={String(i)}>{rangeLabel(rates, i)} – {formatINR(r.price)} delivery</option>)}
            <option value="far">More than {rates[rates.length - 1].km} km – shop will tell</option>
          </select>
        </label>
      )}
      {mode === "delivery" && (
        <label className="field"><span>Delivery address</span>
          <textarea className="input" rows={2} maxLength={200} value={address} onChange={(e) => setAddress(e.target.value)} placeholder="House, society, area, landmark" autoComplete="street-address" />
        </label>
      )}
    </>
  );
}
