import { Hono, type Context } from "hono";
import { changePasswordSchema, changeUsernameSchema, deleteAccountSchema, removeEmailSchema, setEmailSchema, updateMeSchema, usernameSchema } from "../../shared/schemas";
import type { AccountEmail, MeSummary } from "../../shared/types";
import { readJson } from "../lib/validate";
import { pendingVotesCount } from "./posts";
import { ApiError } from "../lib/errors";
import { hitLimit } from "../lib/ratelimit";
import { verifyPassword } from "../lib/crypto";
import { putImage, readImage } from "../services/uploads";
import { replaceAvatar } from "../services/avatar";
import { checkPhoto } from "../services/photoCheck";
import { createAutoReport } from "../services/reports";
import { createAccountToken, requirePassword, setPassword } from "../services/credentials";
import { emailAvailable, sendVerifyEmail } from "../services/email";
import { recordError } from "../services/telegram";
import { myInviteCode } from "../services/invites";
import { deleteAccount } from "../services/accountDelete";
import { destroySession } from "../lib/session";
import { toUserPublic, type AppEnv, type UserRow } from "../types";

export const meRoutes = new Hono<AppEnv>();

meRoutes.get("/", (c) => {
  const { sessionId: _s, ...user } = c.get("user");
  return c.json({ user });
});

/** Il codice del tuo link d'invito (dalla 2.36.0). */
meRoutes.get("/invite", async (c) => c.json({ code: await myInviteCode(c.env.DB, c.get("user").id) }));

/** Riepilogo per la Home: aura totale e votazioni che aspettano il tuo voto. */
meRoutes.get("/summary", async (c) => {
  const me = c.get("user");
  const row = await c.env.DB.prepare("SELECT aura FROM users WHERE id = ?").bind(me.id).first<{ aura: string }>();
  const summary: MeSummary = { aura: row?.aura ?? "0", pendingVotes: await pendingVotesCount(c.env.DB, me.id) };
  return c.json(summary);
});

meRoutes.patch("/", async (c) => {
  const input = await readJson(c, updateMeSchema);
  const { sessionId: _s, ...user } = c.get("user");
  // la descrizione vuota si salva come NULL (dalla 2.31.0); ciò che non arriva resta com'è
  const bio = input.bio === undefined ? undefined : input.bio || null;
  await c.env.DB.prepare(
    "UPDATE users SET display_name = COALESCE(?, display_name), bio = CASE WHEN ? THEN ? ELSE bio END WHERE id = ?",
  )
    .bind(input.displayName ?? null, bio !== undefined ? 1 : 0, bio ?? null, user.id)
    .run();
  return c.json({ user: { ...user, displayName: input.displayName ?? user.displayName }, ...(input.bio !== undefined ? { bio: input.bio } : {}) });
});

// --- Cambio username (dalla 2.11.0) ---------------------------------------------------------------------

/** Lo username è di un altro? (maiuscole indifferenti, come al login; il proprio non conta, così si può cambiare solo una maiuscola) */
async function usernameTaken(db: D1Database, username: string, myId: string) {
  return !!(await db.prepare("SELECT 1 FROM users WHERE username = ? COLLATE NOCASE AND id <> ?").bind(username, myId).first());
}

/** GET /api/me/username-available?u=… — mentre si scrive: formato giusto e libero? */
meRoutes.get("/username-available", async (c) => {
  const me = c.get("user");
  if (await hitLimit(c.env.DB, `username-check:${me.id}`, 120, 10 * 60 * 1000)) throw new ApiError("RATE_LIMITED");
  const parsed = usernameSchema.safeParse(c.req.query("u") ?? "");
  if (!parsed.success) return c.json({ available: false, error: parsed.error.issues[0]?.message ?? "Username non valido." });
  if (parsed.data === me.username) return c.json({ available: false, error: "È già il tuo username." });
  if (await usernameTaken(c.env.DB, parsed.data, me.id)) return c.json({ available: false, error: "Questo username è già in uso." });
  return c.json({ available: true });
});

/**
 * POST /api/me/username { username, password } — cambia lo username dopo aver controllato la password
 * (403 con `fields.password` se è sbagliata: non 401, che nel client vorrebbe dire «sessione scaduta»).
 * Al massimo 10 tentativi all'ora. Gli id non cambiano: amici, post e aura restano.
 */
meRoutes.post("/username", async (c) => {
  const me = c.get("user");
  if (await hitLimit(c.env.DB, `username-change:${me.id}`, 10, 60 * 60 * 1000)) throw new ApiError("RATE_LIMITED");
  const input = await readJson(c, changeUsernameSchema);
  const row = await c.env.DB.prepare("SELECT username, password_hash, password_salt, password_iterations FROM users WHERE id = ?")
    .bind(me.id)
    .first<{ username: string; password_hash: string; password_salt: string; password_iterations: number }>();
  if (!row) throw new ApiError("UNAUTHORIZED");
  const ok = await verifyPassword(input.password, { hash: row.password_hash, salt: row.password_salt, iterations: row.password_iterations });
  if (!ok) throw new ApiError("FORBIDDEN", "La password non è corretta.", { password: "Password non corretta." });
  if (input.username === row.username) throw new ApiError("VALIDATION", "È già il tuo username.", { username: "È già il tuo username." });
  if (await usernameTaken(c.env.DB, input.username, me.id)) {
    throw new ApiError("CONFLICT", "Questo username è già in uso.", { username: "Username già in uso." });
  }
  try {
    await c.env.DB.batch([
      c.env.DB.prepare("UPDATE users SET username = ? WHERE id = ?").bind(input.username, me.id),
      // la bacheca del team ricorda chi ha preso e creato le attività per username dell'app
      c.env.DB.prepare("UPDATE kanban_tasks SET assignee_username = ? WHERE assignee_username = ? COLLATE NOCASE").bind(input.username, row.username),
      c.env.DB.prepare("UPDATE kanban_tasks SET created_by_username = ? WHERE created_by_username = ? COLLATE NOCASE").bind(input.username, row.username),
    ]);
  } catch (err) {
    // due persone che scelgono lo stesso username nello stesso istante: vince la prima (indice unico)
    if (String(err).includes("UNIQUE")) throw new ApiError("CONFLICT", "Questo username è già in uso.", { username: "Username già in uso." });
    throw err;
  }
  const user = await c.env.DB.prepare("SELECT id, username, display_name, avatar_key, verified_at FROM users WHERE id = ?").bind(me.id).first<UserRow>();
  return c.json({ user: toUserPublic(user!) });
});

// --- Password ed email (dalla 2.35.0) -----------------------------------------------------------------------

/** POST /api/me/password { currentPassword, newPassword } — gli altri dispositivi escono, questo resta dentro. */
meRoutes.post("/password", async (c) => {
  const me = c.get("user");
  if (await hitLimit(c.env.DB, `password-change:${me.id}`, 10, 60 * 60 * 1000)) throw new ApiError("RATE_LIMITED");
  const input = await readJson(c, changePasswordSchema);
  await requirePassword(c.env.DB, me.id, input.currentPassword, "currentPassword");
  await setPassword(c.env.DB, me.id, input.newPassword, me.sessionId);
  return c.json({ ok: true });
});

async function emailStatus(c: Context<AppEnv>): Promise<AccountEmail> {
  const id = c.get("user").id;
  const row = await c.env.DB.prepare(
    `SELECT u.email, (SELECT t.email FROM account_tokens t WHERE t.user_id = u.id AND t.kind = 'verify_email' AND t.expires_at > ?) AS pending
       FROM users u WHERE u.id = ?`,
  )
    .bind(Date.now(), id)
    .first<{ email: string | null; pending: string | null }>();
  return { email: row?.email ?? null, pending: row?.pending ?? null, available: emailAvailable(c.env, new URL(c.req.url).origin) };
}

/** GET /api/me/email — la vede solo il proprietario: non sta in nessun'altra risposta. */
meRoutes.get("/email", async (c) => c.json(await emailStatus(c)));

/** POST /api/me/email { email, password } — manda il link di conferma; fino ad allora resta quella di prima. */
meRoutes.post("/email", async (c) => {
  const me = c.get("user");
  const origin = new URL(c.req.url).origin;
  if (!emailAvailable(c.env, origin)) throw new ApiError("CONFLICT", "Le email non sono ancora attive. Riprova più avanti.");
  if (await hitLimit(c.env.DB, `email-change:${me.id}`, 5, 60 * 60 * 1000)) throw new ApiError("RATE_LIMITED");
  const input = await readJson(c, setEmailSchema);
  await requirePassword(c.env.DB, me.id, input.password);
  const token = await createAccountToken(c.env.DB, me.id, "verify_email", input.email);
  try {
    await sendVerifyEmail(c.env, origin, input.email, me.username, token);
  } catch (err) {
    await c.env.DB.prepare("DELETE FROM account_tokens WHERE user_id = ? AND kind = 'verify_email'").bind(me.id).run();
    c.executionCtx.waitUntil(recordError(c.env, "email di conferma", err));
    throw new ApiError("INTERNAL", "Non riesco a mandare l'email. Riprova tra poco.");
  }
  return c.json(await emailStatus(c));
});

/** POST /api/me/email/remove { password } — toglie l'email e i link in giro. */
meRoutes.post("/email/remove", async (c) => {
  const me = c.get("user");
  if (await hitLimit(c.env.DB, `email-remove:${me.id}`, 10, 60 * 60 * 1000)) throw new ApiError("RATE_LIMITED");
  const input = await readJson(c, removeEmailSchema);
  await requirePassword(c.env.DB, me.id, input.password);
  await c.env.DB.batch([
    c.env.DB.prepare("UPDATE users SET email = NULL WHERE id = ?").bind(me.id),
    c.env.DB.prepare("DELETE FROM account_tokens WHERE user_id = ?").bind(me.id),
  ]);
  return c.json(await emailStatus(c));
});

/** POST /api/me/avatar (multipart, campo "file") */
meRoutes.post("/avatar", async (c) => {
  const me = c.get("user");
  if (await hitLimit(c.env.DB, `avatar:${me.id}`, 20, 60 * 60 * 1000)) throw new ApiError("RATE_LIMITED");
  const img = await readImage(c.req.raw);
  const check = await checkPhoto(c.env, img);
  const key = `avatars/${me.id}/${crypto.randomUUID()}.${img.ext}`;
  await putImage(c.env.BUCKET, key, img, me.id);
  const user = await replaceAvatar(c.env, me.id, key, { check });
  if (check.state === "doubt") await createAutoReport(c.env, { kind: "avatar", userId: me.id }, { key, reason: check.reason!, explicit: false }, (p) => c.executionCtx.waitUntil(p));
  return c.json({ user });
});

meRoutes.delete("/avatar", async (c) => c.json({ user: await replaceAvatar(c.env, c.get("user").id, null) }));

/**
 * POST /api/me/delete { password } — elimina l'account e tutto quello che è suo (dalla 2.15.0, `deleteAccount`).
 * Password sbagliata → 403 con `fields.password`, come il cambio username; al massimo 10 tentativi all'ora.
 * Poi la sessione è chiusa (cookie tolto; il token dell'app non vale più perché la sessione non c'è).
 */
meRoutes.post("/delete", async (c) => {
  const me = c.get("user");
  if (await hitLimit(c.env.DB, `account-delete:${me.id}`, 10, 60 * 60 * 1000)) throw new ApiError("RATE_LIMITED");
  const input = await readJson(c, deleteAccountSchema);
  const row = await c.env.DB.prepare("SELECT password_hash, password_salt, password_iterations FROM users WHERE id = ?")
    .bind(me.id)
    .first<{ password_hash: string; password_salt: string; password_iterations: number }>();
  if (!row) throw new ApiError("UNAUTHORIZED");
  const ok = await verifyPassword(input.password, { hash: row.password_hash, salt: row.password_salt, iterations: row.password_iterations });
  if (!ok) throw new ApiError("FORBIDDEN", "La password non è corretta.", { password: "Password non corretta." });
  await deleteAccount(c.env, me.id, (p) => c.executionCtx.waitUntil(p));
  await destroySession(c, null);
  return c.json({ ok: true });
});
