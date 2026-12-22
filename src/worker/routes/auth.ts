import { Hono } from "hono";
import { confirmEmailSchema, forgotPasswordSchema, loginSchema, registerSchema, resetPasswordSchema } from "../../shared/schemas";
import { DUMMY_CREDENTIALS, hashPassword, verifyPassword } from "../lib/crypto";
import { ApiError } from "../lib/errors";
import { clearLoginFailures, countLoginAttempt, hitLimit } from "../lib/ratelimit";
import { createSession, destroySession, loadSession, wantsToken } from "../lib/session";
import { readJson } from "../lib/validate";
import { consumeAccountToken, createAccountToken, setPassword } from "../services/credentials";
import { emailAvailable, sendResetEmail, sendVerifyEmail } from "../services/email";
import { notifyNewUser, recordError } from "../services/telegram";
import { toUserPublic, type UserRow } from "../types";

export const authRoutes = new Hono<{ Bindings: Env }>();

authRoutes.post("/register", async (c) => {
  // Massimo 10 nuovi account all'ora per IP (ogni registrazione costa un hash PBKDF2).
  const regIp = c.req.header("cf-connecting-ip") ?? "local";
  if (await hitLimit(c.env.DB, `register:${regIp}`, 10, 60 * 60 * 1000)) throw new ApiError("RATE_LIMITED");
  const input = await readJson(c, registerSchema);
  const taken = await c.env.DB.prepare("SELECT 1 FROM users WHERE username = ? COLLATE NOCASE")
    .bind(input.username)
    .first();
  if (taken) throw new ApiError("CONFLICT", "Questo username è già in uso.", { username: "Username già in uso." });

  const id = crypto.randomUUID();
  const pw = await hashPassword(input.password);
  try {
    await c.env.DB.prepare(
      `INSERT INTO users (id, username, display_name, password_hash, password_salt, password_iterations, created_at, terms_accepted_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?)`,
    )
      // terms_accepted_at: quando ha accettato i termini d'uso (dalla 2.16.0; le app vecchie non lo mandano)
      .bind(id, input.username, input.displayName, pw.hash, pw.salt, pw.iterations, Date.now(), input.acceptTerms ? Date.now() : null)
      .run();
  } catch (err) {
    if (String(err).includes("UNIQUE")) {
      throw new ApiError("CONFLICT", "Questo username è già in uso.", { username: "Username già in uso." });
    }
    throw err;
  }
  const asToken = wantsToken(c);
  const token = await createSession(c, id, asToken);
  // Avviso al bot Telegram di monitoraggio (se configurato), senza rallentare la risposta.
  c.executionCtx.waitUntil(
    notifyNewUser(c.env, { username: input.username, displayName: input.displayName }).catch((err) => console.error("Telegram: avviso fallito", err)),
  );
  // Email facoltativa (dalla 2.35.0): parte il link di conferma; se non parte, l'account c'è lo stesso e si riprova dalle Impostazioni.
  const email = input.email;
  const origin = new URL(c.req.url).origin;
  if (email && emailAvailable(c.env, origin)) {
    c.executionCtx.waitUntil(
      createAccountToken(c.env.DB, id, "verify_email", email)
        .then((t) => sendVerifyEmail(c.env, origin, email, input.username, t))
        .catch((err) => recordError(c.env, "email di conferma", err)),
    );
  }
  const user = toUserPublic({ id, username: input.username, display_name: input.displayName, avatar_key: null });
  return c.json(asToken ? { user, token } : { user }, 201);
});

/**
 * POST /api/auth/forgot { identifier } — manda il link per reimpostare la password (dalla 2.35.0).
 * La risposta è sempre la stessa e il lavoro va avanti dopo: non si capisce se l'account esiste o ha un'email.
 */
authRoutes.post("/forgot", async (c) => {
  const ip = c.req.header("cf-connecting-ip") ?? "local";
  if (await hitLimit(c.env.DB, `forgot:${ip}`, 10, 60 * 60 * 1000)) throw new ApiError("RATE_LIMITED");
  const { identifier } = await readJson(c, forgotPasswordSchema);
  const { env } = c;
  const origin = new URL(c.req.url).origin;
  if (!emailAvailable(env, origin)) {
    throw new ApiError("CONFLICT", "Il recupero via email non è ancora attivo. Scrivi a support@auratracker.it con il tuo username.");
  }
  c.executionCtx.waitUntil(
    (async () => {
      const value = identifier.replace(/^@/, "");
      const user = await env.DB.prepare(
        value.includes("@") ? "SELECT id, username, email FROM users WHERE email = ?" : "SELECT id, username, email FROM users WHERE username = ? COLLATE NOCASE",
      )
        .bind(value.includes("@") ? value.toLowerCase() : value)
        .first<{ id: string; username: string; email: string | null }>();
      if (!user?.email) return;
      if (await hitLimit(env.DB, `forgot-user:${user.id}`, 3, 60 * 60 * 1000)) return;
      const token = await createAccountToken(env.DB, user.id, "reset_password", user.email);
      await sendResetEmail(env, origin, user.email, user.username, token);
    })().catch((err) => recordError(env, "email recupero password", err)),
  );
  return c.json({ ok: true });
});

/** POST /api/auth/reset { token, password } — la password nuova dal link: si esce da tutti i dispositivi. */
authRoutes.post("/reset", async (c) => {
  const ip = c.req.header("cf-connecting-ip") ?? "local";
  if (await hitLimit(c.env.DB, `reset:${ip}`, 20, 60 * 60 * 1000)) throw new ApiError("RATE_LIMITED");
  const input = await readJson(c, resetPasswordSchema);
  const { userId } = await consumeAccountToken(c.env.DB, input.token, "reset_password");
  await setPassword(c.env.DB, userId, input.password, null);
  return c.json({ ok: true });
});

/** POST /api/auth/confirm-email { token } — dal link: vale anche senza essere entrati (l'email si apre dove capita). */
authRoutes.post("/confirm-email", async (c) => {
  const ip = c.req.header("cf-connecting-ip") ?? "local";
  if (await hitLimit(c.env.DB, `confirm-email:${ip}`, 20, 60 * 60 * 1000)) throw new ApiError("RATE_LIMITED");
  const input = await readJson(c, confirmEmailSchema);
  const { userId, email } = await consumeAccountToken(c.env.DB, input.token, "verify_email");
  try {
    await c.env.DB.batch([
      c.env.DB.prepare("UPDATE users SET email = ? WHERE id = ?").bind(email, userId),
      // un link di recupero partito verso l'indirizzo di prima non vale più
      c.env.DB.prepare("DELETE FROM account_tokens WHERE user_id = ? AND kind = 'reset_password'").bind(userId),
    ]);
  } catch (err) {
    if (String(err).includes("UNIQUE")) throw new ApiError("CONFLICT", "Questa email è già collegata a un altro account.");
    throw err;
  }
  return c.json({ ok: true });
});

authRoutes.post("/login", async (c) => {
  const input = await readJson(c, loginSchema);
  const ip = c.req.header("cf-connecting-ip") ?? "local";
  if (await countLoginAttempt(c.env.DB, ip, input.username)) throw new ApiError("RATE_LIMITED");

  const row = await c.env.DB.prepare(
    `SELECT id, username, display_name, avatar_key, verified_at, password_hash, password_salt, password_iterations, suspended_at
       FROM users WHERE username = ? COLLATE NOCASE`,
  )
    .bind(input.username)
    .first<UserRow & { password_hash: string; password_salt: string; password_iterations: number; suspended_at: number | null }>();

  // Anche se l'utente non esiste calcoliamo un hash, per non rivelarlo dai tempi di risposta.
  const ok = await verifyPassword(
    input.password,
    row ? { hash: row.password_hash, salt: row.password_salt, iterations: row.password_iterations } : DUMMY_CREDENTIALS,
  );
  if (!row || !ok) {
    throw new ApiError("UNAUTHORIZED", "Username o password non corretti.");
  }
  await clearLoginFailures(c.env.DB, ip, input.username);
  // Sospeso dal team (dalla 2.33.0): lo si dice solo a chi ha la password giusta.
  if (row.suspended_at != null) throw new ApiError("FORBIDDEN", "Il tuo account è sospeso. Per chiarimenti scrivi al team di AuraTracker.");
  // App mobile: il token nella risposta (va salvato nel portachiavi), niente cookie.
  if (wantsToken(c)) return c.json({ user: toUserPublic(row), token: await createSession(c, row.id, true) });
  await createSession(c, row.id);
  return c.json({ user: toUserPublic(row) });
});

authRoutes.post("/logout", async (c) => {
  const user = await loadSession(c);
  await destroySession(c, user?.sessionId ?? null);
  return c.json({ ok: true });
});
