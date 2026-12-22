import type { z } from "zod";
import type { clientErrorSchema } from "../../shared/schemas";
import { ApiError } from "../lib/errors";
import { hitLimit } from "../lib/ratelimit";
import { recordError, type TelegramEnv } from "./telegram";

// Errori dell'app e del sito mandati dai telefoni (dalla 2.36.0). L'indirizzo è aperto a tutti (un errore può
// capitare prima dell'accesso), quindi: pochi per indirizzo IP, un tetto per tutti e niente dati personali nel testo.
const HOUR = 60 * 60 * 1000;
export const MAX_PER_IP = 20;
export const MAX_TOTAL = 200;

/** Via dal testo ciò che può indicare una persona: indirizzi email, identificativi, codici lunghi, parametri dei link. */
export function scrub(text: string): string {
  return text
    .replace(/[\w.+-]+@[\w-]+(?:\.[\w-]+)+/g, "<email>")
    .replace(/[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}/gi, "<id>")
    .replace(/(\/i\/)[\w-]+/g, "$1<codice>")
    .replace(/([?#])[^\s"')]+/g, "$1…")
    .replace(/[\w-]{24,}/g, (t) => (/\d/.test(t) ? "<codice>" : t))
    // eslint-disable-next-line no-control-regex
    .replace(/[\u0000-\u001f\u007f]+/g, " ")
    .replace(/ {2,}/g, " ")
    .trim();
}

export async function reportClientError(env: Env, ip: string, e: z.output<typeof clientErrorSchema>, now = Date.now()) {
  if (await hitLimit(env.DB, `client-error:${ip}`, MAX_PER_IP, HOUR, now)) throw new ApiError("RATE_LIMITED");
  if (await hitLimit(env.DB, "client-error:tutti", MAX_TOTAL, HOUR, now)) throw new ApiError("RATE_LIMITED");
  const where = [e.source, e.platform, e.version].filter(Boolean).join(" ");
  const source = scrub(`${where}${e.screen ? ` · ${e.screen}` : ""}`);
  const message = scrub(`${e.fatal ? "[chiusura] " : ""}${e.message}${e.stack ? ` — ${e.stack}` : ""}`);
  await recordError(env as TelegramEnv, source, message, now, {
    title: e.source === "app" ? "Errore nell'app" : "Errore nel sito",
    alertKey: "client_error_alert_at",
  });
}
