import { PORTAL_NAME } from "../config";
import { CakeIcon } from "./Icons";

export default function NotFound({ message }: { message?: string }) {
  return (
    <main className="auth-wrap">
      <div className="center stack">
        <div style={{ color: "var(--accent)", display: "grid", placeItems: "center" }}><CakeIcon size={48} /></div>
        <h1>{message ?? "Page not found"}</h1>
        <p className="muted">Please scan the QR code at the shop again.</p>
        <p className="small muted">{PORTAL_NAME}</p>
      </div>
    </main>
  );
}
