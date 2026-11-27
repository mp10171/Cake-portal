import { StrictMode } from "react";
import { createRoot } from "react-dom/client";
import App from "./App";
import { SUPABASE_URL } from "./config";
import "./styles.css";

// Warm up the API connection as early as possible (slow 3G/4G)
if (SUPABASE_URL) {
  const l = document.createElement("link");
  l.rel = "preconnect";
  l.href = SUPABASE_URL;
  l.crossOrigin = "anonymous";
  document.head.appendChild(l);
}

createRoot(document.getElementById("root")!).render(
  <StrictMode>
    <App />
  </StrictMode>,
);
