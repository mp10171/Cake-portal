import { useState } from "react";
import { ImagePlus, KeyRound, Lock, Save } from "lucide-react";
import type { StoreProps } from "./AdminApp";
import { errMsg, removeMedia, supabase, uid, uploadMedia } from "../../lib/supabase";
import { compressImage } from "../../lib/image";
import { digitsOnly, normalizeIndianPhone } from "../../lib/format";
import { mediaUrl } from "../../config";
import { useFeedback } from "../../components/Feedback";

export default function ShopTab({ store, reloadStore, go }: StoreProps) {
  const isPro = store.plan === "pro_monthly";
  const { toast } = useFeedback();
  const [f, setF] = useState({
    name: store.name ?? "", branch: store.branch ?? "", city: store.city ?? "", address: store.address ?? "",
    maps_url: store.maps_url ?? "", phone: store.phone ?? "", whatsapp: store.whatsapp ?? "", hours: store.hours ?? "",
    tagline: store.tagline ?? "", order_note: store.order_note ?? "", offer_banner: store.offer_banner ?? "",
  });
  const [allEggless, setAllEggless] = useState(!!store.all_eggless);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);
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
      all_eggless: allEggless,
    }).eq("id", store.id);
    setBusy(false);
    if (error) return setErr(errMsg(error));
    toast("Shop details saved");
    await reloadStore();
  }

  async function uploadLogo(file?: File) {
    if (!file) return;
    setBusy(true);
    try {
      const blob = await compressImage(file, 400, 0.85);
      const path = `${store.id}/logo-${uid()}.jpg`;
      await uploadMedia(path, blob);
      const { error } = await supabase.from("stores").update({ logo_path: path }).eq("id", store.id);
      if (error) throw error;
      await removeMedia([store.logo_path]);
      await reloadStore();
      toast("Logo updated");
    } catch (e) {
      toast(errMsg(e), "err");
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
      <div className="page-head"><h1 className="h1">Shop details</h1></div>

      <div className="card pad row wrap">
        {store.logo_path ? <img className="logo" src={mediaUrl(store.logo_path)} alt="Shop logo" width={72} height={72} /> : <div className="logo placeholder">{store.name.charAt(0)}</div>}
        <div className="li-main" style={{ minWidth: 160 }}>
          <strong>Shop logo</strong>
          <span className="small muted">Square image works best. Upload your own logo only.</span>
        </div>
        <label className="btn">
          <input type="file" accept="image/*" className="sr-only" disabled={busy} onChange={(e) => { void uploadLogo(e.target.files?.[0]); e.target.value = ""; }} />
          <ImagePlus size={18} />Upload logo
        </label>
      </div>

      <form className="card pad-lg stack" onSubmit={save}>
        <h2 className="h3">Shown on your menu</h2>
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
          <label className="field"><span>WhatsApp for orders (with 91)</span>
            <input className="input" type="tel" inputMode="numeric" maxLength={15} value={f.whatsapp} onChange={(e) => set("whatsapp", digitsOnly(e.target.value))} placeholder="919876543210" />
          </label>
        </div>
        <label className="card check" style={{ padding: "8px 16px", boxShadow: "none", justifyContent: "space-between", background: allEggless ? "var(--green-soft)" : undefined }}>
          <span className="stack" style={{ gap: 0 }}>
            <span>All our cakes are eggless (100% eggless shop)</span>
            <span className="hint">Menu shows a “100% Eggless” badge and hides the egg filter. All cakes are saved as eggless.</span>
          </span>
          <span className="switch"><input type="checkbox" checked={allEggless} onChange={(e) => setAllEggless(e.target.checked)} /><span /></span>
        </label>
        {text("hours", "Opening hours", { maxLength: 120, placeholder: "10 AM – 10 PM, all days" })}
        {text("tagline", "Tagline", { maxLength: 140, placeholder: "Fresh cakes, baked every morning" })}
        <label className="field"><span>Order note</span>
          <textarea className="input" maxLength={300} value={f.order_note} onChange={(e) => set("order_note", e.target.value)} placeholder="Special cakes need 24 hours notice" />
        </label>
        <label className="field">
          <span className="row">Festival offer banner {!isPro && <span className="tag butter"><Lock size={12} />Pro</span>}</span>
          <input className="input" maxLength={160} value={f.offer_banner} disabled={!isPro} onChange={(e) => set("offer_banner", e.target.value)} placeholder={isPro ? "Diwali special: 10% off on 1 kg+" : "Upgrade to Pro to show an offer banner"} />
          {!isPro && <button type="button" className="btn ghost sm" style={{ justifySelf: "start", color: "var(--primary)", padding: 0 }} onClick={() => go("billing")}>See Pro plan</button>}
        </label>
        <p className="small muted">Menu link: <strong>/s/{store.slug}</strong> — contact support to change it.</p>
        {err && <p className="banner err" role="alert">{err}</p>}
        <button className="btn primary lg block" disabled={busy}><Save size={20} />{busy ? "Saving…" : "Save details"}</button>
      </form>

      <ChangePassword loginId={store.owner_email} />
    </section>
  );
}

function ChangePassword({ loginId }: { loginId: string | null }) {
  const { toast } = useFeedback();
  const [pw, setPw] = useState("");
  const [pw2, setPw2] = useState("");
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    setErr(null);
    if (pw.length < 8) return setErr("Use at least 8 characters");
    if (pw !== pw2) return setErr("Passwords do not match");
    setBusy(true);
    const { error } = await supabase.auth.updateUser({ password: pw });
    setBusy(false);
    if (error) return setErr(errMsg(error));
    setPw(""); setPw2("");
    toast("Password changed");
  }

  return (
    <form className="card pad-lg stack" onSubmit={submit} id="change-password">
      <h2 className="h3 row"><KeyRound size={20} />Change password</h2>
      {loginId && <p className="small muted">Login email: <strong className="mono">{loginId}</strong></p>}
      <div className="grid-2 collapse">
        <label className="field"><span>New password</span><input className="input" type="password" autoComplete="new-password" value={pw} onChange={(e) => setPw(e.target.value)} /></label>
        <label className="field"><span>Repeat new password</span><input className="input" type="password" autoComplete="new-password" value={pw2} onChange={(e) => setPw2(e.target.value)} /></label>
      </div>
      {err && <p className="banner err" role="alert">{err}</p>}
      <button className="btn" disabled={busy || !pw}>{busy ? "Updating…" : "Update password"}</button>
    </form>
  );
}
