import { useSyncExternalStore } from "react";
import { AppState, type NativeEventSubscription } from "react-native";

/**
 * "adesso", "5 minuti fa", "ieri", "3 giorni fa", poi la data: come timeAgo della PWA,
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
 * Orologio comune per il «tempo fa» (dalla 0.16.1): prima l'ora si leggeva solo quando la scheda si ridisegnava, e
 * aggiornando il feed i post già visti (dati uguali, stessi oggetti) non si ridisegnavano: il «tempo fa» restava
 * quello dell'apertura. Ora si aggiorna ogni 30 s, quando l'app torna in primo piano e dopo ogni aggiornamento
 * tirando giù (`tickNow()` in usePullRefresh).
 */
const TICK_MS = 30_000;
let current = Date.now();
const listeners = new Set<() => void>();
let timer: ReturnType<typeof setInterval> | null = null;
let appState: NativeEventSubscription | null = null;

/** Rilegge l'ora e ridisegna tutti i «tempo fa». */
export function tickNow() {
  current = Date.now();
  for (const l of listeners) l();
}

function subscribe(listener: () => void) {
  listeners.add(listener);
  if (!timer) {
    timer = setInterval(tickNow, TICK_MS);
    appState = AppState.addEventListener("change", (s) => {
      if (s === "active") tickNow();
    });
    current = Date.now();
  }
  return () => {
    listeners.delete(listener);
    if (listeners.size === 0 && timer) {
      clearInterval(timer);
      timer = null;
      appState?.remove();
      appState = null;
    }
  };
}

/** L'ora per il «tempo fa»: si aggiorna ogni 30 s, al ritorno nell'app e dopo `tickNow()`. */
export function useNow() {
  return useSyncExternalStore(subscribe, () => current);
}
