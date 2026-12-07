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
