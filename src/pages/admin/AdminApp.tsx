import { useCallback, useEffect, useState, type ReactNode } from "react";
import { Cake as CakeIcon, CakeSlice, CreditCard, ExternalLink, LayoutDashboard, ListOrdered, LogOut, QrCode, Store as StoreIcon, AlertTriangle, Clock, ShieldCheck } from "lucide-react";
import Login from "../../components/Login";
import Brand from "../../components/Brand";
import EmptyState from "../../components/EmptyState";
import { FeedbackProvider } from "../../components/Feedback";
import { useSession } from "../../lib/useSession";
import { errMsg, supabase } from "../../lib/supabase";
import type { Store } from "../../lib/types";
import { GRACE_DAYS, PORTAL_NAME, storeUrl } from "../../config";
import { formatShortDate } from "../../lib/format";
import DashboardTab from "./DashboardTab";
import CakesTab from "./CakesTab";
import AlbumTab from "./AlbumTab";
import RegularTab from "./RegularTab";
import CategoriesTab from "./CategoriesTab";
import ShopTab from "./ShopTab";
import QrTab from "./QrTab";
import BillingTab from "./BillingTab";

export type Tab = "home" | "cakes" | "regular" | "categories" | "shop" | "qr" | "billing";
const TABS: { id: Tab; label: string; short: string; icon: typeof CakeSlice }[] = [
  { id: "home", label: "Dashboard", short: "Home", icon: LayoutDashboard },
  { id: "cakes", label: "Cakes", short: "Cakes", icon: CakeSlice },
  { id: "regular", label: "Regular cakes", short: "Regular", icon: CakeIcon },
  { id: "categories", label: "Categories", short: "Categories", icon: ListOrdered },
  { id: "shop", label: "Shop details", short: "Shop", icon: StoreIcon },
  { id: "qr", label: "QR code", short: "QR", icon: QrCode },
  { id: "billing", label: "Plan & billing", short: "Billing", icon: CreditCard },
];

export interface StoreProps { store: Store; reloadStore: () => Promise<void>; go: (t: Tab) => void }

export default function AdminApp() {
  const session = useSession();
  useEffect(() => { document.title = `Store admin | ${PORTAL_NAME}`; }, []);
  if (session === undefined) return <div className="spinner" role="status" aria-label="Loading" />;
  if (!session) return <Login title="Store login" subtitle="Log in with the email and password you received from the admin." />;
  return <FeedbackProvider><AdminShell identity={session.user.email ?? ""} /></FeedbackProvider>;
}

function AdminShell({ identity }: { identity: string }) {
  const [stores, setStores] = useState<Store[] | null>(null);
  const [storeId, setStoreId] = useState<string | null>(() => { try { return localStorage.getItem("admin:store"); } catch { return null; } });
  const [err, setErr] = useState<string | null>(null);
  const [isSuper, setIsSuper] = useState(false);
  const initial = location.hash.slice(1) as Tab;
  const [tab, setTab] = useState<Tab>(TABS.some((t) => t.id === initial) ? initial : "home");

  const load = useCallback(async () => {
    try {
      const { error: e1 } = await supabase.rpc("my_stores");
      if (e1) throw e1;
      const { data, error } = await supabase.from("stores").select("*, effective_status").order("name");
      if (error) throw error;
      setStores(data as Store[]);
      const { data: sa } = await supabase.from("super_admins").select("user_id").limit(1);
      setIsSuper(!!sa?.length);
    } catch (e) {
      setErr(errMsg(e));
    }
  }, []);

  useEffect(() => { void load(); }, [load]);
  useEffect(() => { history.replaceState(history.state, "", `#${tab}`); }, [tab]);

  const go = (t: Tab) => { setTab(t); window.scrollTo({ top: 0 }); };
  const logout = () => supabase.auth.signOut();

  if (err) return <Centered><EmptyState icon={<AlertTriangle size={30} />} title="Something went wrong" text={err} action={<button className="btn primary" onClick={() => location.reload()}>Retry</button>} /></Centered>;
  if (!stores) return <div className="spinner" role="status" aria-label="Loading" />;
  if (stores.length === 0 && isSuper)
    return (
      <Centered>
        <EmptyState icon={<ShieldCheck size={30} />} title="You are the super admin"
          text="Register stores, reset passwords and download QR codes from the Super Admin panel. This page (/admin) is for shop owners."
          action={<div className="stack tight" style={{ width: "100%" }}>
            <a className="btn primary lg block" href="/superadmin"><ShieldCheck size={20} />Open Super Admin panel</a>
            <button className="btn ghost" onClick={logout}><LogOut size={18} />Log out</button>
          </div>} />
      </Centered>
    );
  if (stores.length === 0)
    return (
      <Centered>
        <EmptyState icon={<StoreIcon size={30} />} title="No store linked"
          text={<>The login <strong>{identity}</strong> is not linked to any shop. Please contact the {PORTAL_NAME} team.</>}
          action={<button className="btn" onClick={logout}><LogOut size={18} />Log out</button>} />
      </Centered>
    );

  const store = stores.find((s) => s.id === storeId) ?? stores[0];
  const selectStore = (id: string) => {
    setStoreId(id);
    try { localStorage.setItem("admin:store", id); } catch { /* ignore */ }
  };
  const props: StoreProps = { store, reloadStore: load, go };
  const tabs = TABS.filter((t) => !(t.id === "categories" && store.menu_mode === "album"));
  const storeTitle = `${store.name}${store.branch ? ` – ${store.branch}` : ""}`;

  const switcher = stores.length > 1 ? (
    <select className="input" aria-label="Choose branch" value={store.id} onChange={(e) => selectStore(e.target.value)}>
      {stores.map((s) => <option key={s.id} value={s.id}>{s.name}{s.branch ? ` – ${s.branch}` : ""}</option>)}
    </select>
  ) : null;

  return (
    <div className="app">
      <aside className="sidebar" aria-label="Admin navigation">
        <div style={{ padding: "0 6px 12px" }}><Brand href="/admin" /></div>
        <div className="card" style={{ padding: 12, borderRadius: 16, boxShadow: "none", background: "var(--surface-2)" }}>
          <div className="xs muted bold">Your shop</div>
          {switcher ?? <div className="bold" style={{ lineHeight: 1.3 }}>{storeTitle}</div>}
        </div>
        <nav style={{ display: "grid", gap: 4, marginTop: 8 }}>
          {tabs.map(({ id, label, icon: Icon }) => (
            <button key={id} className="side-link" aria-current={tab === id ? "page" : undefined} onClick={() => go(id)}><Icon size={20} />{id === "cakes" && store.menu_mode === "album" ? "Cake album" : label}</button>
          ))}
        </nav>
        <span className="spacer" />
        <a className="side-link" href={storeUrl(store.slug)} target="_blank" rel="noopener noreferrer"><ExternalLink size={20} />View my menu</a>
        <button className="side-link" onClick={logout}><LogOut size={20} />Log out</button>
      </aside>

      <div>
        <header className="mobile-top">
          <div className="container">
            {switcher ? <div style={{ flex: 1 }}>{switcher}</div> : <span className="title">{storeTitle}</span>}
            <a className="btn icon-btn ghost" href={storeUrl(store.slug)} target="_blank" rel="noopener noreferrer" aria-label="View my menu"><ExternalLink size={20} /></a>
            <button className="btn icon-btn ghost" onClick={logout} aria-label="Log out"><LogOut size={20} /></button>
          </div>
        </header>

        <main className="app-main">
          <div className="container stack loose">
            <RenewBanner store={store} onRenew={() => go("billing")} />
            {tab === "home" && <DashboardTab {...props} />}
            {tab === "cakes" && (store.menu_mode === "album" ? <AlbumTab {...props} /> : <CakesTab {...props} />)}
            {tab === "regular" && <RegularTab {...props} />}
            {tab === "categories" && <CategoriesTab {...props} />}
            {tab === "shop" && <ShopTab {...props} />}
            {tab === "qr" && <QrTab {...props} />}
            {tab === "billing" && <BillingTab {...props} />}
          </div>
        </main>
      </div>

      <nav className="bottom-nav" aria-label="Admin sections">
        {tabs.map(({ id, short, icon: Icon }) => (
          <button key={id} aria-current={tab === id ? "page" : undefined} onClick={() => go(id)}>
            <Icon size={22} /><span>{id === "cakes" && store.menu_mode === "album" ? "Album" : short}</span>
          </button>
        ))}
      </nav>
    </div>
  );
}

function Centered({ children }: { children: ReactNode }) {
  return <main className="auth-wrap"><div className="card auth-card">{children}</div></main>;
}

function RenewBanner({ store, onRenew }: { store: Store; onRenew: () => void }) {
  const status = store.effective_status;
  const until = new Date(store.paid_until).getTime();
  const daysLeft = Math.ceil((until - Date.now()) / 86400000);
  const offlineOn = new Date(until + GRACE_DAYS * 86400000);

  if (status === "suspended")
    return <div className="banner err" role="alert"><AlertTriangle size={20} /><span>Your store is suspended and the menu is offline. Please contact {PORTAL_NAME} support.</span></div>;
  if (status === "expired") {
    const offline = Date.now() > offlineOn.getTime();
    return (
      <div className="banner err row wrap" role="alert">
        <AlertTriangle size={20} />
        <span style={{ flex: 1 }}>{offline ? "Your subscription has expired and your menu is offline." : `Your subscription expired. The menu goes offline on ${formatShortDate(offlineOn.toISOString())}.`}</span>
        <button className="btn primary sm" onClick={onRenew}>Renew now</button>
      </div>
    );
  }
  if (daysLeft <= 3)
    return (
      <div className="banner warn row wrap">
        <Clock size={20} />
        <span style={{ flex: 1 }}>{status === "trial" ? "Free trial" : "Subscription"} ends in {Math.max(daysLeft, 0)} day{daysLeft === 1 ? "" : "s"} ({formatShortDate(store.paid_until)}).</span>
        <button className="btn primary sm" onClick={onRenew}>{status === "trial" ? "Choose a plan" : "Renew"}</button>
      </div>
    );
  return null;
}
