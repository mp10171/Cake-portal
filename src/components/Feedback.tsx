import { createContext, useCallback, useContext, useEffect, useRef, useState, type ReactNode } from "react";
import { AlertTriangle, CheckCircle2, XCircle } from "lucide-react";

type ToastKind = "ok" | "err";
interface ConfirmOpts { title: string; message?: string; confirmLabel?: string; danger?: boolean }
interface Ctx { toast: (msg: string, kind?: ToastKind) => void; confirm: (o: ConfirmOpts) => Promise<boolean> }

const FeedbackCtx = createContext<Ctx>({ toast: () => undefined, confirm: async () => false });
export const useFeedback = () => useContext(FeedbackCtx);

/** Toasts + accessible confirm dialog for admin areas. */
export function FeedbackProvider({ children }: { children: ReactNode }) {
  const [toasts, setToasts] = useState<{ id: number; msg: string; kind: ToastKind }[]>([]);
  const [dialog, setDialog] = useState<(ConfirmOpts & { resolve: (v: boolean) => void }) | null>(null);
  const idRef = useRef(0);

  const toast = useCallback((msg: string, kind: ToastKind = "ok") => {
    const id = ++idRef.current;
    setToasts((t) => [...t.slice(-2), { id, msg, kind }]);
    setTimeout(() => setToasts((t) => t.filter((x) => x.id !== id)), kind === "err" ? 5000 : 2800);
  }, []);

  const confirm = useCallback((o: ConfirmOpts) => new Promise<boolean>((resolve) => setDialog({ ...o, resolve })), []);

  return (
    <FeedbackCtx.Provider value={{ toast, confirm }}>
      {children}
      <div className="toast-wrap" role="status" aria-live="polite">
        {toasts.map((t) => (
          <div key={t.id} className={`toast ${t.kind}`}>
            {t.kind === "ok" ? <CheckCircle2 size={18} /> : <XCircle size={18} />}<span>{t.msg}</span>
          </div>
        ))}
      </div>
      {dialog && <ConfirmDialog {...dialog} onDone={(v) => { dialog.resolve(v); setDialog(null); }} />}
    </FeedbackCtx.Provider>
  );
}

function ConfirmDialog({ title, message, confirmLabel = "Confirm", danger, onDone }: ConfirmOpts & { onDone: (v: boolean) => void }) {
  const cancelRef = useRef<HTMLButtonElement>(null);
  useEffect(() => {
    const prev = document.activeElement as HTMLElement | null;
    cancelRef.current?.focus();
    const onKey = (e: KeyboardEvent) => { if (e.key === "Escape") onDone(false); };
    document.addEventListener("keydown", onKey);
    return () => { document.removeEventListener("keydown", onKey); prev?.focus?.(); };
  }, [onDone]);
  return (
    <div className="sheet-backdrop center" onClick={(e) => e.target === e.currentTarget && onDone(false)}>
      <div className="sheet dialog" role="alertdialog" aria-modal="true" aria-labelledby="cf-title" aria-describedby="cf-msg">
        {danger && <div className="empty-state" style={{ padding: 0 }}><span className="icon-bubble" style={{ background: "var(--red-soft)", color: "var(--red)", width: 56, height: 56 }}><AlertTriangle /></span></div>}
        <h2 id="cf-title" className="h3 center">{title}</h2>
        {message && <p id="cf-msg" className="muted center">{message}</p>}
        <div className="grid-2" style={{ marginTop: 8 }}>
          <button ref={cancelRef} className="btn" onClick={() => onDone(false)}>Cancel</button>
          <button className={`btn ${danger ? "danger solid" : "primary"}`} onClick={() => onDone(true)}>{confirmLabel}</button>
        </div>
      </div>
    </div>
  );
}
