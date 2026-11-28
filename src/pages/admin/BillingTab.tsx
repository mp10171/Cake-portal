import { useEffect, useState } from "react";
import { BadgeCheck, CheckCircle2, CreditCard, Receipt, RefreshCw, ShieldCheck, Zap } from "lucide-react";
import EmptyState from "../../components/EmptyState";
import type { StoreProps } from "./AdminApp";
import { errMsg, invokeFn, supabase } from "../../lib/supabase";
import { PLANS, PORTAL_NAME, RAZORPAY_AUTOPAY, RAZORPAY_KEY_ID, type PlanCode } from "../../config";
import { formatShortDate as fmtDate } from "../../lib/format";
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
  const [busy, setBusy] = useState<string | null>(null);
  const [msg, setMsg] = useState<{ kind: "ok" | "err"; text: string } | null>(null);
  const [plan, setPlan] = useState<PlanCode>(store.plan);

  const loadPayments = () =>
    supabase.from("payments").select("id, amount_paise, status, method, paid_at").eq("store_id", store.id).order("paid_at", { ascending: false }).limit(24)
      .then(({ data }) => setPayments((data as Payment[]) ?? []));

  useEffect(() => { void loadPayments(); }, [store.id]); // eslint-disable-line react-hooks/exhaustive-deps

  /** Razorpay Standard Checkout: create order (server) → modal → verify signature (server) → plan extended. */
  async function payNow(plan: PlanCode) {
    setMsg(null);
    setBusy("pay");
    try {
      const [order] = await Promise.all([
        invokeFn<{ order_id: string; amount: number; currency: string; key_id: string }>("razorpay-create-order", { store_id: store.id, plan }),
        loadCheckout(),
      ]);
      await new Promise<void>((resolve) => {
        let failed = false;
        const rzp = new window.Razorpay!({
          key: RAZORPAY_KEY_ID || order.key_id,
          order_id: order.order_id,
          amount: order.amount,
          currency: order.currency,
          name: PORTAL_NAME,
          description: `${PLANS[plan].label} plan (${PLANS[plan].price}/${PLANS[plan].per}) – ${store.name}`,
          prefill: { email: store.owner_email?.endsWith("@cakeportal.in") ? undefined : store.owner_email ?? undefined, contact: store.owner_phone ? `+${store.owner_phone}` : undefined },
          notes: { store_slug: store.slug, plan },
          theme: { color: "#c92e57" },
          handler: async (r: { razorpay_payment_id: string; razorpay_order_id: string; razorpay_signature: string }) => {
            setBusy("verify");
            try {
              const v = await invokeFn<{ success: boolean; paid_until?: string; error?: string }>("razorpay-verify-payment", {
                razorpay_order_id: r.razorpay_order_id,
                razorpay_payment_id: r.razorpay_payment_id,
                razorpay_signature: r.razorpay_signature,
              });
              if (!v.success) throw new Error(v.error || "Payment verification failed");
              setMsg({ kind: "ok", text: `Payment successful ✓ Your ${PLANS[plan].label} plan is active${v.paid_until ? ` until ${fmtDate(v.paid_until)}` : ""}.` });
              await reloadStore();
              void loadPayments();
            } catch (e) {
              setMsg({ kind: "err", text: `${errMsg(e)} If money was deducted, it will be confirmed automatically within a few minutes or refunded by Razorpay.` });
            } finally {
              resolve();
            }
          },
          modal: { ondismiss: () => { if (!failed) setMsg({ kind: "err", text: "Payment cancelled. You were not charged." }); resolve(); } },
        });
        rzp.on("payment.failed", (r) => {
          const d = (r as { error?: { description?: string; reason?: string } }).error;
          failed = true;
          setMsg({ kind: "err", text: `Payment failed: ${d?.description ?? "please try again"}${d?.reason ? ` (${d.reason.replace(/_/g, " ")})` : ""}` });
        });
        rzp.open();
      });
    } catch (e) {
      setMsg({ kind: "err", text: errMsg(e) });
    } finally {
      setBusy(null);
    }
  }

  async function subscribe(plan: PlanCode) {
    setMsg(null);
    setBusy("autopay");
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

      <h2 className="h3">1. Choose your plan</h2>
      <div className="plan-grid" role="radiogroup" aria-label="Plans">
        {(Object.keys(PLANS) as PlanCode[]).map((code) => {
          const p = PLANS[code];
          const selected = code === plan;
          return (
            <button key={code} type="button" role="radio" aria-checked={selected} onClick={() => setPlan(code)}
              className={`card plan-card${selected ? " featured" : ""}`} style={{ textAlign: "left", cursor: "pointer", font: "inherit", color: "inherit" }}>
              {code === store.plan && <span className="tag butter ribbon"><BadgeCheck size={14} />Your plan</span>}
              <span className="row between"><strong className="h3">{p.label}</strong>{selected && <CheckCircle2 size={22} color="var(--primary)" />}</span>
              <span className="price">{p.price}<small> / {p.per}</small></span>
              <ul>{p.features.map((f) => <li key={f}><CheckCircle2 size={18} />{f}</li>)}</ul>
            </button>
          );
        })}
      </div>

      <h2 className="h3">2. Pay {PLANS[plan].price} for {PLANS[plan].label}</h2>
      {RAZORPAY_KEY_ID ? (
        <div className="card pad-lg stack">
          <div className="row" style={{ gap: 12, alignItems: "flex-start" }}>
            <span className="tile k" style={{ padding: 0 }}><span className="ic green"><Zap size={18} /></span></span>
            <div className="li-main">
              <strong>Pay now — UPI (GPay, PhonePe, Paytm), card, net banking or wallet</strong>
              <span className="small muted">One payment for 1 {PLANS[plan].per}. Your plan is extended instantly after payment{store.paid_until && new Date(store.paid_until) > new Date() ? ` (from ${fmtDate(store.paid_until)})` : ""}.</span>
            </div>
          </div>
          <button className="btn primary lg block" disabled={!!busy || status === "suspended"} onClick={() => payNow(plan)}>
            <CreditCard size={20} />{busy === "pay" ? "Opening payment…" : busy === "verify" ? "Confirming payment…" : `Pay ${PLANS[plan].price} securely`}
          </button>
          <p className="xs muted row" style={{ margin: 0 }}><ShieldCheck size={14} />Secure checkout by Razorpay. We never see your card or UPI PIN.</p>
        </div>
      ) : null}
      {RAZORPAY_KEY_ID && RAZORPAY_AUTOPAY ? (
        <div className="card pad-lg stack">
          <div className="row" style={{ gap: 12, alignItems: "flex-start" }}>
            <span className="tile k" style={{ padding: 0 }}><span className="ic green"><CreditCard size={18} /></span></span>
            <div className="li-main">
              <strong>UPI AutoPay (GPay, PhonePe, Paytm…) or card</strong>
              <span className="small muted">Approve once in your UPI app or with your card. Your plan then renews automatically every {PLANS[plan].per} — no need to pay manually.</span>
            </div>
          </div>
          <ul className="small muted" style={{ margin: 0, paddingLeft: 0, listStyle: "none", display: "grid", gap: 6 }}>
            <li className="row"><RefreshCw size={16} />Renews automatically; your menu never goes offline</li>
            <li className="row"><ShieldCheck size={16} />Secure payment by Razorpay · cancel anytime</li>
            <li className="row"><CheckCircle2 size={16} />Remaining trial/paid days are not lost — billing starts after them</li>
          </ul>
          <button className="btn lg block" disabled={!!busy || status === "suspended"} onClick={() => subscribe(plan)}>
            <RefreshCw size={20} />{busy === "autopay" ? "Opening…" : `Start AutoPay · ${PLANS[plan].price}/${PLANS[plan].per}`}
          </button>
        </div>
      ) : RAZORPAY_KEY_ID ? null : (
        <p className="banner info">Online payment will be available soon. Please contact the {PORTAL_NAME} team to renew your plan.</p>
      )}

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

