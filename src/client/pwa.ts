import { Workbox } from "workbox-window";

/** Registra il service worker solo in produzione (in sviluppo darebbe cache fastidiose). */
export function registerServiceWorker() {
  if (!import.meta.env.PROD || !("serviceWorker" in navigator)) return;
  const wb = new Workbox("/sw.js");
  // Nuova versione attivata: ricarichiamo subito se l'app non è in vista, altrimenti appena la si lascia.
  wb.addEventListener("controlling", () => {
    if (document.visibilityState === "hidden") window.location.reload();
    else document.addEventListener("visibilitychange", () => window.location.reload(), { once: true });
  });
  void wb.register();

  // Le app aggiunte alla Home (soprattutto su iPhone) si riaprono senza ricaricare la pagina:
  // il controllo degli aggiornamenti va chiesto a mano quando si torna nell'app e ogni 30 minuti.
  const check = () => void wb.update().catch(() => {});
  document.addEventListener("visibilitychange", () => document.visibilityState === "visible" && check());
  setInterval(check, 30 * 60_000);
}

export function isStandalone() {
  return window.matchMedia("(display-mode: standalone)").matches || (navigator as Navigator & { standalone?: boolean }).standalone === true;
}

export function isIOS() {
  const ua = navigator.userAgent;
  return /iPad|iPhone|iPod/.test(ua) || (ua.includes("Macintosh") && navigator.maxTouchPoints > 1);
}
