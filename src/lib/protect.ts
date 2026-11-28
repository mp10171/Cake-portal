import { useEffect } from "react";
import type { PublicStore } from "./types";

/** Text burned into photos and shown over them: "Shop name · Branch". Undefined when the shop turned protection off. */
export function watermarkFor(store: Pick<PublicStore, "name" | "branch" | "protect_photos">): string | undefined {
  if (store.protect_photos === false) return undefined;
  return store.branch ? `${store.name} · ${store.branch}` : store.name;
}

/** Repeating diagonal watermark as a CSS background (SVG data URL). */
export function watermarkCss(text: string): string {
  const t = text.replace(/[<>&"]/g, "");
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="260" height="150"><text x="130" y="80" text-anchor="middle" transform="rotate(-28 130 75)" font-family="Arial, Helvetica, sans-serif" font-weight="700" font-size="15" fill="rgba(255,255,255,0.5)" stroke="rgba(0,0,0,0.18)" stroke-width="0.6">${t}</text></svg>`;
  return `url("data:image/svg+xml;utf8,${encodeURIComponent(svg)}")`;
}

/**
 * Deters copying of cake photos on the customer menu. A web page cannot block OS screenshots;
 * this blocks save/drag/print, blurs photos when the page is hidden or PrintScreen is pressed,
 * and shows a watermark layer over every photo.
 */
export function usePhotoProtection(enabled: boolean, text: string): void {
  useEffect(() => {
    if (!enabled) return;
    const root = document.documentElement;
    root.classList.add("protect");
    root.style.setProperty("--wm", watermarkCss(text));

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
    const onBlur = () => root.classList.add("shield");
    const onFocus = () => setTimeout(() => root.classList.remove("shield"), 300);

    document.addEventListener("contextmenu", onContext);
    document.addEventListener("dragstart", onDrag);
    document.addEventListener("keydown", onKey);
    document.addEventListener("keyup", onKey);
    document.addEventListener("visibilitychange", onVis);
    window.addEventListener("blur", onBlur);
    window.addEventListener("focus", onFocus);
    return () => {
      root.classList.remove("protect", "shield");
      root.style.removeProperty("--wm");
      clearTimeout(t);
      document.removeEventListener("contextmenu", onContext);
      document.removeEventListener("dragstart", onDrag);
      document.removeEventListener("keydown", onKey);
      document.removeEventListener("keyup", onKey);
      document.removeEventListener("visibilitychange", onVis);
      window.removeEventListener("blur", onBlur);
      window.removeEventListener("focus", onFocus);
    };
  }, [enabled, text]);
}
