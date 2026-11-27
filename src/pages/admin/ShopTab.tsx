import { useState } from "react";
import type { StoreProps } from "./AdminApp";
import { errMsg, removeMedia, supabase, uid, uploadMedia } from "../../lib/supabase";
import { compressImage } from "../../lib/image";
import { digitsOnly, normalizeIndianPhone } from "../../lib/format";
import { mediaUrl } from "../../config";
import { useToast } from "../../components/Toast";

export default function ShopTab({ store, reloadStore }: StoreProps) {
  const isPro = store.plan === "pro_monthly";
  const [f, setF] = useState({
    name: store.name ?? "",
    branch: store.branch ?? "",
    city: store.city ?? "",
    address: store.address ?? "",
    maps_url: store.maps_url ?? "",
    phone: store.phone ?? "",
    whatsapp: store.whatsapp ?? "",
    hours: store.hours ?? "",
    tagline: store.tagline ?? "",
    order_note: store.order_note ?? "",
    offer_banner: store.offer_banner ?? "",
  });
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  const toast = useToast();
  const set = (k: keyof typeof f, v: string) => setF((s) => ({ ...s, [k]: v }));

  async function save(e: React.FormEvent) {
    e.preventDefault();
    setErr(null);
    const wa = f.whatsapp.trim() ? normalizeIndianPhone(f.whatsapp) : "";
    if (wa && !/^[1-9]\d{9,14}$/.test(wa)) return setErr("WhatsApp number should look like 919876543210");
    if (f.maps_url && !/^https:\/\//i.test(f.maps_url.trim())) return setErr("Google Maps link must start with https://");
    setBusy(true);
    const nul = (s: string) => s.trim() || null;
    const { error } = await supabase.from("stores").update({
      name: f.name.trim(), branch: nul(f.branch), city: nul(f.city), address: nul(f.address),
      maps_url: nul(f.maps_url), phone: nul(f.phone), whatsapp: wa || null, hours: nul(f.hours),
      tagline: nul(f.tagline), order_note: nul(f.order_note), offer_banner: nul(f.offer_banner),
    }).eq("id", store.id);
    setBusy(false);
    if (error) return setErr(errMsg(error));
    toast.show("Shop details saved");
    await reloadStore();
  }

  async function uploadLogo(file?: File) {
    if (!file) return;
    setBusy(true);
    setErr(null);
    try {
      const blob = await compressImage(file, 400, 0.85);
      const path = `${store.id}/logo-${uid()}.jpg`;
      await uploadMedia(path, blob);
      const { error } = await supabase.from("stores").update({ logo_path: path }).eq("id", store.id);
      if (error) throw error;
      await removeMedia([store.logo_path]);
      await reloadStore();
      toast.show("Logo updated");
    } catch (e) {
      setErr(errMsg(e));
    } finally {
      setBusy(false);
    }
  }

  const text = (k: keyof typeof f, label: string, props: React.InputHTMLAttributes<HTMLInputElement> = {}) => (
    <label className="field"><span>{label}</span>
      <input className="input" value={f[k]} onChange={(e) => set(k, e.target.value)} {...props} />
    </label>
  );

  return (
    <section className="stack">
      <h1 style={{ fontSize: 22 }}>Shop details</h1>

      <div className="card pad row">
        {store.logo_path ? <img className="logo" src={mediaUrl(store.logo_path)} alt="Shop logo" width={64} height={64} /> : <div className="logo placeholder">{store.name.charAt(0)}</div>}
        <div className="li-main">
          <strong>Logo</strong>
          <div className="small muted">Square image works best. Upload your own logo only.</div>
        </div>
        <label className="btn">
          <input type="file" accept="image/*" className="sr-only" disabled={busy} onChange={(e) => { void uploadLogo(e.target.files?.[0]); e.target.value = ""; }} />
          Upload
        </label>
      </div>

      <form className="card pad stack" onSubmit={save}>
        {text("name", "Shop name *", { required: true, maxLength: 80 })}
        <div className="grid-2 collapse">
          {text("branch", "Branch / area", { maxLength: 80, placeholder: "e.g. Vastrapur" })}
          {text("city", "City", { maxLength: 60, placeholder: "e.g. Ahmedabad" })}
        </div>
        <label className="field"><span>Full address</span>
          <textarea className="input" maxLength={300} value={f.address} onChange={(e) => set("address", e.target.value)} />
        </label>
        {text("maps_url", "Google Maps link", { type: "url", placeholder: "https://maps.app.goo.gl/…", inputMode: "url" })}
        <div className="grid-2 collapse">
          {text("phone", "Phone (shown on menu)", { type: "tel", maxLength: 20, inputMode: "tel" })}
          <label className="field"><span>WhatsApp number (with 91)</span>
            <input className="input" type="tel" inputMode="numeric" maxLength={15} value={f.whatsapp} onChange={(e) => set("whatsapp", digitsOnly(e.target.value))} placeholder="919876543210" />
          </label>
        </div>
        {text("hours", "Opening hours", { maxLength: 120, placeholder: "10 AM – 10 PM, all days" })}
        {text("tagline", "Tagline", { maxLength: 140 })}
        <label className="field"><span>Order note</span>
          <textarea className="input" maxLength={300} value={f.order_note} onChange={(e) => set("order_note", e.target.value)} placeholder="Special cakes need 24 hours notice" />
        </label>
        <label className="field"><span>Festival offer banner {isPro ? "" : "(Pro plan)"}</span>
          <input className="input" maxLength={160} value={f.offer_banner} disabled={!isPro} onChange={(e) => set("offer_banner", e.target.value)} placeholder={isPro ? "Diwali special: 10% off on 1 kg+" : "Upgrade to Pro to show an offer banner"} />
        </label>
        <p className="small muted" style={{ margin: 0 }}>Menu link: <strong>/s/{store.slug}</strong> (contact support to change)</p>
        {err && <p className="banner err" role="alert">{err}</p>}
        <button className="btn primary block" disabled={busy}>{busy ? "Saving…" : "Save details"}</button>
      </form>
      {toast.node}
    </section>
  );
}
