import { CakeSlice } from "lucide-react";
import { PORTAL_NAME } from "../config";
import EmptyState from "./EmptyState";

export default function NotFound({ message, hint }: { message?: string; hint?: string }) {
  return (
    <main className="auth-wrap">
      <div className="card auth-card">
        <EmptyState icon={<CakeSlice size={32} />} title={message ?? "Page not found"}
          text={hint ?? "Please scan the QR code at the shop again."}
          action={<p className="xs muted">{PORTAL_NAME}</p>} />
      </div>
    </main>
  );
}
