export interface DayPoint { day: string; views: number; inquiries: number }

export const dayLabel = (iso: string) => new Date(iso + "T00:00:00").toLocaleDateString("en-IN", { day: "numeric", month: "short" });

/** Single-series bar chart: title names the series (no legend), per-bar tooltip, table view for screen readers. */
export default function BarChart({ title, series, k, unit }: { title: string; series: DayPoint[]; k: "views" | "inquiries"; unit: string }) {
  if (!series.length) return null;
  const max = Math.max(1, ...series.map((d) => d[k]));
  const peak = series.reduce((a, b) => (b[k] > a[k] ? b : a), series[0]);
  return (
    <figure className="card pad" style={{ margin: 0 }}>
      <figcaption className="row between wrap">
        <strong className="h3">{title}</strong>
        {peak[k] > 0 && <span className="small muted">Peak {peak[k]} on {dayLabel(peak.day)}</span>}
      </figcaption>
      <div className="bars" aria-hidden>
        {series.map((d) => (
          <div key={d.day} className={`bar-col${d[k] === 0 ? " zero" : ""}`} tabIndex={0}>
            <div className="bar" style={{ height: `${(d[k] / max) * 100}%` }} />
            <span className="bar-tip">{dayLabel(d.day)}: {d[k]} {unit}</span>
          </div>
        ))}
      </div>
      <div className="bar-axis" aria-hidden><span>{dayLabel(series[0].day)}</span><span>{dayLabel(series[series.length - 1].day)}</span></div>
      <details style={{ marginTop: 6 }}>
        <summary className="small muted" style={{ minHeight: 44, display: "flex", alignItems: "center", cursor: "pointer" }}>Show as table</summary>
        <div className="table-wrap">
          <table className="data"><thead><tr><th>Day</th><th className="num">{unit}</th></tr></thead>
            <tbody>{[...series].reverse().map((d) => <tr key={d.day}><td>{dayLabel(d.day)}</td><td className="num">{d[k]}</td></tr>)}</tbody>
          </table>
        </div>
      </details>
    </figure>
  );
}
