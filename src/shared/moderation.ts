// Filtro automatico dei testi offensivi (dalla 2.24.0, regola 1.2 dell'App Store: «un metodo per filtrare i contenuti
// offensivi prima che vengano pubblicati»). Vale per post, commenti, nomi, username e gruppi: lo usano gli schemi Zod,
// quindi il Worker lo applica sempre e i client avvisano mentre si scrive.
//
// Scelta: si bloccano insulti d'odio (razzisti, omofobi, sulle disabilità), insulti sessuali, minacce e inviti a farsi
// del male, e bestemmie. Le parolacce generiche («cazzo», «stronzo», «vaffa») passano: è un gioco tra amici.
// Il resto lo fanno segnalazioni e blocchi.
//
// TypeScript puro: niente lookbehind né \p{…} (gira anche su Hermes nell'app).

export type OffenseKind = "hate" | "sexual" | "threat" | "blasphemy";

/**
 * Riduce il testo a una forma confrontabile: minuscolo, senza accenti, cifre «leet» al posto delle lettere
 * (n3gro → negro), lettere ripetute ridotte a una (frociooo → frocio, puttana → putana), lettere staccate
 * riunite (f r o c i o, f.r.o.c.i.o → frocio). Tutto il resto diventa uno spazio.
 */
export function normalizeForModeration(text: string): string {
  let s = text.normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase();
  s = s.replace(/[013457@$€]/g, (ch) => LEET[ch] ?? ch);
  s = s.replace(/[^a-z]+/g, " ");
  // Lettere singole separate da spazi o punteggiatura: «f r o c i o» (almeno tre di fila).
  s = s.replace(/(^| )((?:[a-z] ){2,}[a-z])(?= |$)/g, (_m, pre: string, letters: string) => pre + letters.replace(/ /g, ""));
  s = s.replace(/([a-z])\1+/g, "$1");
  return ` ${s.trim()} `;
}

const LEET: Record<string, string> = { "0": "o", "1": "i", "3": "e", "4": "a", "5": "s", "7": "t", "@": "a", $: "s", "€": "e" };

type Rule = { re: RegExp; kind: OffenseKind; /** Vale anche nei nomi? No per le parole che sono pure cognomi. */ names: boolean };

/**
 * Parole e frasi vietate, già nella forma normalizzata (minuscolo, lettere doppie ridotte a una: «puttana» → «putana»).
 * Ogni voce è una regex senza bordi: la forma normalizzata ha solo lettere e spazi, con uno spazio in testa e in coda,
 * quindi il bordo di parola è lo spazio che `build` aggiunge.
 */
const RULES: Record<OffenseKind, string[]> = {
  hate: [
    "niger", "nigers", "niga", "nigas", "negah", "negret[oaie]",
    // «Negro» e «Negri» sono anche cognomi: da soli passano, con l'insulto accanto no.
    "(sporc|brut|lurid|schifos|maledet)[oaie] negr[oaie]", "negr[oaie] (di merda|del cazo|bastard[oaie]|schifos[oaie]|de merda)",
    "froci[oae]?", "frocion[ei]?", "frocie", "richion[ei]", "culaton[ei]",
    "faget", "fagets", "fag", "fags", "dyke",
    "mongoloid[ei]", "mongolo", "retard", "retards", "retarded",
    "handicapat[oaie] di merda", "spastic[oaie] di merda",
    "zingar[oaie] di merda", "terun[ei]? di merda", "teron[ei] di merda", "ebre[oaie]? di merda", "sporc[oaie] ebre[oaie]",
    "sieg heil", "heil hitler", "zieg heil",
  ],
  sexual: [
    "troion[ae]", "putan[ae]", "putanon[ae]", "zocol[ae]", "zocolon[ae]", "mignot[ae]", "baldrac[ae]",
    "bochinar[ae]", "pompinar[ae]", "slut", "sluts", "whore", "whores",
    "ti stupro", "vi stupro", "ti violento", "stupratela", "stupratel[oi]",
  ],
  threat: [
    "ti amazo", "ti amazero", "vi amazo", "ti ucido", "ti ucidero", "vi ucido", "ti sgozo", "ti scano",
    "ti acoltelo", "ti brucio viv[oa]", "ti facio fuori", "vi facio fuori",
    "ucidit[ie]", "suicidat[ie]", "impicat[ie]", "butat[ie] dal ponte",
    "vai a morire", "va a morire", "devi morire", "dovresti morire", "spero che (tu )?muoia", "spero che muori",
    "spero che crepi", "crepa male",
    "kil yourself", "kys", "go die",
  ],
  blasphemy: [
    "(porco|porca|cane|maiale|boia|bestia|ladro|merda|infame) (dio|madona|cristo|gesu)",
    "(dio|madona|cristo|gesu) (porco|porca|cane|maiale|boia|bestia|ladro|merda|schifoso|infame|putana|troia)",
    "dioporco", "diocane", "porcodio", "porcamadona", "dioboia",
  ],
};

/** Insulti che sono anche cognomi (Troia, Busoni): bloccati nei testi, non nei nomi. */
const NOT_IN_NAMES: Record<OffenseKind, string[]> = {
  hate: ["busona?", "busoni"],
  sexual: ["troi[ae]"],
  threat: [],
  blasphemy: [],
};

/** Frasi innocue tolte prima del controllo («cavallo di Troia»). */
const ALLOWED = [" cavalo di troia ", " guera di troia "];

const build = (src: Record<OffenseKind, string[]>, names: boolean): Rule[] =>
  (Object.keys(src) as OffenseKind[]).flatMap((kind) => src[kind].map((r) => ({ re: new RegExp(` (?:${r}) `), kind, names })));
const COMPILED: Rule[] = [...build(RULES, true), ...build(NOT_IN_NAMES, false)];

/**
 * Il primo tipo di offesa trovato nel testo, o null se il testo può uscire.
 * Con `name: true` (nome visualizzato, username, nome del gruppo) non conta le parole che sono anche cognomi.
 */
export function findOffense(text: string, opts: { name?: boolean } = {}): OffenseKind | null {
  if (!text) return null;
  let s = normalizeForModeration(text);
  for (const a of ALLOWED) s = s.split(a).join(" ");
  for (const rule of COMPILED) {
    if (opts.name && !rule.names) continue;
    if (rule.re.test(s)) return rule.kind;
  }
  return null;
}

const REASONS: Record<OffenseKind, string> = {
  hate: "niente insulti razzisti, omofobi o sulle disabilità.",
  sexual: "niente insulti sessuali né minacce di violenza.",
  threat: "niente minacce né inviti a farsi del male.",
  blasphemy: "niente bestemmie.",
};

/** Il messaggio da mostrare, con l'etichetta del campo («Testo», «Commento»…). */
export function offenseMessage(kind: OffenseKind, label = "Il testo"): string {
  return `${label} non può uscire così: ${REASONS[kind]}`;
}

/** Per i client: il messaggio d'errore se il testo non può uscire, altrimenti undefined. */
export function offenseError(text: string, label = "Il testo"): string | undefined {
  const kind = findOffense(text);
  return kind ? offenseMessage(kind, label) : undefined;
}
