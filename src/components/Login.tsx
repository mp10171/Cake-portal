import { useState } from "react";
import { supabase, errMsg } from "../lib/supabase";
import { digitsOnly } from "../lib/format";
import { PORTAL_NAME } from "../config";
import { CakeIcon } from "./Icons";

type Mode = "phone" | "email";

export default function Login({ title }: { title: string }) {
  const [mode, setMode] = useState<Mode>("phone");
  const [phone, setPhone] = useState("");
  const [email, setEmail] = useState("");
  const [code, setCode] = useState("");
  const [sent, setSent] = useState(false);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);

  const e164 = () => "+91" + digitsOnly(phone).slice(-10);

  async function send(e: React.FormEvent) {
    e.preventDefault();
    setErr(null);
    if (mode === "phone" && digitsOnly(phone).length < 10) return setErr("Enter your 10-digit mobile number");
    if (mode === "email" && !/^\S+@\S+\.\S+$/.test(email)) return setErr("Enter a valid email");
    setBusy(true);
    const { error } = mode === "phone"
      ? await supabase.auth.signInWithOtp({ phone: e164() })
      : await supabase.auth.signInWithOtp({ email: email.trim().toLowerCase(), options: { emailRedirectTo: location.href } });
    setBusy(false);
    if (error) return setErr(errMsg(error));
    setSent(true);
  }

  async function verify(e: React.FormEvent) {
    e.preventDefault();
    setErr(null);
    setBusy(true);
    const { error } = mode === "phone"
      ? await supabase.auth.verifyOtp({ phone: e164(), token: code.trim(), type: "sms" })
      : await supabase.auth.verifyOtp({ email: email.trim().toLowerCase(), token: code.trim(), type: "email" });
    setBusy(false);
    if (error) setErr(errMsg(error));
    // onAuthStateChange in the parent takes over
  }

  return (
    <main className="auth-wrap">
      <div className="card auth-card stack">
        <div className="row" style={{ color: "var(--accent)" }}><CakeIcon size={28} /><strong>{PORTAL_NAME}</strong></div>
        <h1 style={{ fontSize: 24 }}>{title}</h1>

        {!sent ? (
          <form onSubmit={send} className="stack">
            <div className="seg" role="group" aria-label="Login method">
              <button type="button" aria-pressed={mode === "phone"} onClick={() => setMode("phone")}>Mobile OTP</button>
              <button type="button" aria-pressed={mode === "email"} onClick={() => setMode("email")}>Email</button>
            </div>
            {mode === "phone" ? (
              <label className="field"><span>Mobile number</span>
                <div className="row">
                  <span className="btn" aria-hidden style={{ pointerEvents: "none" }}>+91</span>
                  <input className="input" type="tel" inputMode="numeric" autoComplete="tel-national" maxLength={14}
                         value={phone} onChange={(e) => setPhone(e.target.value)} placeholder="98765 43210" required />
                </div>
              </label>
            ) : (
              <label className="field"><span>Email</span>
                <input className="input" type="email" autoComplete="email" value={email} onChange={(e) => setEmail(e.target.value)} required />
              </label>
            )}
            {err && <p className="banner err" role="alert">{err}</p>}
            <button className="btn primary block" disabled={busy}>{busy ? "Sending…" : "Send OTP"}</button>
          </form>
        ) : (
          <form onSubmit={verify} className="stack">
            <p className="muted" style={{ margin: 0 }}>Enter the code sent to {mode === "phone" ? e164() : email}.</p>
            <label className="field"><span>OTP code</span>
              <input className="input otp" inputMode="numeric" autoComplete="one-time-code" maxLength={8}
                     value={code} onChange={(e) => setCode(digitsOnly(e.target.value))} required autoFocus />
            </label>
            {err && <p className="banner err" role="alert">{err}</p>}
            <button className="btn primary block" disabled={busy || code.length < 6}>{busy ? "Checking…" : "Verify & log in"}</button>
            <button type="button" className="btn ghost block" onClick={() => { setSent(false); setCode(""); }}>Change number / email</button>
          </form>
        )}
      </div>
    </main>
  );
}
