import { useEffect, useRef, type ReactNode } from "react";
import { X } from "lucide-react";

/** Accessible bottom sheet (centered modal on desktop). Android back button and Esc close it. */
export default function Sheet({ onClose, label, children, footer }: { onClose: () => void; label: string; children: ReactNode; footer?: ReactNode }) {
  const ref = useRef<HTMLDivElement>(null);
  const closeRef = useRef(onClose);
  closeRef.current = onClose;

  useEffect(() => {
    const prevFocus = document.activeElement as HTMLElement | null;
    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    history.pushState({ ...(history.state ?? {}), sheet: true }, "");
    let closedByPop = false;
    const onPop = () => { closedByPop = true; closeRef.current(); };
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape" && !document.querySelector('[role="alertdialog"]')) closeRef.current();
      if (e.key === "Tab" && ref.current) {
        const f = ref.current.querySelectorAll<HTMLElement>('button:not([disabled]), [href], input:not([disabled]), select, textarea, [tabindex]:not([tabindex="-1"])');
        if (!f.length) return;
        const first = f[0], last = f[f.length - 1];
        if (e.shiftKey && document.activeElement === first) { e.preventDefault(); last.focus(); }
        else if (!e.shiftKey && document.activeElement === last) { e.preventDefault(); first.focus(); }
      }
    };
    window.addEventListener("popstate", onPop);
    document.addEventListener("keydown", onKey);
    ref.current?.focus({ preventScroll: true });
    return () => {
      window.removeEventListener("popstate", onPop);
      document.removeEventListener("keydown", onKey);
      document.body.style.overflow = prevOverflow;
      if (!closedByPop && history.state?.sheet) history.back();
      prevFocus?.focus?.({ preventScroll: true });
    };
  }, []);

  return (
    <div className="sheet-backdrop" onClick={(e) => { if (e.target === e.currentTarget) onClose(); }}>
      <div className="sheet" role="dialog" aria-modal="true" aria-label={label} ref={ref} tabIndex={-1}>
        <div className="sheet-close">
          <button className="btn icon-btn" onClick={onClose} aria-label="Close"><X size={20} /></button>
        </div>
        {children}
        {footer && <div className="sheet-footer">{footer}</div>}
      </div>
    </div>
  );
}
