import { useEffect } from "react";
import type { PublicStore } from "./types";

/** Text burned into photos and shown over them: "Shop name · Branch". Undefined when the shop turned the watermark off. */
export function watermarkFor(store: Pick<PublicStore, "name" | "branch" | "watermark_photos">): string | undefined {
  if (store.watermark_photos === false) return undefined;
  return store.branch ? `${store.name} · ${store.branch}` : store.name;
}

/** Repeating diagonal watermark as a CSS background (SVG data URL). */
export function watermarkCss(text: string): string {
  const t = text.replace(/[<>&"]/g, "");
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="320" height="190"><text x="160" y="100" text-anchor="middle" transform="rotate(-28 160 95)" font-family="Arial, Helvetica, sans-serif" font-weight="700" font-size="15" fill="rgba(255,255,255,0.32)" stroke="rgba(0,0,0,0.08)" stroke-width="0.5">${t}</text></svg>`;
  return `url("data:image/svg+xml;utf8,${encodeURIComponent(svg)}")`;
}

/**
 * Deters copying of cake photos on the customer menu without bothering customers: photos stay clear.
 * Blocks save-image / drag / print, shows a light watermark layer, and blurs photos only when the page
 * is hidden (app switcher preview) or PrintScreen is pressed on a computer.
 */
export function usePhotoProtection(enabled: boolean, text: string | undefined): void {
  useEffect(() => {
    if (!enabled) return;
    const root = document.documentElement;
    root.classList.add("protect");
    root.style.setProperty("--wm", text ? watermarkCss(text) : "none");

    let t: ReturnType<typeof setTimeout> | undefined;
    const shield = (ms = 1500) => {
      root.classList.add("shield");
      clearTimeout(t);
      t = setTimeout(() => root.classList.remove("shield"), ms);
    };
    const isPhoto = (el: EventTarget | null) => el instanceof Element && !!el.closest(".cake-photo, .album-tile, .gallery, .folder-cover, .fav-card, .photo-tile");
    const onContext = (e: MouseEvent) => { if (isPhoto(e.target)) e.preventDefault(); };
    const onDrag = (e: DragEvent) => { if (e.target instanceof HTMLImageElement) e.preventDefault(); };
    const onKey = (e: KeyboardEvent) => {
      const k = e.key.toLowerCase();
      if (k === "printscreen") { shield(2500); navigator.clipboard?.writeText("").catch(() => undefined); }
      if ((e.ctrlKey || e.metaKey) && (k === "s" || k === "p")) { e.preventDefault(); shield(); }
      if (e.metaKey && e.shiftKey && ["3", "4", "5"].includes(k)) shield(2500); // macOS screenshot shortcuts
    };
    const onVis = () => { if (document.hidden) root.classList.add("shield"); else setTimeout(() => root.classList.remove("shield"), 400); };

    document.addEventListener("contextmenu", onContext);
    document.addEventListener("dragstart", onDrag);
    document.addEventListener("keydown", onKey);
    document.addEventListener("keyup", onKey);
    document.addEventListener("visibilitychange", onVis);
    return () => {
      root.classList.remove("protect", "shield");
      root.style.removeProperty("--wm");
      clearTimeout(t);
      document.removeEventListener("contextmenu", onContext);
      document.removeEventListener("dragstart", onDrag);
      document.removeEventListener("keydown", onKey);
      document.removeEventListener("keyup", onKey);
      document.removeEventListener("visibilitychange", onVis);
    };
  }, [enabled, text]);
}
