import { useState } from "react";
import { Eye, EyeOff, KeyRound, LogIn, Mail, MessageCircle } from "lucide-react";
import { supabase } from "../lib/supabase";
import { SUPPORT_WHATSAPP } from "../config";
import Brand from "./Brand";

/**
 * Email + password only (supabase.auth.signInWithPassword).
 * No sign-up, no mobile OTP, no email OTP / magic link — accounts are created by the super admin.
 */
export default function Login({ title, subtitle }: { title: string; subtitle?: string }) {
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [show, setShow] = useState(false);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    setErr(null);
    const addr = email.trim().toLowerCase();
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(addr)) return setErr("Enter a valid email address.");
    if (!password) return setErr("Enter your password.");
    setBusy(true);
    const { error } = await supabase.auth.signInWithPassword({ email: addr, password });
    setBusy(false);
    if (error) setErr(/invalid/i.test(error.message) ? "Email or password is incorrect." : error.message);
  }

  const forgotHref = SUPPORT_WHATSAPP
    ? `https://wa.me/${SUPPORT_WHATSAPP}?text=${encodeURIComponent(`Hi, I forgot my password for the cake menu admin.${email.trim() ? ` My login email is ${email.trim()}.` : ""}`)}`
    : null;

  return (
    <main className="auth-wrap">
      <form className="card auth-card reveal" onSubmit={submit} noValidate>
        <Brand />
        <div className="stack tight">
          <h1 className="h1">{title}</h1>
          {subtitle && <p className="muted">{subtitle}</p>}
        </div>
        <label className="field"><span>Email</span>
          <div className="input-icon">
            <Mail size={18} />
            <input className="input" type="email" inputMode="email" autoComplete="email" autoCapitalize="none" spellCheck={false} required
                   value={email} onChange={(e) => setEmail(e.target.value)} placeholder="you@example.com" />
          </div>
        </label>
        <label className="field"><span>Password</span>
          <div className="input-affix">
            <span className="affix" aria-hidden><KeyRound size={18} /></span>
            <input className="input" type={show ? "text" : "password"} autoComplete="current-password" required
                   value={password} onChange={(e) => setPassword(e.target.value)} />
            <button type="button" className="btn ghost icon-btn" style={{ borderRadius: 0, height: "auto" }} onClick={() => setShow((s) => !s)} aria-label={show ? "Hide password" : "Show password"}>
              {show ? <EyeOff size={18} /> : <Eye size={18} />}
            </button>
          </div>
        </label>
        {err && <p className="banner err" role="alert">{err}</p>}
        <button type="submit" className="btn primary lg block" disabled={busy}><LogIn size={20} />{busy ? "Logging in…" : "Log in"}</button>
        <p className="small center">
          {forgotHref ? (
            <a href={forgotHref} target="_blank" rel="noopener noreferrer" className="row" style={{ justifyContent: "center", minHeight: 44, fontWeight: 700 }}>
              <MessageCircle size={18} />Forgot password? Contact admin on WhatsApp
            </a>
          ) : <span className="muted">Forgot password? Contact the admin.</span>}
        </p>
      </form>
    </main>
  );
}
