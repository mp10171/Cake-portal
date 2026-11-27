import { useState } from "react";
import { PhoneIcon, WhatsAppIcon } from "../../components/Icons";
import { todayISO } from "../../lib/format";
import { logInquiry } from "../../lib/publicApi";
import type { PublicStore } from "../../lib/types";
import { specialInquiryText, waLink } from "../../lib/whatsapp";

const OCCASIONS = ["Birthday", "Anniversary", "Wedding", "Engagement", "Baby shower", "Corporate", "Festival", "Other"];

export default function SpecialOrder({ store }: { store: PublicStore }) {
  const [name, setName] = useState("");
  const [occasion, setOccasion] = useState("Birthday");
  const [kg, setKg] = useState("1");
  const [date, setDate] = useState("");
  const [design, setDesign] = useState("");
  const [eggless, setEggless] = useState<"" | "yes" | "no">("");

  const kgNum = Number(kg) > 0 ? Math.round(Number(kg) * 2) / 2 : null;
  const text = specialInquiryText(store, {
    name, occasion, kg: kgNum, neededOn: date, design,
    eggless: eggless === "" ? null : eggless === "yes",
  });

  return (
    <section aria-labelledby="special-h" className="card pad stack" style={{ marginTop: 24 }}>
      <div>
        <h2 id="special-h" className="section-title" style={{ margin: 0 }}>Special order cake</h2>
        <p className="muted small" style={{ margin: "4px 0 0" }}>Custom design, theme or tiered cake? Tell us your idea. <span lang="gu">તમારી ડિઝાઇન કહો.</span></p>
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
      <label className="field"><span>Eggless?</span>
        <select className="input" value={eggless} onChange={(e) => setEggless(e.target.value as "" | "yes" | "no")}>
          <option value="">No preference</option>
          <option value="yes">Eggless</option>
          <option value="no">With egg</option>
        </select>
      </label>
      <label className="field"><span>Design idea</span>
        <textarea className="input" value={design} maxLength={500} onChange={(e) => setDesign(e.target.value)} placeholder="Theme, colours, photo, number of tiers… You can send a reference photo on WhatsApp." />
      </label>
      {store.order_note && <p className="banner info small" style={{ margin: 0 }}>{store.order_note}</p>}
      {store.whatsapp ? (
        <a className="btn wa block" href={waLink(store.whatsapp, text)} target="_blank" rel="noopener noreferrer"
           onClick={() => logInquiry(store.id, "special", { kg: kgNum, neededOn: date })}>
          <WhatsAppIcon /> Send special order on WhatsApp
        </a>
      ) : store.phone ? (
        <a className="btn primary block" href={`tel:${store.phone.replace(/[^\d+]/g, "")}`}><PhoneIcon /> Call the shop</a>
      ) : null}
    </section>
  );
}
