import { useEffect, useState } from "react";
import type { StoreProps } from "./AdminApp";
import { errMsg, supabase } from "../../lib/supabase";
import { PLANS, PORTAL_NAME, RAZORPAY_KEY_ID, type PlanCode } from "../../config";
import { formatDateTime, formatINR, formatShortDate } from "../../lib/format";

interface Payment { id: string; amount_paise: number; status: string; method: string | null; paid_at: string }

declare global {
  interface Window { Razorpay?: new (opts: Record<string, unknown>) => { open: () => void; on: (ev: string, cb: (r: unknown) => void) => void } }
}

function loadCheckout(): Promise<void> {
  if (window.Razorpay) return Promise.resolve();
  return new Promise((resolve, reject) => {
    const s = document.createElement("script");
    s.src = "https://checkout.razorpay.com/v1/checkout.js";
    s.onload = () => resolve();
    s.onerror = () => reject(new Error("Could not load Razorpay. Check your internet."));
    document.head.appendChild(s);
  });
}

export default function BillingTab({ store, reloadStore }: StoreProps) {
  const [payments, setPayments] = useState<Payment[]>([]);
  const [busy, setBusy] = useState<PlanCode | null>(null);
  const [msg, setMsg] = useState<{ kind: "ok" | "err"; text: string } | null>(null);

  useEffect(() => {
    supabase.from("payments").select("id, amount_paise, status, method, paid_at").eq("store_id", store.id).order("paid_at", { ascending: false }).limit(24)
      .then(({ data }) => setPayments((data as Payment[]) ?? []));
  }, [store.id]);

  async function subscribe(plan: PlanCode) {
    setMsg(null);
    setBusy(plan);
    try {
      const [{ data, error }] = await Promise.all([
        supabase.functions.invoke("razorpay-create-subscription", { body: { store_id: store.id, plan } }),
        loadCheckout(),
      ]);
      if (error) throw error;
      if (data?.error) throw new Error(data.error);
      const rzp = new window.Razorpay!({
        key: data.key_id || RAZORPAY_KEY_ID,
        subscription_id: data.subscription_id,
        name: PORTAL_NAME,
        description: `${PLANS[plan].label} – ${store.name}`,
        prefill: { email: data.prefill?.email, contact: data.prefill?.contact },
        theme: { color: "#b4235a" },
        handler: () => {
          setMsg({ kind: "ok", text: "Payment received. Your plan will update in a few seconds." });
          setTimeout(() => void reloadStore(), 4000);
          setTimeout(() => void reloadStore(), 12000);
        },
        modal: { ondismiss: () => setBusy(null) },
      });
      rzp.on("payment.failed", (r) => setMsg({ kind: "err", text: (r as { error?: { description?: string } }).error?.description ?? "Payment failed" }));
      rzp.open();
    } catch (e) {
      setMsg({ kind: "err", text: errMsg(e) });
    } finally {
      setBusy(null);
    }
  }

  const status = store.effective_status ?? store.status;

  return (
    <section className="stack">
      <h1 style={{ fontSize: 22 }}>Plan & billing</h1>
      <div className="card pad row wrap">
        <div className="li-main">
          <div className="small muted">Current plan</div>
          <strong>{PLANS[store.plan].label}</strong> <span className={`status ${status}`}>{status}</span>
        </div>
        <div>
          <div className="small muted">{status === "trial" ? "Trial ends" : status === "expired" ? "Expired on" : "Paid until"}</div>
          <strong>{formatShortDate(store.paid_until)}</strong>
        </div>
      </div>
      {msg && <p className={`banner ${msg.kind}`} role="status">{msg.text}</p>}

      <div className="plan-grid">
        {(Object.keys(PLANS) as PlanCode[]).map((code) => {
          const p = PLANS[code];
          const current = code === store.plan && status === "active";
          return (
            <div key={code} className={`card plan-card${code === store.plan ? " current" : ""}`}>
              <strong>{p.label}</strong>
              <div className="price">{p.price}<span className="muted small" style={{ fontWeight: 400 }}> / {p.per}</span></div>
              <ul>{p.features.map((f) => <li key={f}>{f}</li>)}</ul>
              <button className={`btn block ${current ? "" : "primary"}`} disabled={!!busy || status === "suspended"} onClick={() => subscribe(code)}>
                {busy === code ? "Opening…" : current ? "Renew / change card" : "Subscribe"}
              </button>
            </div>
          );
        })}
      </div>
      <p className="small muted" style={{ margin: 0 }}>Pay with UPI AutoPay or card. Billing starts after your remaining trial/paid days. Cancel anytime by contacting support.</p>

      <div className="card pad">
        <h2 style={{ fontSize: 18, marginBottom: 8 }}>Payments</h2>
        {payments.length === 0 ? <p className="muted small">No payments yet.</p> : (
          <div className="table-wrap"><table className="data">
            <thead><tr><th>Date</th><th>Amount</th><th>Method</th><th>Status</th></tr></thead>
            <tbody>{payments.map((p) => (
              <tr key={p.id}><td>{formatDateTime(p.paid_at)}</td><td>{formatINR(p.amount_paise / 100)}</td><td>{p.method ?? "—"}</td><td>{p.status}</td></tr>
            ))}</tbody>
          </table></div>
        )}
      </div>
    </section>
  );
}
