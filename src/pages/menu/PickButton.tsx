import { Check, Plus } from "lucide-react";

/** Round ➕ / ✓ button on a product tile: one tap adds it to the order list, another tap removes it. */
export default function PickButton({ picked, label, onToggle }: { picked: boolean; label: string; onToggle: () => void }) {
  return (
    <button type="button" className="pick-btn" aria-pressed={picked} aria-label={picked ? `Remove ${label} from order list` : `Add ${label} to order list`}
      onClick={(e) => { e.stopPropagation(); onToggle(); }}>
      {picked ? <Check size={20} strokeWidth={3} /> : <Plus size={20} strokeWidth={3} />}
    </button>
  );
}
