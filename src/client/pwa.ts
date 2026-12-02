import { Workbox } from "workbox-window";

/** Registra il service worker solo in produzione (in sviluppo darebbe cache fastidiose). */
export function registerServiceWorker() {
  if (!import.meta.env.PROD || !("serviceWorker" in navigator)) return;
  const wb = new Workbox("/sw.js");
  // Nuova versione pubblicata: si attiva da sola; ricarichiamo alla prossima navigazione "tranquilla".
  wb.addEventListener("controlling", () => {
    if (document.visibilityState === "hidden") window.location.reload();
    else document.addEventListener("visibilitychange", () => window.location.reload(), { once: true });
  });
  void wb.register();
}

export function isStandalone() {
  return window.matchMedia("(display-mode: standalone)").matches || (navigator as Navigator & { standalone?: boolean }).standalone === true;
}

export function isIOS() {
  const ua = navigator.userAgent;
  return /iPad|iPhone|iPod/.test(ua) || (ua.includes("Macintosh") && navigator.maxTouchPoints > 1);
}
