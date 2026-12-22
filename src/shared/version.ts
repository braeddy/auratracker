// Numeri di versione «1.2.3» (dalla 2.36.0): servono a capire se l'app è troppo vecchia per il server.

/** I tre numeri di «1.2.3»; null se il testo non è una versione. */
export function parseVersion(text: string | null | undefined): [number, number, number] | null {
  const m = /^(\d{1,5})\.(\d{1,5})\.(\d{1,5})$/.exec((text ?? "").trim());
  return m ? [Number(m[1]), Number(m[2]), Number(m[3])] : null;
}

/** true se `current` viene prima di `min`. Se uno dei due non si legge risponde false: nel dubbio si lascia entrare. */
export function isOlderVersion(current: string, min: string | null | undefined): boolean {
  const a = parseVersion(current);
  const b = parseVersion(min);
  if (!a || !b) return false;
  for (let i = 0; i < 3; i++) if (a[i] !== b[i]) return a[i]! < b[i]!;
  return false;
}
