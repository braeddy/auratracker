// Stagioni dell'aura (dalla 2.27.0): l'anno diviso in 4. Ogni stagione finisce a mezzanotte, ora italiana,
// del 1° gennaio, 1° aprile, 1° luglio e 1° ottobre; alla fine l'aura di tutti riparte da 0 e ognuno riceve
// una fascia (uguale per chiunque guardi; dalla 2.28.0 secondo la posizione tra chi ha giocato) e il bilancio.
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
  /**
   * Percentuale dei giocatori della stagione che arriva a questa fascia o più su (cumulativa: Oro 15 vuol dire
   * «nel primo 15%», Diamante compreso). Per «cursed» è dal fondo: l'ultimo 5%.
   */
  percent: number;
  /** Come si spiega la fascia («primo 5%»). */
  rule: string;
  /** Colore della cornice dell'avatar e della medaglia. */
  color: string;
}

/**
 * Le fasce, dalla migliore. Dalla 2.28.0 sono a percentili e non più a soglie fisse (+1.000, +5.000, +15.000,
 * +40.000, −5.000): con più aura in giro i premi non perdono valore. Si cambiano solo qui.
 */
export const TIERS: TierInfo[] = [
  { tier: "diamond", label: "Diamante", emoji: "💎", percent: 5, rule: "primo 5%", color: "#38bdf8" },
  { tier: "gold", label: "Oro", emoji: "🥇", percent: 15, rule: "primo 15%", color: "#eab308" },
  { tier: "silver", label: "Argento", emoji: "🥈", percent: 30, rule: "primo 30%", color: "#a1a1aa" },
  { tier: "bronze", label: "Bronzo", emoji: "🥉", percent: 50, rule: "prima metà", color: "#c2410c" },
];
export const CURSED_TIER: TierInfo = { tier: "cursed", label: "Maledetto", emoji: "💀", percent: 5, rule: "ultimo 5%", color: "#dc2626" };

/**
 * Quanti posti copre una percentuale su `n` giocatori: per difetto (il 5% di 42 è 2, non 3), ma almeno 1,
 * così anche con pochi giocatori c'è un Diamante.
 */
const places = (n: number, percent: number) => Math.max(1, Math.floor((n * percent) / 100));

/**
 * Le fasce di fine stagione (dalla 2.28.0), dai giocatori con la loro aura finale. Conta la posizione
 * (1 + quanti hanno più aura: chi è a pari merito ha la stessa fascia, la migliore), non l'aura: il Diamante va
 * a chi sta nel primo 5% e così via. Le fasce buone solo con aura sopra 0, il Maledetto solo sotto 0 (l'ultimo 5%
 * dal fondo). Chi non ha fascia non è nella mappa.
 */
export function assignTiers(players: ReadonlyArray<{ id: string; aura: string }>): Map<string, SeasonTier> {
  const out = new Map<string, SeasonTier>();
  const n = players.length;
  if (n === 0) return out;
  const sorted = [...players].sort((a, b) => compareAura(b.aura, a.aura));
  // posizione dall'alto (1 = il migliore) e dal basso (1 = il peggiore), uguali per chi ha la stessa aura
  const fromTop: number[] = [];
  for (let i = 0; i < n; i++) fromTop[i] = i > 0 && compareAura(sorted[i]!.aura, sorted[i - 1]!.aura) === 0 ? fromTop[i - 1]! : i + 1;
  const fromBottom: number[] = [];
  for (let i = n - 1; i >= 0; i--) fromBottom[i] = i < n - 1 && compareAura(sorted[i]!.aura, sorted[i + 1]!.aura) === 0 ? fromBottom[i + 1]! : n - i;
  sorted.forEach((p, i) => {
    const sign = compareAura(p.aura, "0");
    if (sign > 0) {
      const t = TIERS.find((t) => fromTop[i]! <= places(n, t.percent));
      if (t) out.set(p.id, t.tier);
    } else if (sign < 0 && fromBottom[i]! <= places(n, CURSED_TIER.percent)) {
      out.set(p.id, "cursed");
    }
  });
  return out;
}

export function tierInfo(tier: SeasonTier): TierInfo {
  return tier === "cursed" ? CURSED_TIER : TIERS.find((t) => t.tier === tier)!;
}

/** Le fasce con la regola, per spiegarle («💎 primo 5%»). */
export const TIER_LIST: TierInfo[] = [...TIERS, CURSED_TIER];

/** «💎 primo 5%, 🥇 primo 15%, 🥈 primo 30%, 🥉 prima metà» (dalla 2.28.0, per il bilancio senza fascia). */
export const TIER_RULES = TIERS.map((t) => `${t.emoji} ${t.rule}`).join(", ");
