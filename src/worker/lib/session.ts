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

export async function createSession<E extends { Bindings: Env }>(c: Context<E>, userId: string) {
  const token = randomHex(32);
  const now = Date.now();
  const expiresAt = now + SESSION_TTL_MS;
  await c.env.DB.prepare("INSERT INTO sessions (id, user_id, created_at, expires_at) VALUES (?, ?, ?, ?)")
    .bind(await sha256Hex(token), userId, now, expiresAt)
    .run();
  setCookie(c, SESSION_COOKIE, token, { ...cookieOptions(c), expires: new Date(expiresAt) });
}

export async function loadSession<E extends { Bindings: Env }>(c: Context<E>): Promise<SessionUser | null> {
  const token = getCookie(c, SESSION_COOKIE);
  if (!token || !/^[0-9a-f]{64}$/.test(token)) return null;
  const id = await sha256Hex(token);
  const now = Date.now();
  const row = await c.env.DB.prepare(
    `SELECT s.expires_at, u.id, u.username, u.display_name, u.avatar_key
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
    setCookie(c, SESSION_COOKIE, token, { ...cookieOptions(c), expires: new Date(expiresAt) });
  }
  return { ...toUserPublic(row), sessionId: id };
}

export async function destroySession<E extends { Bindings: Env }>(c: Context<E>, sessionId: string | null) {
  if (sessionId) await c.env.DB.prepare("DELETE FROM sessions WHERE id = ?").bind(sessionId).run();
  deleteCookie(c, SESSION_COOKIE, cookieOptions(c));
}
