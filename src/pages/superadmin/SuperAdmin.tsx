import { useCallback, useEffect, useMemo, useState } from "react";
import {
  CalendarPlus, Check, CheckCircle2, Clock, Copy, CreditCard, ExternalLink, IndianRupee, KeyRound, LayoutDashboard,
  Download, FileText, LogOut, MessageCircle, PauseCircle, PlayCircle, QrCode, Search, ShieldAlert, Store as StoreIcon, StoreIcon as NewStoreIcon, Timer, UserPlus,
} from "lucide-react";
import Login from "../../components/Login";
import Brand from "../../components/Brand";
import Sheet from "../../components/Sheet";
import EmptyState from "../../components/EmptyState";
import { FeedbackProvider, useFeedback } from "../../components/Feedback";
import { useSession } from "../../lib/useSession";
import { errMsg, invokeFn, supabase } from "../../lib/supabase";
import { PLANS, PORTAL_NAME, storeUrl, type PlanCode } from "../../config";
import { digitsOnly, formatINR, formatShortDate } from "../../lib/format";
import { credentialsText, credentialsWaLink, type Credentials } from "../../lib/credentials";
import type { EffectiveStatus } from "../../lib/types";
import { downloadQrPng, downloadStandeePdf, qrDataUrl } from "../../lib/qr";

interface Row {
  id: string; slug: string; name: string; branch: string | null; city: string | null;
  owner_name: string | null; owner_phone: string | null; owner_whatsapp: string | null; login_id: string | null; has_login: boolean;
  status: EffectiveStatus; raw_status: string; plan: PlanCode; paid_until: string;
  created_at: string; last_active_at: string | null; cakes: number; views_30d: number;
  inquiries_30d: number; paid_total_paise: number; last_payment_at: string | null;
}
interface PaymentRow { id: string; amount_paise: number; status: string; method: string | null; paid_at: string; store_id: string | null; stores: { name: string; branch: string | null } | null }

type View = "stores" | "register" | "payments";

export default function SuperAdmin() {
  const session = useSession();
  const [allowed, setAllowed] = useState<boolean | null>(null);
  useEffect(() => { document.title = `Super admin | ${PORTAL_NAME}`; }, []);

  useEffect(() => {
    if (!session) { setAllowed(null); return; }
    supabase.from("super_admins").select("user_id").eq("user_id", session.user.id).maybeSingle()
      .then(({ data }) => setAllowed(!!data));
  }, [session]);

  if (session === undefined) return <div className="spinner" role="status" aria-label="Loading" />;
  if (!session) return <Login title="Super admin" subtitle="Platform owner login." />;
  if (allowed === null) return <div className="spinner" role="status" aria-label="Loading" />;
  if (!allowed)
    return (
      <main className="auth-wrap"><div className="card auth-card">
        <EmptyState icon={<ShieldAlert size={30} />} title="Not authorised" text="This account is not a platform super admin."
          action={<button className="btn" onClick={() => supabase.auth.signOut()}><LogOut size={18} />Log out</button>} />
      </div></main>
    );
  return <FeedbackProvider><Console email={session.user.email ?? ""} /></FeedbackProvider>;
}

function Console({ email }: { email: string }) {
  const [view, setView] = useState<View>("stores");
  const [rows, setRows] = useState<Row[] | null>(null);
  const [payments, setPayments] = useState<PaymentRow[]>([]);
  const [creds, setCreds] = useState<Credentials | null>(null);
  const { toast } = useFeedback();

  const load = useCallback(async () => {
    const [o, p] = await Promise.all([
      supabase.rpc("superadmin_overview"),
      supabase.from("payments").select("id, amount_paise, status, method, paid_at, store_id, stores(name, branch)").order("paid_at", { ascending: false }).limit(300),
    ]);
    if (o.error) return toast(errMsg(o.error), "err");
    setRows(o.data as Row[]);
    setPayments((p.data as unknown as PaymentRow[]) ?? []);
  }, [toast]);
  useEffect(() => { void load(); }, [load]);

  const go = (v: View) => { setView(v); window.scrollTo({ top: 0 }); };
  const NAV: { id: View; label: string; icon: typeof StoreIcon }[] = [
    { id: "stores", label: "Dashboard", icon: LayoutDashboard },
    { id: "register", label: "Register store", icon: UserPlus },
    { id: "payments", label: "Payments", icon: CreditCard },
  ];

  return (
    <div className="app">
      <aside className="sidebar" aria-label="Super admin navigation">
        <div style={{ padding: "0 6px 4px" }}><Brand href="/superadmin" /></div>
        <span className="tag butter" style={{ margin: "0 8px 8px", width: "fit-content" }}>Super admin</span>
        <nav style={{ display: "grid", gap: 4 }}>
          {NAV.map(({ id, label, icon: Icon }) => (
            <button key={id} className="side-link" aria-current={view === id ? "page" : undefined} onClick={() => go(id)}><Icon size={20} />{label}</button>
          ))}
        </nav>
        <span className="spacer" />
        <p className="xs muted" style={{ padding: "0 14px", wordBreak: "break-all" }}>{email}</p>
        <button className="side-link" onClick={() => supabase.auth.signOut()}><LogOut size={20} />Log out</button>
      </aside>

      <div>
        <header className="mobile-top">
          <div className="container">
            <span className="title">Super admin</span>
            <button className="btn icon-btn ghost" onClick={() => supabase.auth.signOut()} aria-label="Log out"><LogOut size={20} /></button>
          </div>
        </header>
        <main className="app-main">
          <div className="container stack loose">
            {view === "stores" && <StoresView rows={rows} payments={payments} reload={load} onCreds={setCreds} onRegister={() => go("register")} />}
            {view === "register" && <RegisterView onCreated={(c) => { setCreds(c); void load(); go("stores"); }} />}
            {view === "payments" && <PaymentsView payments={payments} />}
          </div>
        </main>
      </div>

      <nav className="bottom-nav" aria-label="Super admin sections">
        {NAV.map(({ id, label, icon: Icon }) => (
          <button key={id} aria-current={view === id ? "page" : undefined} onClick={() => go(id)}><Icon size={22} /><span>{label.split(" ")[0]}</span></button>
        ))}
      </nav>

      {creds && <CredentialsSheet creds={creds} onClose={() => setCreds(null)} />}
    </div>
  );
}

/* ---------------- Dashboard + store table ---------------- */

const FILTERS: (EffectiveStatus | "all")[] = ["all", "active", "trial", "expired", "suspended"];

function StoresView({ rows, payments, reload, onCreds, onRegister }: {
  rows: Row[] | null; payments: PaymentRow[]; reload: () => Promise<void>; onCreds: (c: Credentials) => void; onRegister: () => void;
}) {
  const [q, setQ] = useState("");
  const [filter, setFilter] = useState<EffectiveStatus | "all">("all");
  const [extending, setExtending] = useState<Row | null>(null);
  const [qrFor, setQrFor] = useState<Row | null>(null);
  const [busyId, setBusyId] = useState<string | null>(null);
  const { toast, confirm } = useFeedback();

  const counts = useMemo(() => {
    const c: Record<string, number> = { all: rows?.length ?? 0 };
    rows?.forEach((r) => { c[r.status] = (c[r.status] ?? 0) + 1; });
    return c;
  }, [rows]);

  const monthStart = new Date(new Date().getFullYear(), new Date().getMonth(), 1).getTime();
  const revenueMonth = payments.filter((p) => p.status === "captured" && new Date(p.paid_at).getTime() >= monthStart).reduce((s, p) => s + p.amount_paise, 0);

  const shown = (rows ?? []).filter((r) =>
    (filter === "all" || r.status === filter) &&
    (!q || [r.name, r.slug, r.city, r.branch, r.owner_name, r.owner_phone, r.login_id].some((x) => x?.toLowerCase().includes(q.toLowerCase()))),
  );

  async function resetPassword(r: Row) {
    const ok = await confirm({ title: `Reset password for ${r.name}?`, message: "A new password is generated. The old password stops working immediately.", confirmLabel: "Reset password" });
    if (!ok) return;
    setBusyId(r.id);
    try {
      const res = await invokeFn<Credentials>("reset-store-password", { store_id: r.id });
      onCreds(res);
      void reload();
    } catch (e) { toast(errMsg(e), "err"); }
    finally { setBusyId(null); }
  }

  async function toggleSuspend(r: Row) {
    const suspend = r.raw_status !== "suspended";
    if (suspend) {
      const ok = await confirm({ title: `Suspend ${r.name}?`, message: "The menu goes offline immediately and the owner sees a suspended notice.", confirmLabel: "Suspend", danger: true });
      if (!ok) return;
    }
    setBusyId(r.id);
    const { error } = await supabase.rpc("superadmin_set_suspended", { p_store: r.id, p_suspended: suspend });
    setBusyId(null);
    if (error) return toast(errMsg(error), "err");
    toast(suspend ? `${r.name} suspended` : `${r.name} activated`);
    void reload();
  }

  return (
    <>
      <div className="page-head">
        <h1 className="h1">Dashboard</h1>
        <button className="btn primary" onClick={onRegister}><UserPlus size={18} />Register new store</button>
      </div>

      <div className="tiles five">
        <Tile icon={<StoreIcon size={18} />} label="Total stores" value={rows ? counts.all : null} />
        <Tile icon={<CheckCircle2 size={18} />} cls="green" label="Active" value={rows ? counts.active ?? 0 : null} />
        <Tile icon={<Timer size={18} />} label="Trial" value={rows ? counts.trial ?? 0 : null} />
        <Tile icon={<Clock size={18} />} cls="butter" label="Expired" value={rows ? counts.expired ?? 0 : null} />
        <Tile icon={<IndianRupee size={18} />} cls="green" label="Revenue this month" value={rows ? formatINR(revenueMonth / 100) : null} />
      </div>

      <div className="card pad stack">
        <div className="row wrap">
          <label className="input-icon" style={{ flex: "1 1 240px" }}><span className="sr-only">Search stores</span><Search size={18} />
            <input className="input" type="search" placeholder="Search name, city, owner, login…" value={q} onChange={(e) => setQ(e.target.value)} />
          </label>
          <div className="seg" role="group" aria-label="Filter by status" style={{ overflowX: "auto", maxWidth: "100%" }}>
            {FILTERS.map((s) => <button key={s} aria-pressed={filter === s} onClick={() => setFilter(s)} style={{ textTransform: "capitalize" }}>{s} {counts[s] ?? 0}</button>)}
          </div>
        </div>

        {!rows ? <div className="list">{[1, 2, 3].map((i) => <div key={i} className="skel" style={{ height: 64 }} />)}</div> : shown.length === 0 ? (
          <EmptyState icon={<NewStoreIcon size={30} />} title={rows.length ? "No stores match" : "No stores yet"} text={rows.length ? "Try a different search or filter." : "Register your first cake shop to get started."}
            action={!rows.length ? <button className="btn primary" onClick={onRegister}><UserPlus size={18} />Register new store</button> : undefined} />
        ) : (
          <div className="table-wrap">
            <table className="data responsive">
              <thead><tr><th>Store</th><th>Status</th><th>Plan</th><th>Valid until</th><th>Owner</th><th className="num">30 days</th><th>Actions</th></tr></thead>
              <tbody>
                {shown.map((r) => (
                  <tr key={r.id}>
                    <td className="full">
                      <div className="bold">{r.name}{r.branch ? ` – ${r.branch}` : ""}</div>
                      <div className="xs muted">{[r.city, `created ${formatShortDate(r.created_at)}`].filter(Boolean).join(" · ")}</div>
                      <div className="xs muted mono">{r.login_id && r.has_login ? r.login_id : "no login yet"}</div>
                    </td>
                    <td data-label="Status"><span className={`status ${r.status}`}>{r.status}</span></td>
                    <td data-label="Plan">{PLANS[r.plan].label}</td>
                    <td data-label="Valid until">{formatShortDate(r.paid_until)}</td>
                    <td data-label="Owner"><div>{r.owner_name ?? "—"}</div><div className="xs muted">{r.owner_phone ? "+" + r.owner_phone : ""}</div></td>
                    <td data-label="Usage (30d)" className="num small">{r.views_30d} views<br />{r.inquiries_30d} inquiries<br /><span className="muted">last active {formatShortDate(r.last_active_at)}</span></td>
                    <td className="full">
                      <div className="row wrap" style={{ gap: 6 }}>
                        <button className="btn sm" disabled={busyId === r.id} onClick={() => resetPassword(r)} title="Reset password"><KeyRound size={16} />{r.has_login ? "Reset password" : "Create login"}</button>
                        <button className={`btn sm ${r.raw_status === "suspended" ? "" : "danger"}`} disabled={busyId === r.id} onClick={() => toggleSuspend(r)}>
                          {r.raw_status === "suspended" ? <><PlayCircle size={16} />Activate</> : <><PauseCircle size={16} />Suspend</>}
                        </button>
                        <button className="btn sm" onClick={() => setExtending(r)}><CalendarPlus size={16} />Extend</button>
                        <button className="btn sm" onClick={() => setQrFor(r)}><QrCode size={16} />QR</button>
                        <a className="btn sm ghost" href={storeUrl(r.slug)} target="_blank" rel="noopener noreferrer"><ExternalLink size={16} />Menu</a>
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {qrFor && <QrSheet row={qrFor} onClose={() => setQrFor(null)} />}
      {extending && <ExtendSheet row={extending} onClose={() => setExtending(null)} onDone={(m) => { setExtending(null); toast(m); void reload(); }} />}
    </>
  );
}

function Tile({ icon, label, value, cls = "" }: { icon: React.ReactNode; label: string; value: React.ReactNode | null; cls?: string }) {
  return (
    <div className="card tile">
      <span className="k"><span className={`ic ${cls}`}>{icon}</span>{label}</span>
      {value === null ? <span className="skel" style={{ height: 34, width: 70 }} /> : <span className="v">{value}</span>}
    </div>
  );
}

function ExtendSheet({ row, onClose, onDone }: { row: Row; onClose: () => void; onDone: (msg: string) => void }) {
  const [plan, setPlan] = useState<PlanCode>(row.plan);
  const [days, setDays] = useState("30");
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  const from = Math.max(Date.now(), new Date(row.paid_until).getTime());
  const newUntil = new Date(from + Number(days) * 86400000).toISOString();

  async function submit() {
    setBusy(true); setErr(null);
    const { error } = await supabase.rpc("superadmin_extend", { p_store: row.id, p_days: Number(days), p_plan: plan });
    setBusy(false);
    if (error) setErr(errMsg(error)); else onDone(`${row.name}: valid until ${formatShortDate(newUntil)}`);
  }

  return (
    <Sheet onClose={onClose} label={`Extend ${row.name}`} footer={<button className="btn primary lg block" disabled={busy} onClick={submit}><CalendarPlus size={20} />{busy ? "Saving…" : "Extend & set active"}</button>}>
      <div className="sheet-body stack">
        <h2 className="h2">Extend plan</h2>
        <p className="muted">{row.name}{row.branch ? ` – ${row.branch}` : ""} · currently <span className={`status ${row.status}`}>{row.status}</span> until {formatShortDate(row.paid_until)}</p>
        <div className="grid-2 collapse">
          <label className="field"><span>Add</span>
            <select className="input" value={days} onChange={(e) => setDays(e.target.value)}>
              <option value="7">7 days</option><option value="14">14 days</option><option value="30">1 month (30 days)</option>
              <option value="90">3 months</option><option value="180">6 months</option><option value="365">1 year</option>
            </select>
          </label>
          <label className="field"><span>Plan</span>
            <select className="input" value={plan} onChange={(e) => setPlan(e.target.value as PlanCode)}>
              {(Object.keys(PLANS) as PlanCode[]).map((p) => <option key={p} value={p}>{PLANS[p].label} ({PLANS[p].price}/{PLANS[p].per})</option>)}
            </select>
          </label>
        </div>
        <p className="banner info"><CalendarPlus size={18} /><span>New end date: <strong>{formatShortDate(newUntil)}</strong>. Use this for cash/UPI payments received outside Razorpay.</span></p>
        {err && <p className="banner err" role="alert">{err}</p>}
      </div>
    </Sheet>
  );
}

function QrSheet({ row, onClose }: { row: Row; onClose: () => void }) {
  const [preview, setPreview] = useState<string | null>(null);
  const [busy, setBusy] = useState<"png" | "pdf" | null>(null);
  const { toast } = useFeedback();
  const url = storeUrl(row.slug);
  useEffect(() => { qrDataUrl(url, 480).then(setPreview).catch(() => setPreview(null)); }, [url]);

  async function run(kind: "png" | "pdf") {
    setBusy(kind);
    try {
      // fetch phone + logo so the standee matches what the owner would print
      const { data } = await supabase.from("stores").select("slug, name, branch, phone, logo_path").eq("id", row.id).single();
      const s = data ?? { slug: row.slug, name: row.name, branch: row.branch };
      if (kind === "png") await downloadQrPng(s); else await downloadStandeePdf(s);
    } catch (e) { toast(errMsg(e), "err"); }
    finally { setBusy(null); }
  }

  return (
    <Sheet onClose={onClose} label={`QR code for ${row.name}`}>
      <div className="sheet-body stack" style={{ justifyItems: "center", textAlign: "center" }}>
        <h2 className="h2">{row.name}{row.branch ? ` – ${row.branch}` : ""}</h2>
        <div className="qr-preview">{preview ? <img src={preview} alt={`QR code for ${url}`} width={220} height={220} /> : <div className="spinner" />}</div>
        <a href={url} target="_blank" rel="noopener noreferrer" className="bold" style={{ wordBreak: "break-all" }}>{url}</a>
        <div className="grid-2 collapse" style={{ width: "100%" }}>
          <button className="btn" disabled={!!busy} onClick={() => run("png")}><Download size={18} />{busy === "png" ? "Preparing…" : "QR as PNG"}</button>
          <button className="btn primary" disabled={!!busy} onClick={() => run("pdf")}><FileText size={18} />{busy === "pdf" ? "Preparing…" : "A5 standee PDF"}</button>
        </div>
      </div>
    </Sheet>
  );
}

/* ---------------- Register store ---------------- */

function RegisterView({ onCreated }: { onCreated: (c: Credentials) => void }) {
  const [f, setF] = useState({ name: "", branch: "", city: "", owner_name: "", owner_email: "", owner_mobile: "", owner_whatsapp: "", plan: "basic_monthly" as PlanCode, trial_days: "14" });
  const [sameWa, setSameWa] = useState(true);
  const [allEggless, setAllEggless] = useState(true);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  const set = (k: keyof typeof f, v: string) => setF((s) => ({ ...s, [k]: v }));

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    setErr(null);
    const mobile = digitsOnly(f.owner_mobile).slice(-10);
    if (!f.name.trim()) return setErr("Enter the store name");
    if (!/^[6-9]\d{9}$/.test(mobile)) return setErr("Enter the owner's 10-digit mobile number");
    const wa = sameWa ? mobile : digitsOnly(f.owner_whatsapp);
    if (!sameWa && wa.length < 10) return setErr("Enter the owner's WhatsApp number");
    const ownerEmail = f.owner_email.trim().toLowerCase();
    if (ownerEmail && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(ownerEmail)) return setErr("Enter a valid login email, or leave it empty to auto-generate one");
    setBusy(true);
    try {
      const res = await invokeFn<Credentials>("create-store", {
        name: f.name.trim(), branch: f.branch.trim(), city: f.city.trim(), owner_name: f.owner_name.trim(), owner_email: ownerEmail,
        owner_mobile: mobile, owner_whatsapp: wa, plan: f.plan, trial_days: Number(f.trial_days), all_eggless: allEggless,
      });
      onCreated(res);
    } catch (e2) {
      setErr(errMsg(e2));
    } finally {
      setBusy(false);
    }
  }

  return (
    <>
      <div className="page-head"><h1 className="h1">Register new store</h1></div>
      <form className="card pad-lg stack" onSubmit={submit} style={{ maxWidth: 760 }}>
        <p className="muted">We create the owner's email + password login (strong random password) and a starter menu. You'll see the password <strong>once</strong> — send it on WhatsApp.</p>
        <h2 className="h3">Store</h2>
        <label className="field"><span>Store name *</span><input className="input" required maxLength={80} value={f.name} onChange={(e) => set("name", e.target.value)} placeholder="e.g. Sweet Corner" /></label>
        <div className="grid-2 collapse">
          <label className="field"><span>Branch / area</span><input className="input" maxLength={80} value={f.branch} onChange={(e) => set("branch", e.target.value)} placeholder="e.g. Satellite" /></label>
          <label className="field"><span>City</span><input className="input" maxLength={60} value={f.city} onChange={(e) => set("city", e.target.value)} placeholder="e.g. Ahmedabad" /></label>
        </div>
        <label className="check"><input type="checkbox" checked={allEggless} onChange={(e) => setAllEggless(e.target.checked)} />100% eggless shop (all cakes eggless)</label>
        <h2 className="h3" style={{ marginTop: 8 }}>Owner</h2>
        <div className="grid-2 collapse">
          <label className="field"><span>Owner name</span><input className="input" maxLength={80} value={f.owner_name} onChange={(e) => set("owner_name", e.target.value)} autoComplete="off" /></label>
          <label className="field"><span>Login email (optional)</span>
            <input className="input" type="email" inputMode="email" autoComplete="off" autoCapitalize="none" value={f.owner_email} onChange={(e) => set("owner_email", e.target.value)} placeholder="Leave empty to auto-generate" />
          </label>
        </div>
        <p className="hint">If empty, a login email like <span className="mono">store-name-area@cakeportal.in</span> is created. No email is ever sent to it.</p>
        <div className="grid-2 collapse">
          <label className="field"><span>Owner mobile *</span>
            <div className="input-affix"><span className="affix">+91</span>
              <input className="input" type="tel" inputMode="numeric" maxLength={11} required value={f.owner_mobile} onChange={(e) => set("owner_mobile", digitsOnly(e.target.value))} placeholder="98765 43210" />
            </div>
          </label>
          <label className="field"><span>Owner WhatsApp</span>
            {sameWa ? <input className="input" disabled value={f.owner_mobile ? `+91 ${f.owner_mobile}` : "Same as mobile"} /> : (
              <div className="input-affix"><span className="affix">+91</span>
                <input className="input" type="tel" inputMode="numeric" maxLength={11} value={f.owner_whatsapp} onChange={(e) => set("owner_whatsapp", digitsOnly(e.target.value))} />
              </div>
            )}
          </label>
        </div>
        <label className="check"><input type="checkbox" checked={sameWa} onChange={(e) => setSameWa(e.target.checked)} />WhatsApp is the same as mobile</label>
        <h2 className="h3" style={{ marginTop: 8 }}>Plan</h2>
        <div className="grid-2 collapse">
          <label className="field"><span>Plan</span>
            <select className="input" value={f.plan} onChange={(e) => set("plan", e.target.value)}>
              {(Object.keys(PLANS) as PlanCode[]).map((p) => <option key={p} value={p}>{PLANS[p].label} ({PLANS[p].price}/{PLANS[p].per})</option>)}
            </select>
          </label>
          <label className="field"><span>Free trial days</span>
            <input className="input" type="number" min={0} max={90} value={f.trial_days} onChange={(e) => set("trial_days", e.target.value)} />
          </label>
        </div>
        {err && <p className="banner err" role="alert">{err}</p>}
        <button className="btn primary lg block" disabled={busy}><UserPlus size={20} />{busy ? "Creating store…" : "Create store & login"}</button>
      </form>
    </>
  );
}

/* ---------------- Credentials (shown once) ---------------- */

function CredentialsSheet({ creds, onClose }: { creds: Credentials; onClose: () => void }) {
  const [copied, setCopied] = useState(false);
  const { confirm } = useFeedback();
  const wa = credentialsWaLink(creds);

  async function copy() {
    try {
      await navigator.clipboard.writeText(credentialsText(creds));
      setCopied(true);
      setTimeout(() => setCopied(false), 2500);
    } catch { /* clipboard blocked: details are visible to copy manually */ }
  }

  async function close() {
    const ok = await confirm({ title: "Close without saving?", message: "The password will not be shown again. You can reset it later from the store list.", confirmLabel: "Yes, close" });
    if (ok) onClose();
  }

  return (
    <Sheet onClose={close} label="Store login details">
      <div className="sheet-body stack">
        <div className="empty-state" style={{ padding: "8px 0 0" }}>
          <span className="icon-bubble" style={{ background: "var(--green-soft)", color: "var(--green)" }}><CheckCircle2 size={34} /></span>
          <h2 className="h2">Store ready</h2>
          <p>{creds.store.name}{creds.store.branch ? ` – ${creds.store.branch}` : ""}</p>
        </div>
        <div className="cred">
          <div className="cred-row"><span className="label">Login email</span><span className="v mono">{creds.login_id}</span></div>
          <div className="cred-row"><span className="label">Password</span><span className="v mono">{creds.password}</span></div>
          <div className="cred-row"><span className="label">Menu link</span><a className="bold" href={storeUrl(creds.store.slug)} target="_blank" rel="noopener noreferrer" style={{ wordBreak: "break-all" }}>{storeUrl(creds.store.slug)}</a></div>
        </div>
        <p className="banner warn small"><ShieldAlert size={18} /><span>This password is shown <strong>only once</strong>. Send it to the owner now.</span></p>
        <div className="grid-2 collapse">
          <button className="btn" onClick={copy}>{copied ? <><Check size={18} />Copied</> : <><Copy size={18} />Copy details</>}</button>
          {wa ? <a className="btn wa" href={wa} target="_blank" rel="noopener noreferrer"><MessageCircle size={18} />Send on WhatsApp</a>
              : <button className="btn" disabled>No WhatsApp number</button>}
        </div>
        <div className="grid-2 collapse">
          <button className="btn" onClick={() => void downloadQrPng(creds.store)}><QrCode size={18} />Download QR</button>
          <button className="btn" onClick={() => void downloadStandeePdf(creds.store)}><FileText size={18} />A5 standee PDF</button>
        </div>
        <button className="btn primary block" onClick={onClose}>Done — I’ve sent it</button>
      </div>
    </Sheet>
  );
}

/* ---------------- Payments ---------------- */

function PaymentsView({ payments }: { payments: PaymentRow[] }) {
  return (
    <>
      <div className="page-head"><h1 className="h1">Payments</h1></div>
      <div className="card pad">
        {payments.length === 0 ? <EmptyState icon={<IndianRupee size={30} />} title="No payments yet" text="Razorpay subscription payments appear here automatically." /> : (
          <div className="table-wrap">
            <table className="data responsive">
              <thead><tr><th>Date</th><th>Store</th><th className="num">Amount</th><th>Method</th><th>Status</th></tr></thead>
              <tbody>
                {payments.map((p) => (
                  <tr key={p.id}>
                    <td data-label="Date">{formatShortDate(p.paid_at)}</td>
                    <td data-label="Store">{p.stores ? `${p.stores.name}${p.stores.branch ? " – " + p.stores.branch : ""}` : "—"}</td>
                    <td data-label="Amount" className="num bold">{formatINR(p.amount_paise / 100)}</td>
                    <td data-label="Method">{p.method ?? "—"}</td>
                    <td data-label="Status"><span className={`status ${p.status === "captured" ? "active" : "expired"}`}>{p.status}</span></td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </>
  );
}
