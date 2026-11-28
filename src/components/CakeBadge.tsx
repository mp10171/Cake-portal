import { Star, ThumbsUp } from "lucide-react";
import { BADGES, type Badge } from "../lib/flavours";

/** "Best seller" (butter) / "Recommended" (strawberry) label. */
export default function CakeBadge({ badge, featured }: { badge?: Badge | null; featured?: boolean }) {
  if (badge === "bestseller") return <span className="tag butter"><Star size={12} fill="currentColor" />{BADGES.bestseller.label}</span>;
  if (badge === "recommended") return <span className="tag reco"><ThumbsUp size={12} />{BADGES.recommended.label}</span>;
  if (featured) return <span className="tag neutral"><Star size={12} />Featured</span>;
  return null;
}
