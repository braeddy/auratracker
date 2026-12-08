/**
 * Divide la classifica tra amici in tre parti, senza ripetere nessuno (dalla 2.17.0):
 * il podio (i primi 3), chi sta in mezzo e i peggiori (gli ultimi 3, dal peggiore in su).
 * Con meno di 7 persone i peggiori sono quelli che restano dopo il podio.
 */
export function splitLeaderboard<T>(entries: T[]): { podium: T[]; middle: T[]; worst: T[] } {
  const podium = entries.slice(0, 3);
  const rest = entries.slice(3);
  const worstCount = Math.min(3, rest.length);
  const middle = rest.slice(0, rest.length - worstCount);
  const worst = rest.slice(rest.length - worstCount).reverse();
  return { podium, middle, worst };
}
