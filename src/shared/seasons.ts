// Stagioni dell'aura (dalla 2.27.0): l'anno diviso in 4. Ogni stagione finisce a mezzanotte, ora italiana,
// del 1° gennaio, 1° aprile, 1° luglio e 1° ottobre; alla fine l'aura di tutti riparte da 0 e ognuno riceve
// una fascia (uguale per chiunque guardi) e il bilancio della stagione.
// TypeScript puro: lo usano worker, webapp e app mobile (niente Intl con fusi orari, che Hermes non ha sempre).

import { compareAura } from "./aura";

export type SeasonQuarter = 1 | 2 | 3 | 4;

/** Una stagione: anno e trimestre (1 = gennaio–marzo). */
export interface SeasonKey {
  year: number;
  quarter: SeasonQuarter;
}

const NAMES: Record<SeasonQuarter, string> = { 1: "Inverno", 2: "Primavera", 3: "Estate", 4: "Autunno" };
const EMOJI: Record<SeasonQuarter, string> = { 1: "❄️", 2: "🌸", 3: "☀️", 4: "🍂" };

/** «2026-4» ↔ { year: 2026, quarter: 4 } (colonna aura_seasons.quarter). */
export const seasonKeyString = (k: SeasonKey) => `${k.year}-${k.quarter}`;

export function parseSeasonKey(s: string | null | undefined): SeasonKey | null {
  const m = /^(\d{4})-([1-4])$/.exec(s ?? "");
  return m ? { year: Number(m[1]), quarter: Number(m[2]) as SeasonQuarter } : null;
}

/** «Autunno 2026». */
export const seasonName = (k: SeasonKey) => `${NAMES[k.quarter]} ${k.year}`;
export const seasonEmoji = (k: SeasonKey) => EMOJI[k.quarter];

/**
 * Mezzanotte italiana del primo giorno del trimestre, in millisecondi.
 * Il 1° gennaio l'Italia è all'ora solare (UTC+1); il 1° aprile, luglio e ottobre all'ora legale (UTC+2):
 * l'ora legale va dall'ultima domenica di marzo all'ultima di ottobre, quindi è così ogni anno.
 */
export function quarterStart(k: SeasonKey): number {
  const offsetHours = k.quarter === 1 ? 1 : 2;
  return Date.UTC(k.year, (k.quarter - 1) * 3, 1) - offsetHours * 60 * 60 * 1000;
}

export function nextSeason(k: SeasonKey): SeasonKey {
  return k.quarter === 4 ? { year: k.year + 1, quarter: 1 } : { year: k.year, quarter: (k.quarter + 1) as SeasonQuarter };
}

/** Quando finisce la stagione: l'inizio della successiva. */
export const seasonEnd = (k: SeasonKey) => quarterStart(nextSeason(k));

/** La stagione che contiene l'istante `t`. */
export function seasonAt(t: number): SeasonKey {
  const year = new Date(t + 2 * 60 * 60 * 1000).getUTCFullYear(); // l'Italia è al massimo 2 ore avanti
  for (const y of [year + 1, year, year - 1]) {
    for (const q of [4, 3, 2, 1] as SeasonQuarter[]) {
      if (t >= quarterStart({ year: y, quarter: q })) return { year: y, quarter: q };
    }
  }
  return { year: year - 1, quarter: 1 };
}

const DAY = 24 * 60 * 60 * 1000;
/** L'ultima settimana della stagione è la «Settimana finale». */
export const FINAL_WEEK_MS = 7 * DAY;

/** Giorni interi che mancano alla fine (arrotondati per eccesso: «manca 1 giorno» fino all'ultimo). */
export const daysLeft = (endsAt: number, now: number) => Math.max(0, Math.ceil((endsAt - now) / DAY));

/** «Finisce tra 3 giorni», «Finisce domani», «Finisce oggi». */
export function endsInLabel(endsAt: number, now: number): string {
  const ms = endsAt - now;
  if (ms <= 0) return "Finita";
  const hours = Math.ceil(ms / (60 * 60 * 1000));
  if (hours <= 24) return hours <= 1 ? "Finisce tra meno di un'ora" : `Finisce tra ${hours} ore`;
  const d = daysLeft(endsAt, now);
  return d === 1 ? "Finisce domani" : `Finisce tra ${d} giorni`;
}

// ── Fasce ────────────────────────────────────────────────────────────────────────────────────────────

export type SeasonTier = "diamond" | "gold" | "silver" | "bronze" | "cursed";

export interface TierInfo {
  tier: SeasonTier;
  label: string;
  emoji: string;
  /** Aura minima della fascia (per «cursed»: massima, la fascia va da qui in giù). */
  threshold: string;
  /** Colore della cornice dell'avatar e della medaglia. */
  color: string;
}

/**
 * Le fasce, dalla migliore. Soglie scelte a dicembre 2026 guardando la produzione (in 12 giorni il primo era
 * a +26.000, il quinto a +3.000, l'ultimo a −3.350): si cambiano solo qui.
 */
export const TIERS: TierInfo[] = [
  { tier: "diamond", label: "Diamante", emoji: "💎", threshold: "40000", color: "#38bdf8" },
  { tier: "gold", label: "Oro", emoji: "🥇", threshold: "15000", color: "#eab308" },
  { tier: "silver", label: "Argento", emoji: "🥈", threshold: "5000", color: "#a1a1aa" },
  { tier: "bronze", label: "Bronzo", emoji: "🥉", threshold: "1000", color: "#c2410c" },
];
export const CURSED_TIER: TierInfo = { tier: "cursed", label: "Maledetto", emoji: "💀", threshold: "-5000", color: "#dc2626" };

/** La fascia di chi chiude la stagione con `aura`; null se sta in mezzo (nessun premio). */
export function tierFor(aura: string): SeasonTier | null {
  for (const t of TIERS) if (compareAura(aura, t.threshold) >= 0) return t.tier;
  if (compareAura(aura, CURSED_TIER.threshold) <= 0) return "cursed";
  return null;
}

export function tierInfo(tier: SeasonTier): TierInfo {
  return tier === "cursed" ? CURSED_TIER : TIERS.find((t) => t.tier === tier)!;
}

/** Le fasce con le soglie, per spiegarle («💎 Diamante da +40.000»). */
export const TIER_LIST: TierInfo[] = [...TIERS, CURSED_TIER];
