import { useSyncExternalStore } from "react";

const rtf = new Intl.RelativeTimeFormat("it-IT", { numeric: "auto" });

/** "2 minuti fa", "ieri", "3 giorni fa". */
export function timeAgo(ts: number, now = Date.now()): string {
  const diff = Math.round((ts - now) / 1000);
  const abs = Math.abs(diff);
  if (abs < 45) return "adesso";
  if (abs < 3600) return rtf.format(Math.round(diff / 60), "minute");
  if (abs < 86400) return rtf.format(Math.round(diff / 3600), "hour");
  if (abs < 7 * 86400) return rtf.format(Math.round(diff / 86400), "day");
  return new Date(ts).toLocaleDateString("it-IT", { day: "numeric", month: "short" });
}

/** "12 h 30 min", "4 min", "meno di un minuto". */
export function countdown(ms: number): string {
  if (ms <= 0) return "in chiusura…";
  const m = Math.floor(ms / 60000);
  if (m < 1) return "meno di un minuto";
  const h = Math.floor(m / 60);
  const mm = m % 60;
  return h > 0 ? `${h} h ${mm} min` : `${mm} min`;
}

/*
 * Orologio comune per il «tempo fa» (dalla 2.20.1): un solo intervallo per tutta la pagina, che riparte anche
 * quando la pagina torna visibile (su iPhone gli intervalli si fermano in background) e dopo ogni aggiornamento
 * del feed (`tickNow()`). Prima ogni scheda aveva il suo intervallo da 30 s: aggiornando il feed le schede dei post
 * già visti non si ridisegnavano (i dati uguali restano gli stessi oggetti) e il «tempo fa» restava quello vecchio.
 */
const TICK_MS = 30_000;
let current = Date.now();
const listeners = new Set<() => void>();
let timer: ReturnType<typeof setInterval> | null = null;

/** Rilegge l'ora e ridisegna tutti i «tempo fa». */
export function tickNow() {
  current = Date.now();
  for (const l of listeners) l();
}

const onVisible = () => {
  if (document.visibilityState === "visible") tickNow();
};

function subscribe(listener: () => void) {
  listeners.add(listener);
  if (!timer) {
    timer = setInterval(tickNow, TICK_MS);
    document.addEventListener("visibilitychange", onVisible);
    window.addEventListener("focus", tickNow);
    // chi si iscrive adesso vede l'ora giusta, non quella dell'ultimo giro
    current = Date.now();
  }
  return () => {
    listeners.delete(listener);
    if (listeners.size === 0 && timer) {
      clearInterval(timer);
      timer = null;
      document.removeEventListener("visibilitychange", onVisible);
      window.removeEventListener("focus", tickNow);
    }
  };
}

/** L'ora per countdown e «tempo fa»: si aggiorna ogni 30 s, al ritorno sulla pagina e dopo `tickNow()`. */
export function useNow() {
  return useSyncExternalStore(subscribe, () => current);
}
