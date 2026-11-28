import type { ReactNode } from "react";

export default function EmptyState({ icon, title, text, action }: { icon: ReactNode; title: string; text?: ReactNode; action?: ReactNode }) {
  return (
    <div className="empty-state">
      <span className="icon-bubble" aria-hidden>{icon}</span>
      <h3 className="h3">{title}</h3>
      {text && <p>{text}</p>}
      {action}
    </div>
  );
}
