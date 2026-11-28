import { CakeSlice } from "lucide-react";
import { PORTAL_NAME } from "../config";

export default function Brand({ href = "/", small }: { href?: string; small?: boolean }) {
  return (
    <a className="brand" href={href} aria-label={`${PORTAL_NAME} home`}>
      <span className="brand-mark" style={small ? { width: 34, height: 34, borderRadius: 12 } : undefined}><CakeSlice size={small ? 18 : 22} /></span>
      <span>{PORTAL_NAME}</span>
    </a>
  );
}
