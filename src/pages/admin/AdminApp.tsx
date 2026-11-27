import { useCallback, useEffect, useState, type ReactNode } from "react";
import Login from "../../components/Login";
import { useSession } from "../../lib/useSession";
import { errMsg, supabase } from "../../lib/supabase";
import type { Store } from "../../lib/types";
import { GRACE_DAYS, PORTAL_NAME, storeUrl } from "../../config";
import { formatShortDate } from "../../lib/format";
import { CakeIcon, CardIcon, ChartIcon, ListIcon, QrIcon, StoreIcon } from "../../components/Icons";
import CakesTab from "./CakesTab";
import CategoriesTab from "./CategoriesTab";
import ShopTab from "./ShopTab";
import QrTab from "./QrTab";
import StatsTab from "./StatsTab";
import BillingTab from "./BillingTab";

type Tab = "cakes" | "categories" | "shop" | "qr" | "stats" | "billing";
const TABS: { id: Tab; label: string; icon: ReactNode }[] = [
  { id: "cakes", label: "Cakes", icon: <CakeIcon size={22} /> },
  { id: "categories", label: "Categories", icon: <ListIcon size={22} /> },
  { id: "shop", label: "Shop", icon: <StoreIcon size={22} /> },
  { id: "qr", label: "QR code", icon: <QrIcon size={22} /> },
  { id: "stats", label: "Stats", icon: <ChartIcon size={22} /> },
  { id: "billing", label: "Billing", icon: <CardIcon size={22} /> },
];

export interface StoreProps { store: Store; reloadStore: () => Promise<void> }

export default function AdminApp() {
  const session = useSession();
  useEffect(() => { document.title = `Store admin | ${PORTAL_NAME}`; }, []);
  if (session === undefined) return <div className="spinner" role="status" aria-label="Loading" />;
  if (!session) return <Login title="Store admin login" />;
  return <AdminShell identity={session.user.email || (session.user.phone ? "+" + session.user.phone : "")} />;
}

function AdminShell({ identity }: { identity: string }) {
  const [stores, setStores] = useState<Store[] | null>(null);
  const [storeId, setStoreId] = useState<string | null>(() => { try { return localStorage.getItem("admin:store"); } catch { return null; } });
  const [err, setErr] = useState<string | null>(null);
  const [tab, setTab] = useState<Tab>(() => (location.hash.slice(1) as Tab) || "cakes");

  const load = useCallback(async () => {
    try {
      const { error: claimErr } = await supabase.rpc("claim_store");
      if (claimErr) throw claimErr;
      const { data, error } = await supabase.from("stores").select("*, effective_status").order("name");
      if (error) throw error;
      setStores(data as Store[]);
    } catch (e) {
      setErr(errMsg(e));
    }
  }, []);

  useEffect(() => { void load(); }, [load]);
  useEffect(() => { history.replaceState(null, "", `#${tab}`); }, [tab]);

  if (err) return <Centered><p className="banner err">{err}</p><button className="btn" onClick={() => location.reload()}>Retry</button></Centered>;
  if (!stores) return <div className="spinner" role="status" aria-label="Loading" />;
  if (stores.length === 0)
    return (
      <Centered>
        <h1 style={{ fontSize: 22 }}>No store linked</h1>
        <p className="muted">No shop is registered for <strong>{identity}</strong>. Ask the {PORTAL_NAME} team to add your shop with this mobile number or email.</p>
        <button className="btn" onClick={() => supabase.auth.signOut()}>Log out</button>
      </Centered>
    );

  const store = stores.find((s) => s.id === storeId) ?? stores[0];
  const selectStore = (id: string) => {
    setStoreId(id);
    try { localStorage.setItem("admin:store", id); } catch { /* ignore */ }
  };

  const props: StoreProps = { store, reloadStore: load };

  return (
    <>
      <header className="topbar">
        <div className="container">
          <span style={{ color: "var(--accent)" }}><CakeIcon size={24} /></span>
          {stores.length > 1 ? (
            <select className="input" style={{ maxWidth: 260 }} aria-label="Choose branch" value={store.id} onChange={(e) => selectStore(e.target.value)}>
              {stores.map((s) => <option key={s.id} value={s.id}>{s.name}{s.branch ? ` – ${s.branch}` : ""}</option>)}
            </select>
          ) : (
            <span className="title">{store.name}{store.branch ? ` – ${store.branch}` : ""}</span>
          )}
          <span className="spacer" />
          <a className="btn sm" href={storeUrl(store.slug)} target="_blank" rel="noopener noreferrer">View menu</a>
          <button className="btn sm ghost" onClick={() => supabase.auth.signOut()}>Log out</button>
        </div>
        <div className="container desktop-tabs">
          <div className="tabs" role="tablist">
            {TABS.map((t) => <button key={t.id} role="tab" aria-selected={tab === t.id} onClick={() => setTab(t.id)}>{t.label}</button>)}
          </div>
        </div>
      </header>

      <main className="container admin-main stack">
        <RenewBanner store={store} onRenew={() => setTab("billing")} />
        {tab === "cakes" && <CakesTab {...props} />}
        {tab === "categories" && <CategoriesTab {...props} />}
        {tab === "shop" && <ShopTab {...props} />}
        {tab === "qr" && <QrTab {...props} />}
        {tab === "stats" && <StatsTab {...props} />}
        {tab === "billing" && <BillingTab {...props} />}
      </main>

      <nav className="bottom-nav" role="tablist" aria-label="Admin sections">
        {TABS.map((t) => (
          <button key={t.id} role="tab" aria-selected={tab === t.id} onClick={() => { setTab(t.id); scrollTo(0, 0); }}>
            {t.icon}<span>{t.label}</span>
          </button>
        ))}
      </nav>
    </>
  );
}

function Centered({ children }: { children: ReactNode }) {
  return <main className="auth-wrap"><div className="card auth-card stack">{children}</div></main>;
}

function RenewBanner({ store, onRenew }: { store: Store; onRenew: () => void }) {
  const status = store.effective_status;
  const until = new Date(store.paid_until).getTime();
  const daysLeft = Math.ceil((until - Date.now()) / 86400000);
  const offlineOn = new Date(until + GRACE_DAYS * 86400000);

  if (status === "suspended")
    return <div className="banner err" role="alert">Your store is suspended and the menu is offline. Please contact {PORTAL_NAME} support.</div>;
  if (status === "expired") {
    const offline = Date.now() > offlineOn.getTime();
    return (
      <div className="banner err row wrap" role="alert">
        <span style={{ flex: 1 }}>
          {offline ? "Your subscription has expired and your menu is offline." : `Your subscription expired. The menu goes offline on ${formatShortDate(offlineOn.toISOString())}.`}
        </span>
        <button className="btn primary sm" onClick={onRenew}>Renew now</button>
      </div>
    );
  }
  if (daysLeft <= 3)
    return (
      <div className="banner warn row wrap">
        <span style={{ flex: 1 }}>{status === "trial" ? "Free trial" : "Subscription"} ends in {Math.max(daysLeft, 0)} day{daysLeft === 1 ? "" : "s"} ({formatShortDate(store.paid_until)}).</span>
        <button className="btn primary sm" onClick={onRenew}>{status === "trial" ? "Choose a plan" : "Renew"}</button>
      </div>
    );
  if (status === "trial")
    return <div className="banner info small">Free trial until {formatShortDate(store.paid_until)}. <button className="btn ghost sm" onClick={onRenew}>See plans</button></div>;
  return null;
}
