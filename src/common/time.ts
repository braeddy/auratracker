import { useSyncExternalStore } from "react";

/**
 * "adesso", "5 minuti fa", "ieri", "3 giorni fa", poi la data («7 gen»). Comune a webapp e app dalla 2.32.0:
 * scritto a mano perché Intl.RelativeTimeFormat non c'è su tutti i motori JavaScript dei telefoni.
 */
const MONTHS = ["gen", "feb", "mar", "apr", "mag", "giu", "lug", "ago", "set", "ott", "nov", "dic"];

export function timeAgo(ts: number, now = Date.now()): string {
  const s = Math.round((now - ts) / 1000);
  if (s < 45) return "adesso";
  if (s < 3600) {
    const m = Math.max(1, Math.round(s / 60));
    return m === 1 ? "1 minuto fa" : `${m} minuti fa`;
  }
  if (s < 86400) {
    const h = Math.round(s / 3600);
    return h === 1 ? "1 ora fa" : `${h} ore fa`;
  }
  const d = Math.round(s / 86400);
  if (d < 7) return d === 1 ? "ieri" : `${d} giorni fa`;
  const date = new Date(ts);
  return `${date.getDate()} ${MONTHS[date.getMonth()]}`;
}

/*
 * Orologio comune per il «tempo fa» e i conti alla rovescia (webapp 2.20.1, app 0.16.1): un solo intervallo per
 * tutta l'app, che si riallinea quando si torna sulla pagina o nell'app (su iPhone gli intervalli si fermano in
 * background) e dopo ogni aggiornamento del feed (`tickNow()`). Senza, i post già visti (dati uguali, stessi
 * oggetti) non si ridisegnavano e il «tempo fa» restava quello vecchio. Come accorgersi del ritorno in primo piano
 * lo dice la piattaforma con `configureClockResume`.
 */
const TICK_MS = 30_000;
let current = Date.now();
const listeners = new Set<() => void>();
let timer: ReturnType<typeof setInterval> | null = null;
let stopResume: (() => void) | null = null;
let onResume: (cb: () => void) => () => void = () => () => undefined;

/** `fn` chiama `cb` quando l'app torna in primo piano e restituisce come smettere. */
export function configureClockResume(fn: (cb: () => void) => () => void) {
  onResume = fn;
}

/** Rilegge l'ora e ridisegna tutti i «tempo fa». */
export function tickNow() {
  current = Date.now();
  for (const l of listeners) l();
}

function subscribe(listener: () => void) {
  listeners.add(listener);
  if (!timer) {
    timer = setInterval(tickNow, TICK_MS);
    stopResume = onResume(tickNow);
    // chi si iscrive adesso vede l'ora giusta, non quella dell'ultimo giro
    current = Date.now();
  }
  return () => {
    listeners.delete(listener);
    if (listeners.size === 0 && timer) {
      clearInterval(timer);
      timer = null;
      stopResume?.();
      stopResume = null;
    }
  };
}

/** L'ora per «tempo fa» e conti alla rovescia: si aggiorna ogni 30 s, al ritorno in primo piano e dopo `tickNow()`. */
export function useNow() {
  return useSyncExternalStore(subscribe, () => current);
}
