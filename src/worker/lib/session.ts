import type { Context } from "hono";
import { deleteCookie, getCookie, setCookie } from "hono/cookie";
import { randomHex, sha256Hex } from "./crypto";
import { appVersionLabel } from "./app-config";
import { romeDay } from "./days";
import type { SessionUser } from "../types";
import { toUserPublic, type UserRow } from "../types";

export const SESSION_COOKIE = "aura_session";
export const SESSION_TTL_MS = 30 * 24 * 60 * 60 * 1000;
/** Rinnova la scadenza quando mancano meno di 15 giorni. */
const RENEW_THRESHOLD_MS = 15 * 24 * 60 * 60 * 1000;
/** Ogni quanto si riscrive users.last_seen_at (dalla 2.32.1): una scrittura ogni 5 minuti di uso, non una per richiesta. */
export const LAST_SEEN_EVERY_MS = 5 * 60 * 1000;

function cookieOptions(c: Context) {
  const secure = new URL(c.req.url).protocol === "https:";
  return { httpOnly: true, secure, sameSite: "Lax" as const, path: "/" };
}

/**
 * App mobile (dalla 2.13.0): con l'header `X-Aura-Client: app` login e registrazione restituiscono
 * il token nella risposta invece del cookie, e l'app lo manda in `Authorization: Bearer <token>`.
 * Il cookie della PWA resta identico.
 */
export const APP_CLIENT_HEADER = "x-aura-client";

export function wantsToken(c: Context): boolean {
  return c.req.header(APP_CLIENT_HEADER) === "app";
}

/** Il token dell'header `Authorization: Bearer …`; null se la richiesta non lo usa. */
export function bearerToken(c: Context): string | null {
  const auth = c.req.header("authorization");
  if (!auth) return null;
  const m = /^Bearer\s+(\S+)\s*$/i.exec(auth);
  return m ? m[1]! : null;
}

/** Ultimo accesso (dalla 2.32.1), giorno di attività (dalla 2.33.0) e versione dell'app (dalla 2.36.0; dal sito non cambia). */
function seenStatements(db: D1Database, userId: string, now: number, appVersion: string | null) {
  return [
    db.prepare("UPDATE users SET last_seen_at = ?, app_version = COALESCE(?, app_version) WHERE id = ?").bind(now, appVersion, userId),
    db.prepare("INSERT OR IGNORE INTO user_days (user_id, day) VALUES (?, ?)").bind(userId, romeDay(now)),
  ];
}

/** Crea la sessione. Con `asToken` non scrive il cookie: restituisce il token (per l'app). */
export async function createSession<E extends { Bindings: Env }>(c: Context<E>, userId: string, asToken = false): Promise<string> {
  const token = randomHex(32);
  const now = Date.now();
  const expiresAt = now + SESSION_TTL_MS;
  await c.env.DB.batch([
    c.env.DB.prepare("INSERT INTO sessions (id, user_id, created_at, expires_at) VALUES (?, ?, ?, ?)").bind(await sha256Hex(token), userId, now, expiresAt),
    ...seenStatements(c.env.DB, userId, now, appVersionLabel(c)),
  ]);
  if (!asToken) setCookie(c, SESSION_COOKIE, token, { ...cookieOptions(c), expires: new Date(expiresAt) });
  return token;
}

export async function loadSession<E extends { Bindings: Env }>(c: Context<E>): Promise<SessionUser | null> {
  // Con l'header Authorization conta solo quello (app mobile), mai il cookie.
  const viaBearer = c.req.header("authorization") !== undefined;
  const token = viaBearer ? bearerToken(c) : getCookie(c, SESSION_COOKIE);
  if (!token || !/^[0-9a-f]{64}$/.test(token)) return null;
  const id = await sha256Hex(token);
  const now = Date.now();
  const row = await c.env.DB.prepare(
    `SELECT s.expires_at, u.last_seen_at, u.suspended_at, u.id, u.username, u.display_name, u.avatar_key, u.verified_at
       FROM sessions s JOIN users u ON u.id = s.user_id
      WHERE s.id = ?`,
  )
    .bind(id)
    .first<UserRow & { expires_at: number; last_seen_at: number | null; suspended_at: number | null }>();
  if (!row) return null;
  // Account sospeso da un admin (dalla 2.33.0): la sessione non vale più.
  if (row.expires_at <= now || row.suspended_at != null) {
    await c.env.DB.prepare("DELETE FROM sessions WHERE id = ?").bind(id).run();
    return null;
  }
  if (row.expires_at - now < RENEW_THRESHOLD_MS) {
    const expiresAt = now + SESSION_TTL_MS;
    await c.env.DB.prepare("UPDATE sessions SET expires_at = ? WHERE id = ?").bind(expiresAt, id).run();
    if (!viaBearer) setCookie(c, SESSION_COOKIE, token, { ...cookieOptions(c), expires: new Date(expiresAt) });
  }
  // Ultimo accesso per la dashboard admin (dalla 2.32.1): ogni richiesta con la sessione valida conta.
  // Dalla 2.33.0 anche il giorno in user_days (attivi di ogni giorno e ritorno dopo l'iscrizione).
  if (row.last_seen_at == null || now - row.last_seen_at >= LAST_SEEN_EVERY_MS) {
    await c.env.DB.batch(seenStatements(c.env.DB, row.id, now, appVersionLabel(c)));
  }
  return { ...toUserPublic(row), sessionId: id };
}

export async function destroySession<E extends { Bindings: Env }>(c: Context<E>, sessionId: string | null) {
  if (sessionId) await c.env.DB.prepare("DELETE FROM sessions WHERE id = ?").bind(sessionId).run();
  if (c.req.header("authorization") === undefined) deleteCookie(c, SESSION_COOKIE, cookieOptions(c));
}
