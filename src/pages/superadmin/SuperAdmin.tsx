import { useCallback, useEffect, useMemo, useState } from "react";
import Login from "../../components/Login";
import { useSession } from "../../lib/useSession";
import { errMsg, supabase } from "../../lib/supabase";
import { PLANS, PORTAL_NAME, storeUrl, type PlanCode } from "../../config";
import { formatINR, formatShortDate, normalizeIndianPhone, slugify } from "../../lib/format";
import Sheet from "../../components/Sheet";
import { useToast } from "../../components/Toast";
import type { EffectiveStatus } from "../../lib/types";

interface Row {
  id: string; slug: string; name: string; branch: string | null; city: string | null;
  owner_phone: string | null; owner_email: string | null;
  status: EffectiveStatus; raw_status: string; plan: PlanCode; paid_until: string;
  created_at: string; last_active_at: string | null; cakes: number; views_30d: number;
  inquiries_30d: number; paid_total_paise: number; last_payment_at: string | null;
}
interface PaymentRow { id: string; amount_paise: number; status: string; method: string | null; paid_at: string; store_id: string | null; stores: { name: string; branch: string | null } | null }

export default function SuperAdmin() {
  const session = useSession();
  const [allowed, setAllowed] = useState<boolean | null>(null);
  useEffect(() => { document.title = `Super admin | ${PORTAL_NAME}`; }, []);

  useEffect(() => {
    if (!session) return;
    supabase.from("super_admins").select("user_id").eq("user_id", session.user.id).maybeSingle()
      .then(({ data }) => setAllowed(!!data));
  }, [session]);

  if (session === undefined) return <div className="spinner" role="status" aria-label="Loading" />;
  if (!session) return <Login title="Super admin login" />;
  if (allowed === null) return <div className="spinner" role="status" aria-label="Loading" />;
  if (!allowed)
    return (
      <main className="auth-wrap"><div className="card auth-card stack">
        <h1 style={{ fontSize: 22 }}>Not authorised</h1>
        <p className="muted">This account is not a platform admin.</p>
        <button className="btn" onClick={() => supabase.auth.signOut()}>Log out</button>
      </div></main>
    );
  return <Dashboard />;
}

const STATUSES: (EffectiveStatus | "all")[] = ["all", "trial", "active", "expired", "suspended"];

function Dashboard() {
  const [rows, setRows] = useState<Row[] | null>(null);
  const [payments, setPayments] = useState<PaymentRow[]>([]);
  const [view, setView] = useState<"stores" | "payments">("stores");
  const [filter, setFilter] = useState<EffectiveStatus | "all">("all");
  const [q, setQ] = useState("");
  const [creating, setCreating] = useState(false);
  const [managing, setManaging] = useState<Row | null>(null);
  const toast = useToast();

  const load = useCallback(async () => {
    const [o, p] = await Promise.all([
      supabase.rpc("superadmin_overview"),
      supabase.from("payments").select("id, amount_paise, status, method, paid_at, store_id, stores(name, branch)").order("paid_at", { ascending: false }).limit(200),
    ]);
    if (o.error) return toast.show(errMsg(o.error));
    setRows(o.data as Row[]);
    setPayments((p.data as unknown as PaymentRow[]) ?? []);
  }, [toast.show]);
  useEffect(() => { void load(); }, [load]);

  const counts = useMemo(() => {
    const c: Record<string, number> = { all: rows?.length ?? 0 };
    rows?.forEach((r) => { c[r.status] = (c[r.status] ?? 0) + 1; });
    return c;
  }, [rows]);

  const revenue30 = payments
    .filter((p) => p.status === "captured" && Date.now() - new Date(p.paid_at).getTime() < 30 * 86400000)
    .reduce((s, p) => s + p.amount_paise, 0);

  const shown = (rows ?? []).filter((r) =>
    (filter === "all" || r.status === filter) &&
    (!q || [r.name, r.slug, r.city, r.branch, r.owner_email, r.owner_phone].some((x) => x?.toLowerCase().includes(q.toLowerCase()))),
  );

  return (
    <>
      <header className="topbar"><div className="container">
        <span className="title">{PORTAL_NAME} · Super admin</span>
        <span className="spacer" />
        <button className="btn sm ghost" onClick={() => supabase.auth.signOut()}>Log out</button>
      </div>
      <div className="container"><div className="tabs" role="tablist">
        <button role="tab" aria-selected={view === "stores"} onClick={() => setView("stores")}>Stores</button>
        <button role="tab" aria-selected={view === "payments"} onClick={() => setView("payments")}>Payments</button>
      </div></div></header>

      <main className="container admin-main stack" style={{ paddingBottom: 32 }}>
        <div className="tiles">
          <div className="card tile"><div className="k">Stores</div><div className="v">{counts.all}</div></div>
          <div className="card tile"><div className="k">Active</div><div className="v">{counts.active ?? 0}</div></div>
          <div className="card tile"><div className="k">Trial</div><div className="v">{counts.trial ?? 0}</div></div>
          <div className="card tile"><div className="k">Expired</div><div className="v">{counts.expired ?? 0}</div></div>
          <div className="card tile"><div className="k">Revenue, 30 days</div><div className="v">{formatINR(revenue30 / 100)}</div></div>
        </div>

        {view === "stores" ? (
          <>
            <div className="row wrap">
              <input className="input" style={{ flex: "1 1 220px" }} type="search" placeholder="Search name, slug, city, owner…" value={q} onChange={(e) => setQ(e.target.value)} aria-label="Search stores" />
              <select className="input" style={{ flex: "0 0 160px" }} value={filter} onChange={(e) => setFilter(e.target.value as EffectiveStatus | "all")} aria-label="Filter by status">
                {STATUSES.map((s) => <option key={s} value={s}>{s === "all" ? "All statuses" : s} ({counts[s] ?? 0})</option>)}
              </select>
              <button className="btn primary" onClick={() => setCreating(true)}>+ Create store</button>
            </div>
            {!rows ? <div className="spinner" /> : (
              <div className="card table-wrap">
                <table className="data">
                  <thead><tr><th>Store</th><th>Status</th><th>Plan</th><th>City</th><th>Paid until</th><th>Created</th><th>Last active</th><th>Usage (30d)</th><th></th></tr></thead>
                  <tbody>
                    {shown.map((r) => (
                      <tr key={r.id}>
                        <td><strong>{r.name}</strong>{r.branch ? ` – ${r.branch}` : ""}<br /><a className="small" href={storeUrl(r.slug)} target="_blank" rel="noopener noreferrer">/s/{r.slug}</a></td>
                        <td><span className={`status ${r.status}`}>{r.status}</span></td>
                        <td>{PLANS[r.plan].label}</td>
                        <td>{r.city ?? "—"}</td>
                        <td>{formatShortDate(r.paid_until)}</td>
                        <td>{formatShortDate(r.created_at)}</td>
                        <td>{formatShortDate(r.last_active_at)}</td>
                        <td className="small">{r.cakes} cakes<br />{r.views_30d} views · {r.inquiries_30d} inq.<br />{formatINR(r.paid_total_paise / 100)} paid</td>
                        <td><button className="btn sm" onClick={() => setManaging(r)}>Manage</button></td>
                      </tr>
                    ))}
                    {shown.length === 0 && <tr><td colSpan={9} className="empty">No stores.</td></tr>}
                  </tbody>
                </table>
              </div>
            )}
          </>
        ) : (
          <div className="card table-wrap">
            <table className="data">
              <thead><tr><th>Date</th><th>Store</th><th>Amount</th><th>Method</th><th>Status</th></tr></thead>
              <tbody>
                {payments.map((p) => (
                  <tr key={p.id}><td>{formatShortDate(p.paid_at)}</td><td>{p.stores ? `${p.stores.name}${p.stores.branch ? " – " + p.stores.branch : ""}` : "—"}</td>
                    <td>{formatINR(p.amount_paise / 100)}</td><td>{p.method ?? "—"}</td><td>{p.status}</td></tr>
                ))}
                {payments.length === 0 && <tr><td colSpan={5} className="empty">No payments yet.</td></tr>}
              </tbody>
            </table>
          </div>
        )}
      </main>

      {creating && <CreateStore onClose={() => setCreating(false)} onDone={(m) => { setCreating(false); toast.show(m); void load(); }} />}
      {managing && <ManageStore row={managing} onClose={() => setManaging(null)} onDone={(m) => { setManaging(null); toast.show(m); void load(); }} />}
      {toast.node}
    </>
  );
}

function CreateStore({ onClose, onDone }: { onClose: () => void; onDone: (msg: string) => void }) {
  const [f, setF] = useState({ name: "", branch: "", city: "", slug: "", owner_phone: "", owner_email: "", plan: "basic_monthly" as PlanCode, trial_days: "14" });
  const [slugTouched, setSlugTouched] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const set = (k: keyof typeof f, v: string) => setF((s) => {
    const n = { ...s, [k]: v };
    if (!slugTouched && (k === "name" || k === "branch")) n.slug = slugify(`${n.name} ${n.branch}`);
    return n;
  });

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    setErr(null);
    if (!/^[a-z0-9][a-z0-9-]{1,48}[a-z0-9]$/.test(f.slug)) return setErr("Slug: 3–50 lowercase letters, numbers or dashes");
    if (!f.owner_phone && !f.owner_email) return setErr("Enter owner phone or email");
    const days = Math.max(0, Math.min(90, Number(f.trial_days) || 14));
    const until = new Date(Date.now() + days * 86400000).toISOString();
    setBusy(true);
    const { error } = await supabase.from("stores").insert({
      name: f.name.trim(), branch: f.branch.trim() || null, city: f.city.trim() || null, slug: f.slug,
      owner_phone: f.owner_phone ? normalizeIndianPhone(f.owner_phone) : null,
      owner_email: f.owner_email.trim().toLowerCase() || null,
      plan: f.plan, status: "trial", trial_ends_at: until, paid_until: until,
    });
    setBusy(false);
    if (error) return setErr(error.code === "23505" ? "That slug is already taken" : errMsg(error));
    onDone(`Store created: /s/${f.slug}`);
  }

  return (
    <Sheet onClose={onClose} label="Create store" footer={<button form="create-store" className="btn primary block" disabled={busy}>{busy ? "Creating…" : "Create store"}</button>}>
      <form id="create-store" className="sheet-body stack" onSubmit={submit}>
        <h2 style={{ fontSize: 22 }}>Create store</h2>
        <label className="field"><span>Shop name *</span><input className="input" required value={f.name} onChange={(e) => set("name", e.target.value)} /></label>
        <div className="grid-2 collapse">
          <label className="field"><span>Branch / area</span><input className="input" value={f.branch} onChange={(e) => set("branch", e.target.value)} /></label>
          <label className="field"><span>City</span><input className="input" value={f.city} onChange={(e) => set("city", e.target.value)} /></label>
        </div>
        <label className="field"><span>Menu URL slug *</span>
          <input className="input" required value={f.slug} onChange={(e) => { setSlugTouched(true); set("slug", slugify(e.target.value)); }} />
          <span className="small muted" style={{ fontWeight: 400 }}>{storeUrl(f.slug || "your-slug")}</span>
        </label>
        <div className="grid-2 collapse">
          <label className="field"><span>Owner mobile</span><input className="input" type="tel" inputMode="numeric" value={f.owner_phone} onChange={(e) => set("owner_phone", e.target.value)} placeholder="9876543210" /></label>
          <label className="field"><span>Owner email</span><input className="input" type="email" value={f.owner_email} onChange={(e) => set("owner_email", e.target.value)} /></label>
        </div>
        <div className="grid-2 collapse">
          <label className="field"><span>Plan</span>
            <select className="input" value={f.plan} onChange={(e) => set("plan", e.target.value)}>
              {(Object.keys(PLANS) as PlanCode[]).map((p) => <option key={p} value={p}>{PLANS[p].label} ({PLANS[p].price}/{PLANS[p].per})</option>)}
            </select>
          </label>
          <label className="field"><span>Free trial days</span><input className="input" type="number" min={0} max={90} value={f.trial_days} onChange={(e) => set("trial_days", e.target.value)} /></label>
        </div>
        <p className="small muted" style={{ margin: 0 }}>The owner logs in at /admin with this mobile (OTP) or email. The store starts with template categories and sample cakes.</p>
        {err && <p className="banner err" role="alert">{err}</p>}
      </form>
    </Sheet>
  );
}

function ManageStore({ row, onClose, onDone }: { row: Row; onClose: () => void; onDone: (msg: string) => void }) {
  const [plan, setPlan] = useState<PlanCode>(row.plan);
  const [days, setDays] = useState("30");
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);

  async function run(fn: () => PromiseLike<{ error: unknown }>, msg: string) {
    setBusy(true); setErr(null);
    const { error } = await fn();
    setBusy(false);
    if (error) setErr(errMsg(error)); else onDone(msg);
  }

  const suspended = row.raw_status === "suspended";

  return (
    <Sheet onClose={onClose} label={`Manage ${row.name}`}>
      <div className="sheet-body stack">
        <h2 style={{ fontSize: 22 }}>{row.name}{row.branch ? ` – ${row.branch}` : ""}</h2>
        <p className="muted small" style={{ margin: 0 }}>
          <span className={`status ${row.status}`}>{row.status}</span> · {PLANS[row.plan].label} · paid until {formatShortDate(row.paid_until)}<br />
          Owner: {[row.owner_phone && "+" + row.owner_phone, row.owner_email].filter(Boolean).join(" · ") || "—"}
        </p>

        <div className="card pad stack">
          <strong>Extend subscription</strong>
          <div className="grid-2 collapse">
            <label className="field"><span>Days</span>
              <select className="input" value={days} onChange={(e) => setDays(e.target.value)}>
                <option value="7">7 days</option><option value="14">14 days</option><option value="30">30 days (1 month)</option>
                <option value="90">90 days</option><option value="365">365 days (1 year)</option>
              </select>
            </label>
            <label className="field"><span>Plan</span>
              <select className="input" value={plan} onChange={(e) => setPlan(e.target.value as PlanCode)}>
                {(Object.keys(PLANS) as PlanCode[]).map((p) => <option key={p} value={p}>{PLANS[p].label}</option>)}
              </select>
            </label>
          </div>
          <button className="btn primary" disabled={busy} onClick={() => run(() => supabase.rpc("superadmin_extend", { p_store: row.id, p_days: Number(days), p_plan: plan }), `Extended by ${days} days`)}>
            Extend & set active
          </button>
          <p className="small muted" style={{ margin: 0 }}>Use for offline/cash payments. Extends from today if already expired.</p>
        </div>

        <div className="card pad stack">
          <strong>{suspended ? "Unsuspend store" : "Suspend store"}</strong>
          <p className="small muted" style={{ margin: 0 }}>{suspended ? "Menu comes back online if the subscription is still valid." : "Menu goes offline immediately and the owner sees a suspended banner."}</p>
          <button className={`btn ${suspended ? "" : "danger"}`} disabled={busy}
            onClick={() => (suspended || confirm(`Suspend ${row.name}?`)) && run(() => supabase.rpc("superadmin_set_suspended", { p_store: row.id, p_suspended: !suspended }), suspended ? "Store unsuspended" : "Store suspended")}>
            {suspended ? "Unsuspend" : "Suspend"}
          </button>
        </div>
        {err && <p className="banner err" role="alert">{err}</p>}
      </div>
    </Sheet>
  );
}
