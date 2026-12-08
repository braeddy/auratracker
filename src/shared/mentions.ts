// «@username» nei commenti (dalla 2.18.0): stesse regole nel worker (chi avvisare) e nel client (nomi toccabili).
import { LIMITS } from "./schemas";

/**
 * Una «@» all'inizio o dopo uno spazio o una punteggiatura (non dentro una parola o un'email), poi uno username
 * valido: lettere, numeri, punto e underscore, da 3 a 24 caratteri. Il punto finale non conta («ciao @marco.»).
 */
const MENTION_RE = /(^|[^a-zA-Z0-9_.@])@([a-zA-Z0-9_.]{3,24})/g;

const clean = (raw: string) => raw.replace(/\.+$/, "");

/** Gli username citati, in minuscolo, senza doppioni, al massimo LIMITS.mentionsMax. */
export function extractMentions(text: string): string[] {
  const out: string[] = [];
  for (const m of text.matchAll(MENTION_RE)) {
    const name = clean(m[2]!).toLowerCase();
    if (name.length >= LIMITS.usernameMin && !out.includes(name)) out.push(name);
    if (out.length >= LIMITS.mentionsMax) break;
  }
  return out;
}

export type MentionPart = { text: string } | { mention: string; text: string };

/** Il testo diviso in pezzi normali e «@username» (con lo username in minuscolo), per mostrarlo. */
export function splitMentions(text: string): MentionPart[] {
  const parts: MentionPart[] = [];
  let last = 0;
  for (const m of text.matchAll(MENTION_RE)) {
    const name = clean(m[2]!);
    if (name.length < LIMITS.usernameMin) continue;
    const start = m.index + m[1]!.length;
    if (start > last) parts.push({ text: text.slice(last, start) });
    parts.push({ mention: name.toLowerCase(), text: `@${name}` });
    last = start + 1 + name.length;
  }
  if (last < text.length) parts.push({ text: text.slice(last) });
  return parts;
}

/**
 * La «@parola» che si sta scrivendo proprio prima del cursore, se c'è: per i suggerimenti mentre si scrive.
 * `start` è dove comincia la «@».
 */
export function mentionAtCaret(text: string, caret: number): { start: number; query: string } | null {
  const m = /(^|[^a-zA-Z0-9_.@])@([a-zA-Z0-9_.]{0,24})$/.exec(text.slice(0, caret));
  if (!m) return null;
  return { start: m.index + m[1]!.length, query: m[2]! };
}
