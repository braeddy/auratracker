import type { AuraPoint } from "./types";

/**
 * Statistiche «di carattere» della scheda Aura del profilo (dalla 2.33.0), calcolate dallo storico della stagione
 * (`UserProfile.history`): uguali nella webapp e nell'app. Tutto in BigInt; le percentuali sono numeri interi.
 */
export interface AuraCharacter {
  /** Movimenti (variazioni) in tutto, in su e in giù. */
  moves: number;
  ups: number;
  downs: number;
  /** Percentuale di movimenti in su (0–100, arrotondata). */
  positiveShare: number;
  /** Il punto più alto e quello più basso della stagione (null se non è mai andata sopra / sotto lo zero). */
  peak: { total: string; t: number } | null;
  low: { total: string; t: number } | null;
  /** La discesa più grande da un massimo al minimo che lo segue (positiva, "0" se mai scesa). */
  maxDrop: string;
  /** La salita più grande da un minimo al massimo che lo segue (positiva, "0" se mai salita). */
  comeback: string;
  /** Etichetta divertente che riassume l'andamento. */
  label: { emoji: string; title: string; text: string };
}

/** Le variazioni tra un punto e il precedente (la prima è il primo totale). */
export function historyDeltas(points: readonly AuraPoint[]): bigint[] {
  return points.map((p, i) => BigInt(p.total) - (i > 0 ? BigInt(points[i - 1]!.total) : 0n));
}

export function auraCharacter(points: readonly AuraPoint[]): AuraCharacter {
  const deltas = historyDeltas(points).slice(1);
  const ups = deltas.filter((d) => d > 0n).length;
  const downs = deltas.filter((d) => d < 0n).length;
  const moves = ups + downs;

  let peak: { total: bigint; t: number } | null = null;
  let low: { total: bigint; t: number } | null = null;
  let runMax: bigint | null = null;
  let runMin: bigint | null = null;
  let maxDrop = 0n;
  let comeback = 0n;
  for (const p of points) {
    const v = BigInt(p.total);
    if (v > 0n && (!peak || v > peak.total)) peak = { total: v, t: p.t };
    if (v < 0n && (!low || v < low.total)) low = { total: v, t: p.t };
    if (runMax !== null && runMax - v > maxDrop) maxDrop = runMax - v;
    if (runMin !== null && v - runMin > comeback) comeback = v - runMin;
    if (runMax === null || v > runMax) runMax = v;
    if (runMin === null || v < runMin) runMin = v;
  }
  const positiveShare = moves > 0 ? Math.round((ups / moves) * 100) : 0;
  const current = points.length > 0 ? BigInt(points.at(-1)!.total) : 0n;

  return {
    moves,
    ups,
    downs,
    positiveShare,
    peak: peak && { total: peak.total.toString(), t: peak.t },
    low: low && { total: low.total.toString(), t: low.t },
    maxDrop: maxDrop.toString(),
    comeback: comeback.toString(),
    label: characterLabel({ moves, positiveShare, current, peak: peak?.total ?? 0n, low: low?.total ?? 0n, maxDrop, comeback }),
  };
}

/**
 * L'etichetta, in ordine di priorità: la prima regola che vale vince. Testi senza genere (vanno bene per tutti).
 */
function characterLabel(s: { moves: number; positiveShare: number; current: bigint; peak: bigint; low: bigint; maxDrop: bigint; comeback: bigint }) {
  if (s.moves < 5) return { emoji: "🌱", title: "Ai primi passi", text: "Ancora pochi movimenti per giudicare." };
  // rimonta vera: il fondo era almeno un quarto dell'aura di adesso, non un graffio sotto lo zero
  if (s.low < 0n && s.current > 0n && s.comeback > s.maxDrop && -s.low * 4n >= s.current) return { emoji: "🔄", title: "Rimonta epica", text: "Dal fondo fin sopra lo zero." };
  if (s.peak > 0n && s.current === s.peak) return { emoji: "👑", title: "Al top", text: "L'aura è al massimo della stagione." };
  if (s.positiveShare >= 85) return { emoji: "😇", title: "Aura angelica", text: "Quasi solo movimenti in su." };
  if (s.positiveShare <= 35) return { emoji: "🌚", title: "Lato oscuro", text: "Più colpi presi che dati." };
  if (s.peak > 0n && s.maxDrop * 2n >= s.peak) return { emoji: "🎢", title: "Montagne russe", text: "Su e giù senza sosta." };
  return { emoji: "🧘", title: "Aura zen", text: "Un andamento tranquillo e costante." };
}

/**
 * Lo storico da `from` in poi, per il periodo scelto sopra il grafico (7 o 30 giorni). Se prima c'era già
 * dell'aura, il primo punto è il valore di allora all'istante `from`, così la linea parte da lì.
 */
export function historySince(points: readonly AuraPoint[], from: number): AuraPoint[] {
  const i = points.findIndex((p) => p.t >= from);
  if (i === -1) return points.length > 0 ? [{ t: from, total: points.at(-1)!.total }] : [];
  if (i === 0) return [...points];
  return [{ t: from, total: points[i - 1]!.total }, ...points.slice(i)];
}

/** Periodi del grafico. */
export type AuraPeriod = "7" | "30" | "season";
export const AURA_PERIODS: ReadonlyArray<{ value: AuraPeriod; label: string; days: number | null; caption: string }> = [
  { value: "7", label: "7 giorni", days: 7, caption: "negli ultimi 7 giorni" },
  { value: "30", label: "30 giorni", days: 30, caption: "negli ultimi 30 giorni" },
  { value: "season", label: "Stagione", days: null, caption: "in questa stagione" },
];

export function historyForPeriod(points: readonly AuraPoint[], period: AuraPeriod, now: number): AuraPoint[] {
  const days = AURA_PERIODS.find((p) => p.value === period)?.days ?? null;
  return days === null ? [...points] : historySince(points, now - days * 24 * 60 * 60 * 1000);
}

/** Data e ora del punto toccato sul grafico: «12 dic, 21:40» (ora italiana). */
export function formatPointTime(t: number): string {
  const d = new Date(t);
  const fmt = (o: Intl.DateTimeFormatOptions) => {
    try {
      return new Intl.DateTimeFormat("it-IT", { ...o, timeZone: "Europe/Rome" }).format(d);
    } catch {
      return new Intl.DateTimeFormat("it-IT", o).format(d); // motori senza fusi orari: ora del telefono
    }
  };
  return `${fmt({ day: "numeric", month: "short" })}, ${fmt({ hour: "2-digit", minute: "2-digit" })}`;
}

/** Giorno di un record: «21 dicembre». */
export function formatDay(t: number): string {
  try {
    return new Intl.DateTimeFormat("it-IT", { day: "numeric", month: "long", timeZone: "Europe/Rome" }).format(new Date(t));
  } catch {
    return new Intl.DateTimeFormat("it-IT", { day: "numeric", month: "long" }).format(new Date(t));
  }
}
