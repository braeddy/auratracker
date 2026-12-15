/**
 * Notifiche divise per periodo (dalla 2.30.0): la sezione «Attività» le raggruppa per giorno, nel fuso di chi guarda.
 * TypeScript puro: lo usano la webapp e l'app.
 */
export type NotificationPeriod = "Oggi" | "Ieri" | "Questa settimana" | "Prima";

const DAY_MS = 24 * 60 * 60 * 1000;

export function notificationPeriod(createdAt: number, now: number): NotificationPeriod {
  const today = new Date(now);
  today.setHours(0, 0, 0, 0);
  const start = today.getTime();
  if (createdAt >= start) return "Oggi";
  if (createdAt >= start - DAY_MS) return "Ieri";
  if (createdAt >= start - 6 * DAY_MS) return "Questa settimana";
  return "Prima";
}

/** Raggruppa un elenco già in ordine (dal più nuovo) mantenendo l'ordine dei periodi. */
export function groupByPeriod<T extends { createdAt: number }>(items: readonly T[], now: number): Array<{ period: NotificationPeriod; items: T[] }> {
  const groups: Array<{ period: NotificationPeriod; items: T[] }> = [];
  for (const item of items) {
    const period = notificationPeriod(item.createdAt, now);
    const last = groups[groups.length - 1];
    if (last?.period === period) last.items.push(item);
    else groups.push({ period, items: [item] });
  }
  return groups;
}
