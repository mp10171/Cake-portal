import { useState } from "react";
import { Bike, Check, Loader2, LocateFixed, MapPin, Store as StoreIcon, X } from "lucide-react";
import { formatINR } from "../../lib/format";
import { cleanRates, mapsLink, rangeLabel, type CustomerLocation, type DistanceChoice } from "../../lib/delivery";
import type { PublicStore } from "../../lib/types";

/** Pickup / Home delivery choice, distance range (charge) and address — shared by the order sheets. */
export default function DeliveryFields({ store, mode, setMode, distance, setDistance, address, setAddress, location, setLocation, pickupLabel = "Pickup from shop" }: {
  store: PublicStore; mode: "pickup" | "delivery"; setMode: (m: "pickup" | "delivery") => void;
  distance: DistanceChoice; setDistance: (d: DistanceChoice) => void; address: string; setAddress: (a: string) => void;
  location: CustomerLocation | null; setLocation: (l: CustomerLocation | null) => void; pickupLabel?: string;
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
      {mode === "delivery" && <LocationPicker location={location} setLocation={setLocation} />}
    </>
  );
}

type LocState = "idle" | "loading" | "denied" | "error";

/** "Share my location": the phone's GPS position goes into the WhatsApp message as a Google Maps link. */
function LocationPicker({ location, setLocation }: { location: CustomerLocation | null; setLocation: (l: CustomerLocation | null) => void }) {
  const [state, setState] = useState<LocState>("idle");
  const supported = typeof navigator !== "undefined" && "geolocation" in navigator;

  function locate() {
    if (!supported) return setState("error");
    setState("loading");
    navigator.geolocation.getCurrentPosition(
      (p) => { setLocation({ lat: p.coords.latitude, lng: p.coords.longitude, accuracy: Math.round(p.coords.accuracy) }); setState("idle"); },
      (e) => setState(e.code === e.PERMISSION_DENIED ? "denied" : "error"),
      { enableHighAccuracy: true, timeout: 20000, maximumAge: 60000 },
    );
  }

  return (
    <div className="field location-box">
      <span className="label">Delivery location</span>
      {location ? (
        <div className="location-ok">
          <span className="location-pin"><Check size={18} /></span>
          <span className="stack" style={{ gap: 0, flex: 1, minWidth: 0 }}>
            <strong>Location added</strong>
            <span className="xs muted">{location.accuracy ? `Accurate to about ${location.accuracy} m · ` : ""}<a href={mapsLink(location)} target="_blank" rel="noopener noreferrer">View on map</a></span>
          </span>
          <button type="button" className="btn icon-btn ghost" onClick={locate} aria-label="Update my location"><LocateFixed size={18} /></button>
          <button type="button" className="btn icon-btn ghost" onClick={() => setLocation(null)} aria-label="Remove location"><X size={18} /></button>
        </div>
      ) : (
        <button type="button" className="btn block location-btn" onClick={locate} disabled={state === "loading"}>
          {state === "loading" ? <><Loader2 size={20} className="spin" />Finding your location…</> : <><MapPin size={20} />Share my current location</>}
        </button>
      )}
      {state === "denied" && <span className="hint err-text">Location permission is off. Allow location for this site in your browser settings, or just type your address.</span>}
      {state === "error" && <span className="hint err-text">Couldn't get your location. Turn on GPS/Location and try again, or type your address.</span>}
      <span className="hint">The delivery person gets a map link. 📍 For <strong>live location</strong>: after sending, tap 📎 in WhatsApp → Location → <em>Share live location</em>.</span>
    </div>
  );
}
