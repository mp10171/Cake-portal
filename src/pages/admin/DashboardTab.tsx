import { useEffect, useState } from "react";
import { Eye, MessageCircle, CakeSlice, TrendingUp, Plus, QrCode, ExternalLink, Clock, Lock } from "lucide-react";
import type { StoreProps } from "./AdminApp";
import { errMsg, supabase } from "../../lib/supabase";
import BarChart, { type DayPoint } from "../../components/BarChart";
import EmptyState from "../../components/EmptyState";
import { storeUrl } from "../../config";
import { formatShortDate } from "../../lib/format";

interface Stats {
  plan: string;
  days_allowed: number;
  days: number;
  series: DayPoint[];
  top_viewed: { cake_id: string; name: string; views: number }[];
  top_inquired: { name: string; inquiries: number; avg_kg: number | null }[] | null;
}

const RANGES = [7, 30, 90];

export default function DashboardTab({ store, go }: StoreProps) {
  const [days, setDays] = useState(7);
  const [stats, setStats] = useState<Stats | null>(null);
  const [cakeCount, setCakeCount] = useState<number | null>(null);
  const [err, setErr] = useState<string | null>(null);

  useEffect(() => {
    setStats(null);
    supabase.rpc("store_stats", { p_store: store.id, p_days: days }).then(({ data, error }) => {
      if (error) setErr(errMsg(error)); else setStats(data as Stats);
    });
  }, [store.id, days]);

  useEffect(() => {
    supabase.from("cakes").select("id", { count: "exact", head: true }).eq("store_id", store.id).eq("is_visible", true)
      .then(({ count }) => setCakeCount(count ?? 0));
  }, [store.id]);

  const sum = (k: "views" | "inquiries") => stats?.series.reduce((s, d) => s + d[k], 0) ?? 0;
  const today = stats?.series[stats.series.length - 1];
  const views = sum("views"), inq = sum("inquiries");
  const hello = new Date().getHours() < 12 ? "Good morning" : new Date().getHours() < 17 ? "Good afternoon" : "Good evening";

  return (
    <section className="stack loose">
      <div className="page-head">
        <div style={{ flex: 1, minWidth: 0 }}>
          <p className="muted bold">{hello}{store.owner_name ? `, ${store.owner_name}` : ""} 👋</p>
          <h1 className="h1">Dashboard</h1>
        </div>
        <div className="seg" role="group" aria-label="Date range">
          {RANGES.map((r) => (
            <button key={r} aria-pressed={days === r} disabled={!!stats && r > stats.days_allowed} onClick={() => setDays(r)}
              title={stats && r > stats.days_allowed ? "Available on Pro" : undefined}>
              {stats && r > stats.days_allowed && <Lock size={12} style={{ marginRight: 4 }} />}{r}d
            </button>
          ))}
        </div>
      </div>

      {err && <p className="banner err">{err}</p>}

      <div className="tiles">
        <Tile icon={<Eye size={18} />} label={`Menu views · ${days}d`} value={stats ? views : null} />
        <Tile icon={<MessageCircle size={18} />} cls="green" label="Inquiries today" value={today ? today.inquiries : stats ? 0 : null} sub={stats ? `${inq} in ${days} days` : undefined} />
        <Tile icon={<TrendingUp size={18} />} cls="butter" label="Inquiry rate" value={stats ? `${views ? Math.round((inq / views) * 100) : 0}%` : null} sub="views → WhatsApp" />
        <Tile icon={<CakeSlice size={18} />} label="Cakes on menu" value={cakeCount} sub={<button className="btn ghost sm" style={{ padding: 0, minHeight: 0, color: "var(--primary)" }} onClick={() => go("cakes")}>Manage</button>} />
      </div>

      <div className="row wrap">
        <button className="btn primary" onClick={() => go("cakes")}><Plus size={18} />Add cake</button>
        <button className="btn" onClick={() => go("qr")}><QrCode size={18} />Download QR</button>
        <a className="btn" href={storeUrl(store.slug)} target="_blank" rel="noopener noreferrer"><ExternalLink size={18} />View menu</a>
      </div>

      {stats && (
        <div className="grid-2 collapse" style={{ alignItems: "start", gridTemplateColumns: "repeat(auto-fit, minmax(300px, 1fr))" }}>
          <BarChart title="WhatsApp inquiries per day" series={stats.series} k="inquiries" unit="inquiries" />
          <BarChart title="Menu views per day" series={stats.series} k="views" unit="views" />
        </div>
      )}

      <div className="grid-2 collapse" style={{ alignItems: "start", gridTemplateColumns: "repeat(auto-fit, minmax(300px, 1fr))" }}>
        <div className="card pad">
          <h2 className="h3" style={{ marginBottom: 8 }}>Top viewed cakes</h2>
          {!stats ? <div className="skel" style={{ height: 120 }} /> : stats.top_viewed.length === 0 ? (
            <EmptyState icon={<Eye size={26} />} title="No views yet" text="Share your menu link or put the QR standee on your counter." />
          ) : (
            <table className="data"><thead><tr><th>Cake</th><th className="num">Views</th></tr></thead>
              <tbody>{stats.top_viewed.map((t, i) => <tr key={t.cake_id}><td><span className="muted">{i + 1}.</span> {t.name}</td><td className="num">{t.views}</td></tr>)}</tbody>
            </table>
          )}
        </div>
        <div className="card pad">
          <h2 className="h3" style={{ marginBottom: 8 }}>Top inquired cakes</h2>
          {!stats ? <div className="skel" style={{ height: 120 }} /> : !stats.top_inquired ? (
            <EmptyState icon={<Lock size={26} />} title="Pro feature" text="Upgrade to Pro to see which cakes customers ask for most, plus 90-day analytics."
              action={<button className="btn primary sm" onClick={() => go("billing")}>See plans</button>} />
          ) : stats.top_inquired.length === 0 ? (
            <EmptyState icon={<MessageCircle size={26} />} title="No inquiries yet" text="Inquiries appear here when customers tap “Send inquiry on WhatsApp”." />
          ) : (
            <table className="data"><thead><tr><th>Cake</th><th className="num">Inquiries</th><th className="num">Avg kg</th></tr></thead>
              <tbody>{stats.top_inquired.map((t) => <tr key={t.name}><td>{t.name}</td><td className="num">{t.inquiries}</td><td className="num">{t.avg_kg ?? "—"}</td></tr>)}</tbody>
            </table>
          )}
        </div>
      </div>

      <p className="small muted row"><Clock size={16} />{store.effective_status === "trial" ? "Free trial" : "Plan"} valid until {formatShortDate(store.paid_until)}</p>
    </section>
  );
}

function Tile({ icon, label, value, sub, cls = "" }: { icon: React.ReactNode; label: string; value: React.ReactNode | null; sub?: React.ReactNode; cls?: string }) {
  return (
    <div className="card tile">
      <span className="k"><span className={`ic ${cls}`}>{icon}</span>{label}</span>
      {value === null ? <span className="skel" style={{ height: 34, width: 70 }} /> : <span className="v">{value}</span>}
      {sub && <span className="s">{sub}</span>}
    </div>
  );
}
