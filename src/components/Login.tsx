import { useState } from "react";
import { Eye, EyeOff, KeyRound, LogIn, UserRound } from "lucide-react";
import { supabase } from "../lib/supabase";
import { LOGIN_DOMAIN, SUPPORT_WHATSAPP } from "../config";
import Brand from "./Brand";

/** Login ID + password only. Accounts are created by the super admin; there is no sign-up. */
export default function Login({ title, subtitle, idLabel = "Login ID" }: { title: string; subtitle?: string; idLabel?: string }) {
  const [id, setId] = useState("");
  const [password, setPassword] = useState("");
  const [show, setShow] = useState(false);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    setErr(null);
    const raw = id.trim().toLowerCase();
    const email = raw.includes("@") ? raw : `${raw}@${LOGIN_DOMAIN}`;
    setBusy(true);
    const { error } = await supabase.auth.signInWithPassword({ email, password });
    setBusy(false);
    if (error) setErr(/invalid/i.test(error.message) ? "Login ID or password is incorrect." : error.message);
  }

  return (
    <main className="auth-wrap">
      <form className="card auth-card reveal" onSubmit={submit} noValidate>
        <Brand />
        <div className="stack tight">
          <h1 className="h1">{title}</h1>
          {subtitle && <p className="muted">{subtitle}</p>}
        </div>
        <label className="field"><span>{idLabel}</span>
          <div className="input-icon">
            <UserRound size={18} />
            <input className="input" autoComplete="username" autoCapitalize="none" spellCheck={false} required
                   value={id} onChange={(e) => setId(e.target.value)} placeholder={`your-shop@${LOGIN_DOMAIN}`} />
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
        <button className="btn primary lg block" disabled={busy || !id || !password}><LogIn size={20} />{busy ? "Logging in…" : "Log in"}</button>
        <p className="small muted center">
          Forgot your password or need an account?{" "}
          {SUPPORT_WHATSAPP ? <a href={`https://wa.me/${SUPPORT_WHATSAPP}?text=${encodeURIComponent("Hi, I need help logging in to my cake menu admin.")}`} target="_blank" rel="noopener noreferrer">Contact us on WhatsApp</a> : "Contact the portal admin."}
        </p>
      </form>
    </main>
  );
}
