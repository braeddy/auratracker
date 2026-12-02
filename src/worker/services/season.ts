/**
 * Inizio della «stagione» corrente: l'ultimo azzeramento dell'aura (migrazione 0010).
 * Storico, record e andamento delle classifiche contano solo i movimenti da qui in poi.
 */
export async function seasonStart(db: D1Database): Promise<number> {
  const row = await db.prepare("SELECT MAX(started_at) AS t FROM aura_seasons").first<{ t: number | null }>();
  return row?.t ?? 0;
}
