import { useEffect, useState } from "react";
import type { StoreProps } from "./AdminApp";
import { errMsg, supabase } from "../../lib/supabase";

interface Stats {
  plan: string;
  days_allowed: number;
  days: number;
  series: { day: string; views: number; inquiries: number }[];
  top_viewed: { cake_id: string; name: string; views: number }[];
  top_inquired: { name: string; inquiries: number; avg_kg: number | null }[] | null;
}

const RANGES = [7, 30, 90];
const dayLabel = (iso: string) => new Date(iso + "T00:00:00").toLocaleDateString("en-IN", { day: "numeric", month: "short" });

export default function StatsTab({ store }: StoreProps) {
  const [days, setDays] = useState(7);
  const [stats, setStats] = useState<Stats | null>(null);
  const [err, setErr] = useState<string | null>(null);

  useEffect(() => {
    setStats(null);
    supabase.rpc("store_stats", { p_store: store.id, p_days: days }).then(({ data, error }) => {
      if (error) setErr(errMsg(error));
      else setStats(data as Stats);
    });
  }, [store.id, days]);

  const total = (k: "views" | "inquiries") => stats?.series.reduce((s, d) => s + d[k], 0) ?? 0;
  const views = total("views"), inq = total("inquiries");

  return (
    <section className="stack">
      <div className="row wrap">
        <h1 style={{ fontSize: 22 }}>Stats</h1>
        <span className="spacer" />
        <div className="seg" role="group" aria-label="Date range">
          {RANGES.map((r) => (
            <button key={r} aria-pressed={days === r} disabled={!!stats && r > stats.days_allowed} onClick={() => setDays(r)}>{r} days</button>
          ))}
        </div>
      </div>
      {stats && stats.days_allowed < 30 && <p className="banner info small" style={{ margin: 0 }}>Upgrade to Pro for 30/90-day analytics and top inquired cakes.</p>}
      {err && <p className="banner err">{err}</p>}
      {!stats ? <div className="spinner" role="status" aria-label="Loading" /> : (
        <>
          <div className="tiles">
            <div className="card tile"><div className="k">Menu views</div><div className="v">{views}</div></div>
            <div className="card tile"><div className="k">WhatsApp inquiries</div><div className="v">{inq}</div></div>
            <div className="card tile"><div className="k">Inquiry rate</div><div className="v">{views ? Math.round((inq / views) * 100) : 0}%</div></div>
          </div>
          <BarChart title="WhatsApp inquiries per day" series={stats.series} k="inquiries" unit="inquiries" />
          <BarChart title="Menu views per day" series={stats.series} k="views" unit="views" />

          <div className="card pad">
            <h2 style={{ fontSize: 18, marginBottom: 8 }}>Top viewed cakes</h2>
            {stats.top_viewed.length === 0 ? <p className="muted small">No cake views yet.</p> : (
              <table className="data"><thead><tr><th>Cake</th><th style={{ textAlign: "right" }}>Views</th></tr></thead>
                <tbody>{stats.top_viewed.map((t) => <tr key={t.cake_id}><td>{t.name}</td><td style={{ textAlign: "right" }}>{t.views}</td></tr>)}</tbody>
              </table>
            )}
          </div>
          {stats.top_inquired && (
            <div className="card pad">
              <h2 style={{ fontSize: 18, marginBottom: 8 }}>Top inquired cakes</h2>
              {stats.top_inquired.length === 0 ? <p className="muted small">No inquiries yet.</p> : (
                <table className="data"><thead><tr><th>Cake</th><th style={{ textAlign: "right" }}>Inquiries</th><th style={{ textAlign: "right" }}>Avg kg</th></tr></thead>
                  <tbody>{stats.top_inquired.map((t) => <tr key={t.name}><td>{t.name}</td><td style={{ textAlign: "right" }}>{t.inquiries}</td><td style={{ textAlign: "right" }}>{t.avg_kg ?? "—"}</td></tr>)}</tbody>
                </table>
              )}
            </div>
          )}
        </>
      )}
    </section>
  );
}

/** Single-series bar chart: title names the series (no legend), per-bar tooltip, table view for screen readers. */
function BarChart({ title, series, k, unit }: { title: string; series: Stats["series"]; k: "views" | "inquiries"; unit: string }) {
  const max = Math.max(1, ...series.map((d) => d[k]));
  const peak = series.reduce((a, b) => (b[k] > a[k] ? b : a), series[0]);
  return (
    <figure className="card pad" style={{ margin: 0 }}>
      <figcaption className="row" style={{ marginBottom: 4 }}>
        <strong>{title}</strong><span className="spacer" />
        {peak && peak[k] > 0 && <span className="small muted">Peak {peak[k]} on {dayLabel(peak.day)}</span>}
      </figcaption>
      <div className="bars" aria-hidden>
        {series.map((d) => (
          <div key={d.day} className={`bar-col${d[k] === 0 ? " zero" : ""}`} tabIndex={0}>
            <div className="bar" style={{ height: `${(d[k] / max) * 100}%` }} />
            <span className="bar-tip">{dayLabel(d.day)}: {d[k]} {unit}</span>
          </div>
        ))}
      </div>
      <div className="bar-axis" aria-hidden><span>{dayLabel(series[0].day)}</span><span>max {max}</span><span>{dayLabel(series[series.length - 1].day)}</span></div>
      <details style={{ marginTop: 8 }}>
        <summary className="small muted" style={{ minHeight: 44, display: "flex", alignItems: "center", cursor: "pointer" }}>Show as table</summary>
        <div className="table-wrap">
          <table className="data"><thead><tr><th>Day</th><th style={{ textAlign: "right" }}>{unit}</th></tr></thead>
            <tbody>{[...series].reverse().map((d) => <tr key={d.day}><td>{dayLabel(d.day)}</td><td style={{ textAlign: "right" }}>{d[k]}</td></tr>)}</tbody>
          </table>
        </div>
      </details>
    </figure>
  );
}
