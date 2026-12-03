import type { Context } from "hono";
import { HTTPException } from "hono/http-exception";
import type { ContentfulStatusCode } from "hono/utils/http-status";
import { z } from "zod";
import { recordError } from "../services/telegram";

export type ErrorCode =
  | "BAD_REQUEST"
  | "VALIDATION"
  | "UNAUTHORIZED"
  | "FORBIDDEN"
  | "NOT_FOUND"
  | "NOT_MEMBER"
  | "CONFLICT"
  | "RATE_LIMITED"
  | "INTERNAL";

const DEFAULT_MESSAGES: Record<ErrorCode, string> = {
  BAD_REQUEST: "Richiesta non valida.",
  VALIDATION: "Alcuni dati non sono validi.",
  UNAUTHORIZED: "Devi accedere per continuare.",
  FORBIDDEN: "Non hai i permessi per questa azione.",
  NOT_FOUND: "Elemento non trovato.",
  NOT_MEMBER: "Non fai parte di questo gruppo.",
  CONFLICT: "Operazione in conflitto con lo stato attuale.",
  RATE_LIMITED: "Troppi tentativi. Riprova tra qualche minuto.",
  INTERNAL: "Si è verificato un errore imprevisto. Riprova.",
};

const STATUS: Record<ErrorCode, ContentfulStatusCode> = {
  BAD_REQUEST: 400,
  VALIDATION: 400,
  UNAUTHORIZED: 401,
  FORBIDDEN: 403,
  NOT_FOUND: 404,
  NOT_MEMBER: 403,
  CONFLICT: 409,
  RATE_LIMITED: 429,
  INTERNAL: 500,
};

/** Errore applicativo: diventa `{ error: { code, message, fields? } }` con messaggio in italiano. */
export class ApiError extends Error {
  constructor(
    readonly code: ErrorCode,
    message?: string,
    readonly fields?: Record<string, string>,
  ) {
    super(message ?? DEFAULT_MESSAGES[code]);
  }
}

export function errorBody(code: ErrorCode, message?: string, fields?: Record<string, string>) {
  return { error: { code, message: message ?? DEFAULT_MESSAGES[code], ...(fields ? { fields } : {}) } };
}

export function zodToApiError(err: z.ZodError): ApiError {
  const fields: Record<string, string> = {};
  for (const issue of err.issues) {
    const key = issue.path.join(".") || "_";
    fields[key] ??= issue.message;
  }
  const first = err.issues[0]?.message;
  return new ApiError("VALIDATION", first ?? DEFAULT_MESSAGES.VALIDATION, fields);
}

export function handleError(err: Error, c: Context) {
  if (err instanceof ApiError) {
    return c.json(errorBody(err.code, err.message, err.fields), STATUS[err.code]);
  }
  if (err instanceof z.ZodError) {
    const api = zodToApiError(err);
    return c.json(errorBody(api.code, api.message, api.fields), 400);
  }
  if (err instanceof HTTPException) {
    // Es. il middleware CSRF di Hono (richiesta da un'altra origine).
    const status = err.status as ContentfulStatusCode;
    const code: ErrorCode = status === 403 ? "FORBIDDEN" : status === 401 ? "UNAUTHORIZED" : status === 404 ? "NOT_FOUND" : "BAD_REQUEST";
    return c.json(errorBody(code, status === 403 ? "Richiesta bloccata: origine non consentita." : undefined), status);
  }
  if (err instanceof SyntaxError) {
    return c.json(errorBody("BAD_REQUEST", "Il corpo della richiesta non è un JSON valido."), 400);
  }
  console.error("Errore non gestito", err);
  // Lo segna per il bot Telegram di monitoraggio (/errori) e, se è il primo da un po', avvisa.
  try {
    c.executionCtx.waitUntil(recordError(c.env as Env, `${c.req.method} ${c.req.path}`, err));
  } catch {
    /* fuori da una richiesta vera (nessun executionCtx): niente monitoraggio */
  }
  return c.json(errorBody("INTERNAL"), 500);
}
