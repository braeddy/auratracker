// Aritmetica e formattazione dell'aura con BigInt.
// L'aura viaggia SEMPRE come stringa decimale esatta (JSON, database);
// si converte in BigInt solo per fare calcoli o confronti.

/** Limite per una singola aggiunta di aura (di una persona su un post): ±1.000 (dalla 1.4; prima ±10.000). */
export const VOTE_LIMIT = 1_000n;

/** Stringa intera con segno opzionale. Niente decimali, spazi o notazione scientifica. */
const INTEGER_RE = /^[+-]?\d+$/;

/** Converte una stringa intera esatta in BigInt; null se non è un intero valido. */
export function parseAura(value: string, maxDigits = 40): bigint | null {
  if (!INTEGER_RE.test(value)) return null;
  const digits = value.replace(/^[+-]/, "").replace(/^0+(?=\d)/, "");
  if (digits.length > maxDigits) return null;
  return BigInt(value);
}

/** Valida un voto: intero esatto entro ±VOTE_LIMIT. */
export function parseVote(value: string): bigint | null {
  const v = parseAura(value, 13);
  if (v === null || v > VOTE_LIMIT || v < -VOTE_LIMIT) return null;
  return v;
}

/** Media arrotondata all'intero più vicino; i casi .5 si arrotondano lontano dallo zero (2,5→3, −2,5→−3). */
export function roundedAverage(values: readonly bigint[]): bigint {
  if (values.length === 0) throw new Error("Media di un insieme vuoto");
  const n = BigInt(values.length);
  let sum = 0n;
  for (const v of values) sum += v;
  const negative = sum < 0n;
  const abs = negative ? -sum : sum;
  // La divisione BigInt tronca verso zero: lavorando sul valore assoluto
  // floor((2|s| + n) / 2n) = round-half-up di |s|/n, poi si rimette il segno.
  const q = (2n * abs + n) / (2n * n);
  return negative ? -q : q;
}

export interface VoteStats {
  avg: bigint;
  min: bigint;
  max: bigint;
  count: number;
}

export function voteStats(values: readonly bigint[]): VoteStats {
  let min = values[0]!;
  let max = values[0]!;
  for (const v of values) {
    if (v < min) min = v;
    if (v > max) max = v;
  }
  return { avg: roundedAverage(values), min, max, count: values.length };
}

/** Valore approssimato per ordinare (colonna aura_sort REAL). */
export function auraSortKey(value: bigint): number {
  return Number(value);
}

export function compareAura(a: string, b: string): number {
  const x = BigInt(a);
  const y = BigInt(b);
  return x < y ? -1 : x > y ? 1 : 0;
}

// ---------------------------------------------------------------------------
// Input "umano": scorciatoie come 5k, 2,5M, 3mld, 3B, 1.000.000
// ---------------------------------------------------------------------------

const SUFFIXES: Record<string, bigint> = {
  k: 1_000n,
  mila: 1_000n,
  m: 1_000_000n,
  mln: 1_000_000n,
  mio: 1_000_000n,
  milioni: 1_000_000n,
  milione: 1_000_000n,
  b: 1_000_000_000n,
  mld: 1_000_000_000n,
  mrd: 1_000_000_000n,
  miliardi: 1_000_000_000n,
  miliardo: 1_000_000_000n,
  t: 1_000_000_000_000n,
  bln: 1_000_000_000_000n,
};

/**
 * Interpreta l'input dell'utente e restituisce il valore intero esatto, oppure null.
 * Accetta: "1500", "1.500", "+5k", "-2,5M", "3mld", "3B", "1,5 mld", "−200".
 * Il risultato deve essere un intero (es. "1,2345k" è rifiutato).
 */
export function parseShorthand(input: string): bigint | null {
  const s = input.trim().toLowerCase().replace(/\s+/g, "").replace(/[−–]/g, "-");
  const m = /^([+-]?)(\d[\d.,]*)([a-z]*)$/.exec(s);
  if (!m) return null;
  const [, sign, num, suffix] = m as unknown as [string, string, string, string];

  let intPart: string;
  if (suffix) {
    const mult = SUFFIXES[suffix];
    if (!mult) return null;
    // Con un suffisso un solo separatore è il decimale ("2,5M" o "2.5M").
    const parts = num.split(/[.,]/);
    if (parts.length > 2) return null;
    intPart = parts[0]!;
    const fracPart = parts[1] ?? "";
    if (!intPart || (parts.length === 2 && !fracPart)) return null;
    const scale = 10n ** BigInt(fracPart.length);
    const scaled = BigInt(intPart + fracPart) * mult;
    if (scaled % scale !== 0n) return null; // non è un intero
    const value = scaled / scale;
    return sign === "-" ? -value : value;
  }

  // Senza suffisso: solo cifre, con punti come separatori delle migliaia (1.000.000).
  if (num.includes(",")) return null;
  if (num.includes(".")) {
    if (!/^\d{1,3}(\.\d{3})+$/.test(num)) return null;
    intPart = num.replaceAll(".", "");
  } else {
    intPart = num;
  }
  if (intPart.length > 40) return null;
  const value = BigInt(intPart);
  return sign === "-" ? -value : value;
}

// ---------------------------------------------------------------------------
// Formattazione in italiano
// ---------------------------------------------------------------------------

const MINUS = "−"; // U+2212, più leggibile del trattino

function groupThousands(digits: string): string {
  return digits.replace(/\B(?=(\d{3})+(?!\d))/g, ".");
}

/** "2.500.000.000", "−340.000.000"; con `signed` anche "+2.500". */
export function formatFull(value: bigint | string, signed = false): string {
  const v = typeof value === "string" ? BigInt(value) : value;
  const abs = v < 0n ? -v : v;
  const sign = v < 0n ? MINUS : signed && v > 0n ? "+" : "";
  return sign + groupThousands(abs.toString());
}

const compactFormatter = new Intl.NumberFormat("it-IT", {
  notation: "compact",
  maximumFractionDigits: 1,
  roundingMode: "trunc",
});

/**
 * Formato compatto italiano tramite Intl.NumberFormat sui BigInt (niente perdita di precisione):
 * 950 → "950", 5000 → "5K", 2_500_000_000 → "2,5 Mld", −340_000_000 → "−340 Mln".
 * Il decimale viene troncato, non arrotondato, per non mostrare mai più aura di quella reale.
 */
export function formatCompact(value: bigint | string, signed = false): string {
  const v = typeof value === "string" ? BigInt(value) : value;
  const abs = v < 0n ? -v : v;
  const sign = v < 0n ? MINUS : signed && v > 0n ? "+" : "";
  return sign + compactFormatter.format(abs);
}
