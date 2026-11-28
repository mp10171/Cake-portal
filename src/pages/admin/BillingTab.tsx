import { useEffect, useState } from "react";
import { BadgeCheck, CheckCircle2, Receipt } from "lucide-react";
import EmptyState from "../../components/EmptyState";
import type { StoreProps } from "./AdminApp";
import { errMsg, invokeFn, supabase } from "../../lib/supabase";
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
      const [data] = await Promise.all([
        invokeFn<{ subscription_id: string; key_id: string; prefill?: { email?: string; contact?: string } }>("razorpay-create-subscription", { store_id: store.id, plan }),
        loadCheckout(),
      ]);
      const rzp = new window.Razorpay!({
        key: data.key_id || RAZORPAY_KEY_ID,
        subscription_id: data.subscription_id,
        name: PORTAL_NAME,
        description: `${PLANS[plan].label} – ${store.name}`,
        prefill: { email: data.prefill?.email, contact: data.prefill?.contact },
        theme: { color: "#c92e57" },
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
      <div className="page-head"><h1 className="h1">Plan & billing</h1></div>
      <div className="card pad row wrap" style={{ gap: 16 }}>
        <div className="li-main">
          <div className="small muted">Current plan</div>
          <div className="row"><strong className="h3">{PLANS[store.plan].label}</strong><span className={`status ${status}`}>{status}</span></div>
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
            <div key={code} className={`card plan-card${code === store.plan ? " featured" : ""}`}>
              {code === store.plan && <span className="tag butter ribbon"><BadgeCheck size={14} />Your plan</span>}
              <strong className="h3">{p.label}</strong>
              <div className="price">{p.price}<small> / {p.per}</small></div>
              <ul>{p.features.map((f) => <li key={f}><CheckCircle2 size={18} />{f}</li>)}</ul>
              <button className={`btn block ${current ? "" : "primary"}`} disabled={!!busy || status === "suspended"} onClick={() => subscribe(code)}>
                {busy === code ? "Opening…" : current ? "Renew / change card" : "Subscribe"}
              </button>
            </div>
          );
        })}
      </div>
      <p className="small muted">Pay with UPI AutoPay or card. Billing starts after your remaining trial/paid days. Cancel anytime by contacting support.</p>

      <div className="card pad">
        <h2 className="h3" style={{ marginBottom: 8 }}>Payments</h2>
        {payments.length === 0 ? <EmptyState icon={<Receipt size={26} />} title="No payments yet" text="Your Razorpay payments will appear here." /> : (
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
