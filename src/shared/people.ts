/** Testi per i post con più persone (dalla 1.7.0). */

/** «Marco», «Marco e Luca», «Marco, Luca e Gianni». */
export function joinNames(names: string[]): string {
  if (names.length <= 1) return names[0] ?? "";
  return `${names.slice(0, -1).join(", ")} e ${names.at(-1)}`;
}

/** «Marco», «Marco e un'altra persona», «Marco e altre 3 persone»: quando si conoscono solo il primo nome e quanti altri. */
export function nameAndOthers(first: string, others: number): string {
  if (others <= 0) return first;
  return others === 1 ? `${first} e un'altra persona` : `${first} e altre ${others} persone`;
}
