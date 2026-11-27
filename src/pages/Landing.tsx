import { PORTAL_NAME, PLANS } from "../config";
import { CakeIcon, QrIcon, WhatsAppIcon, ChartIcon } from "../components/Icons";

export default function Landing() {
  return (
    <main className="container" style={{ paddingTop: 32, paddingBottom: 48 }}>
      <div className="row" style={{ color: "var(--accent)" }}><CakeIcon size={32} /><strong style={{ fontSize: 22 }}>{PORTAL_NAME}</strong></div>
      <h1 style={{ fontSize: 32, marginTop: 24 }}>QR cake menu & WhatsApp inquiries for your cake shop</h1>
      <p className="muted" style={{ fontSize: 18 }}>કેક શોપ માટે QR મેનુ — ગ્રાહકો સ્કેન કરે, કેક પસંદ કરે અને સીધું WhatsApp પર પૂછે.</p>
      <div className="tiles" style={{ marginTop: 24 }}>
        <div className="card tile"><QrIcon size={24} /><div className="v" style={{ fontSize: 18 }}>QR standee</div><div className="muted small">Print an A5 table card in one tap.</div></div>
        <div className="card tile"><WhatsAppIcon size={24} /><div className="v" style={{ fontSize: 18 }}>WhatsApp orders</div><div className="muted small">Weight, price & message pre-filled.</div></div>
        <div className="card tile"><ChartIcon size={24} /><div className="v" style={{ fontSize: 18 }}>Simple stats</div><div className="muted small">Menu views and inquiries per day.</div></div>
      </div>
      <h2 className="section-title">Plans</h2>
      <div className="plan-grid">
        {Object.entries(PLANS).map(([code, p]) => (
          <div key={code} className="card plan-card">
            <strong>{p.label}</strong>
            <div className="price">{p.price}<span className="muted small"> / {p.per}</span></div>
            <ul>{p.features.map((f) => <li key={f}>{f}</li>)}</ul>
          </div>
        ))}
      </div>
      <p className="muted" style={{ marginTop: 16 }}>14-day free trial. UPI AutoPay and cards via Razorpay.</p>
      <div className="row wrap" style={{ marginTop: 24 }}>
        <a className="btn primary" href="/admin">Store login</a>
        <a className="btn" href="/s/demo-cake-shop">See demo menu</a>
      </div>
    </main>
  );
}
