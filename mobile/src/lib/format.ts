/**
 * Formato compatto dell'aura, uguale a `formatCompact` di src/shared/aura.ts (che usa Intl.NumberFormat «compact»,
 * non garantito su Hermes): 950 → "950", 5000 → "5K", 2_500_000_000 → "2,5 Mld", −340_000_000 → "−340 Mln".
 * Il decimale viene troncato, mai arrotondato: non si mostra mai più aura di quella reale. Tutto in BigInt.
 */
const MINUS = "−";
const UNITS: Array<[bigint, string]> = [
  [1_000_000_000_000n, "\u00a0Bln"],
  [1_000_000_000n, "\u00a0Mld"],
  [1_000_000n, "\u00a0Mln"],
  [1_000n, "K"],
];

function group(n: bigint): string {
  return n.toString().replace(/\B(?=(\d{3})+(?!\d))/g, ".");
}

export function formatCompact(value: bigint | string, signed = false): string {
  const v = typeof value === "string" ? BigInt(value) : value;
  const abs = v < 0n ? -v : v;
  const sign = v < 0n ? MINUS : signed && v > 0n ? "+" : "";
  for (const [unit, suffix] of UNITS) {
    if (abs >= unit) {
      const whole = abs / unit;
      const tenth = ((abs % unit) * 10n) / unit;
      const decimals = tenth > 0n ? `,${tenth}` : "";
      return `${sign}${group(whole)}${decimals}${suffix}`;
    }
  }
  return sign + abs.toString();
}
