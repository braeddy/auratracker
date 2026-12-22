/** Password ed email dell'account (dalla 2.35.0): token mandati per email, cambio e reimpostazione della password. */
import { hashPassword, randomHex, sha256Hex, verifyPassword } from "../lib/crypto";
import { ApiError } from "../lib/errors";

export const VERIFY_TTL_MS = 24 * 60 * 60 * 1000;
export const RESET_TTL_MS = 60 * 60 * 1000;

type TokenKind = "verify_email" | "reset_password";

/** Un token nuovo; quelli dello stesso tipo mandati prima non valgono più. */
export async function createAccountToken(db: D1Database, userId: string, kind: TokenKind, email: string, now = Date.now()) {
  const token = randomHex(32);
  await db.batch([
    db.prepare("DELETE FROM account_tokens WHERE user_id = ? AND kind = ?").bind(userId, kind),
    db
      .prepare("INSERT INTO account_tokens (id, user_id, kind, email, created_at, expires_at) VALUES (?, ?, ?, ?, ?, ?)")
      .bind(await sha256Hex(token), userId, kind, email, now, now + (kind === "verify_email" ? VERIFY_TTL_MS : RESET_TTL_MS)),
  ]);
  return token;
}

/** Consuma il token (in modo atomico: due richieste insieme, ne passa una sola). */
export async function consumeAccountToken(db: D1Database, token: string, kind: TokenKind, now = Date.now()) {
  const row = await db
    .prepare("DELETE FROM account_tokens WHERE id = ? AND kind = ? RETURNING user_id, email, expires_at")
    .bind(await sha256Hex(token), kind)
    .first<{ user_id: string; email: string; expires_at: number }>();
  if (!row || row.expires_at <= now) throw new ApiError("BAD_REQUEST", "Il link non è più valido. Chiedine uno nuovo.");
  return { userId: row.user_id, email: row.email };
}

/** Controlla la password dell'account; sbagliata → 403 con il campo indicato (non 401: vorrebbe dire «sessione scaduta»). */
export async function requirePassword(db: D1Database, userId: string, password: string, field = "password") {
  const row = await db
    .prepare("SELECT password_hash, password_salt, password_iterations FROM users WHERE id = ?")
    .bind(userId)
    .first<{ password_hash: string; password_salt: string; password_iterations: number }>();
  if (!row) throw new ApiError("UNAUTHORIZED");
  const ok = await verifyPassword(password, { hash: row.password_hash, salt: row.password_salt, iterations: row.password_iterations });
  if (!ok) throw new ApiError("FORBIDDEN", "La password non è corretta.", { [field]: "Password non corretta." });
}

/**
 * Salva la password nuova e chiude le sessioni (tutte, o tutte tranne `keepSession`): chi era entrato con quella
 * vecchia esce. Via anche i link di recupero in giro e le push dei browser, che non sono legate alla sessione.
 */
export async function setPassword(db: D1Database, userId: string, password: string, keepSession: string | null) {
  const pw = await hashPassword(password);
  await db.batch([
    db.prepare("UPDATE users SET password_hash = ?, password_salt = ?, password_iterations = ? WHERE id = ?").bind(pw.hash, pw.salt, pw.iterations, userId),
    db.prepare("DELETE FROM sessions WHERE user_id = ?1 AND (?2 IS NULL OR id <> ?2)").bind(userId, keepSession),
    db.prepare("DELETE FROM account_tokens WHERE user_id = ? AND kind = 'reset_password'").bind(userId),
    ...(keepSession === null ? [db.prepare("DELETE FROM push_subscriptions WHERE user_id = ?").bind(userId)] : []),
    db.prepare("DELETE FROM login_attempts WHERE key = (SELECT 'user:' || lower(username) FROM users WHERE id = ?)").bind(userId),
  ]);
}
