import type { Context } from "hono";
import { deleteCookie, getCookie, setCookie } from "hono/cookie";
import { randomHex, sha256Hex } from "./crypto";
import type { SessionUser } from "../types";
import { toUserPublic, type UserRow } from "../types";

export const SESSION_COOKIE = "aura_session";
export const SESSION_TTL_MS = 30 * 24 * 60 * 60 * 1000;
/** Rinnova la scadenza quando mancano meno di 15 giorni. */
const RENEW_THRESHOLD_MS = 15 * 24 * 60 * 60 * 1000;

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

/** Crea la sessione. Con `asToken` non scrive il cookie: restituisce il token (per l'app). */
export async function createSession<E extends { Bindings: Env }>(c: Context<E>, userId: string, asToken = false): Promise<string> {
  const token = randomHex(32);
  const now = Date.now();
  const expiresAt = now + SESSION_TTL_MS;
  await c.env.DB.prepare("INSERT INTO sessions (id, user_id, created_at, expires_at) VALUES (?, ?, ?, ?)")
    .bind(await sha256Hex(token), userId, now, expiresAt)
    .run();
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
    `SELECT s.expires_at, u.id, u.username, u.display_name, u.avatar_key, u.verified_at
       FROM sessions s JOIN users u ON u.id = s.user_id
      WHERE s.id = ?`,
  )
    .bind(id)
    .first<UserRow & { expires_at: number }>();
  if (!row) return null;
  if (row.expires_at <= now) {
    await c.env.DB.prepare("DELETE FROM sessions WHERE id = ?").bind(id).run();
    return null;
  }
  if (row.expires_at - now < RENEW_THRESHOLD_MS) {
    const expiresAt = now + SESSION_TTL_MS;
    await c.env.DB.prepare("UPDATE sessions SET expires_at = ? WHERE id = ?").bind(expiresAt, id).run();
    if (!viaBearer) setCookie(c, SESSION_COOKIE, token, { ...cookieOptions(c), expires: new Date(expiresAt) });
  }
  return { ...toUserPublic(row), sessionId: id };
}

export async function destroySession<E extends { Bindings: Env }>(c: Context<E>, sessionId: string | null) {
  if (sessionId) await c.env.DB.prepare("DELETE FROM sessions WHERE id = ?").bind(sessionId).run();
  if (c.req.header("authorization") === undefined) deleteCookie(c, SESSION_COOKIE, cookieOptions(c));
}
