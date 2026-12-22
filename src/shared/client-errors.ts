import type { ClientErrorInput } from "./schemas";

/**
 * Errori dell'app e del sito (dalla 2.36.0): quelli non previsti arrivano al team (dashboard admin e bot Telegram).
 * Solo l'errore, la schermata senza identificativi, la versione e il sistema: niente su chi lo ha avuto. Gli errori
 * dell'API e della rete non contano: il server conosce già i suoi, e la rete che manca non è un errore nostro.
 */
interface Options {
  source: ClientErrorInput["source"];
  version: string;
  platform: string;
  screen: () => string;
  enabled: boolean;
}

const MAX_PER_SESSION = 5;
/** Rumore del browser: non sono errori nostri, o si risolvono ricaricando. */
const IGNORED = /ResizeObserver loop|^Script error\.?$|dynamically imported module|Importing a module script failed|Load failed|Failed to fetch|Network request failed/i;

let options: Options | null = null;
let sent = 0;
const seen = new Set<string>();

export function configureClientErrors(next: Options) {
  options = next;
}

/** L'errore pronto da mandare; null se non va mandato (previsto, già visto, troppi, spento). */
export function describeError(err: unknown, fatal = false): ClientErrorInput | null {
  if (!options?.enabled || err == null || sent >= MAX_PER_SESSION) return null;
  const e = err as { name?: unknown; message?: unknown; stack?: unknown };
  if (e.name === "AbortError") return null;
  const text = typeof e.message === "string" && e.message ? e.message : typeof err === "string" ? err : "Errore senza messaggio";
  if (IGNORED.test(text)) return null;
  const message = `${typeof e.name === "string" ? e.name : "Error"}: ${text}`.slice(0, 600);
  if (seen.has(message)) return null;
  seen.add(message);
  sent++;
  // Le prime righe della traccia bastano: nome della funzione, file e posizione, senza l'indirizzo completo.
  const stack = (typeof e.stack === "string" ? e.stack : "")
    .split("\n")
    .filter((l) => /^\s*at |@/.test(l))
    .slice(0, 5)
    .map((l) => l.trim().replace(/(?:https?|file|address at):?\/\/\S*\/|address at \/\S*\//g, ""))
    .join(" ")
    .slice(0, 1500);
  return {
    source: options.source,
    version: options.version.slice(0, 20),
    platform: options.platform.slice(0, 40),
    screen: cleanScreen(options.screen()),
    message,
    ...(stack ? { stack } : {}),
    ...(fatal ? { fatal } : {}),
  };
}

/** «/u/3f2a…» → «/u/…»: della schermata interessa il tipo, non quale persona o post. */
function cleanScreen(path: string): string {
  return path.replace(/[?#].*$/, "").replace(/^\/(u|p|i|stagione)\/[^/]+/, "/$1/…").slice(0, 200);
}
