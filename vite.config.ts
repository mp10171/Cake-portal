import { defineConfig, loadEnv } from "vite";
import react from "@vitejs/plugin-react";

/** Refuse to build if a Supabase service-role / secret key is exposed through a VITE_ variable. */
function assertNoServiceKey(env: Record<string, string>) {
  for (const [k, v] of Object.entries(env)) {
    if (!k.startsWith("VITE_") || !v) continue;
    let leaked = v.startsWith("sb_secret_");
    const parts = v.split(".");
    if (!leaked && parts.length === 3) {
      try {
        const payload = JSON.parse(Buffer.from(parts[1].replace(/-/g, "+").replace(/_/g, "/"), "base64").toString("utf8"));
        leaked = payload?.role === "service_role";
      } catch { /* not a JWT */ }
    }
    if (leaked) throw new Error(`${k} contains a Supabase service_role/secret key. Never expose it to the frontend — use the anon key.`);
  }
}

// Admin, super admin, QR and PDF code are loaded with dynamic import(),
// so the customer menu only downloads React + the menu itself.
export default defineConfig(({ mode }) => {
  assertNoServiceKey({ ...loadEnv(mode, process.cwd(), "VITE_"), ...Object.fromEntries(Object.entries(process.env).filter(([k]) => k.startsWith("VITE_"))) as Record<string, string> });
  return {
    plugins: [react()],
    build: {
      target: "es2019",
      chunkSizeWarningLimit: 700, // jsPDF chunk, loaded only when a store owner downloads the standee
    },
  };
});
