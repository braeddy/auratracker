import { useEffect, useState } from "react";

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

/** Orologio che si aggiorna ogni `intervalMs` (per countdown e "tempo fa"). */
export function useNow(intervalMs = 30_000) {
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    const t = setInterval(() => setNow(Date.now()), intervalMs);
    return () => clearInterval(t);
  }, [intervalMs]);
  return now;
}
