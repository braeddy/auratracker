import { useSyncExternalStore } from "react";

/**
 * iOS 26, app installata senza status bar «black-translucent» (bug WebKit 316008): la pagina viene
 * calcolata più alta della parte visibile e quello che è fissato in basso finisce sotto il bordo dello schermo.
 * Qui si misura di quanto la parte visibile (visualViewport) finisce sopra il fondo della pagina e lo si
 * scrive in --vv-fix su <html>: la capsula in basso (--tabbar-bottom) si alza di quel tanto.
 * Dove tutto è a posto la differenza è 0 e non cambia niente.
 */

export type ViewportInfo = {
  innerHeight: number;
  clientHeight: number;
  vvHeight: number | null;
  vvOffsetTop: number | null;
  screenHeight: number;
  scrollY: number;
  safeTop: number;
  safeBottom: number;
  standalone: boolean;
  fix: number;
};

let probe: HTMLDivElement | null = null;
function safeAreas() {
  if (!probe) {
    probe = document.createElement("div");
    probe.setAttribute("aria-hidden", "true");
    probe.style.cssText =
      "position:fixed;left:0;top:0;width:0;visibility:hidden;pointer-events:none;padding-top:env(safe-area-inset-top);padding-bottom:env(safe-area-inset-bottom)";
    document.body.appendChild(probe);
  }
  const cs = getComputedStyle(probe);
  return { top: parseFloat(cs.paddingTop) || 0, bottom: parseFloat(cs.paddingBottom) || 0 };
}

function measure(): ViewportInfo {
  const vv = window.visualViewport;
  const innerHeight = window.innerHeight;
  // con la tastiera aperta la parte visibile si accorcia di proposito: lì non si corregge niente
  const keyboard = !!vv && innerHeight - vv.height > 150;
  // mentre la pagina rimbalza o si tira giù dalla cima (pull-to-refresh) la parte visibile si sposta per un attimo:
  // non è il bug, quindi si tiene la correzione di prima e la barra resta ferma
  const bouncing = !!vv && (vv.offsetTop < 0 || window.scrollY < 0);
  const gap = bouncing ? (current?.fix ?? 0) : vv && !keyboard ? Math.round(innerHeight - (vv.offsetTop + vv.height)) : 0;
  const sa = safeAreas();
  return {
    innerHeight,
    clientHeight: document.documentElement.clientHeight,
    vvHeight: vv ? Math.round(vv.height) : null,
    vvOffsetTop: vv ? Math.round(vv.offsetTop) : null,
    screenHeight: window.screen.height,
    scrollY: Math.round(window.scrollY),
    safeTop: sa.top,
    safeBottom: sa.bottom,
    standalone: matchMedia("(display-mode: standalone)").matches,
    fix: Math.max(0, gap),
  };
}

let current: ViewportInfo | null = null;
const listeners = new Set<() => void>();
let frame = 0;

function update() {
  frame = 0;
  const next = measure();
  if (current && JSON.stringify(current) === JSON.stringify(next)) return;
  if (!current || current.fix !== next.fix) document.documentElement.style.setProperty("--vv-fix", `${next.fix}px`);
  current = next;
  listeners.forEach((l) => l());
}

function schedule() {
  if (!frame) frame = requestAnimationFrame(update);
}

export function startViewportFix() {
  update();
  window.addEventListener("resize", schedule);
  window.addEventListener("scroll", schedule, { passive: true });
  window.addEventListener("orientationchange", schedule);
  window.visualViewport?.addEventListener("resize", schedule);
  window.visualViewport?.addEventListener("scroll", schedule);
  // iOS a volte sistema le misure qualche istante dopo l'apertura
  setTimeout(schedule, 500);
}

/** Le misure dal vivo, per la riga di diagnostica nelle Impostazioni. */
export function useViewportInfo(): ViewportInfo {
  return useSyncExternalStore(
    (cb) => {
      listeners.add(cb);
      return () => listeners.delete(cb);
    },
    () => current ?? (current = measure()),
  );
}
