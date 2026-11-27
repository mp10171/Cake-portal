import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";

// Admin, super admin, QR and PDF code are loaded with dynamic import(),
// so the customer menu only downloads React + the menu itself.
export default defineConfig({
  plugins: [react()],
  build: {
    target: "es2019", // older Android WebView / Chrome
    chunkSizeWarningLimit: 700, // jsPDF chunk, loaded only when a store owner downloads the standee
  },
});
