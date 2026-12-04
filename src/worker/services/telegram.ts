/**
 * Bot Telegram per tenere d'occhio l'app (dalla 1.6.0).
 *
 * - Avvisa nella chat dell'amministratore quando si iscrive qualcuno (con i traguardi), quando il Worker
 *   ha un errore non gestito (dalla 1.9.0, al massimo uno ogni 10 minuti) e ogni mattina con un riepilogo.
 * - Risponde ai comandi di BOT_COMMANDS solo in quella chat.
 *
 * Segreti del Worker (tutti facoltativi: senza, il bot è spento e l'app funziona come prima):
 * - TELEGRAM_BOT_TOKEN: il token dato da @BotFather;
 * - TELEGRAM_CHAT_ID: la chat che riceve avvisi e può usare i comandi (si scopre scrivendo /id al bot);
 * - TELEGRAM_WEBHOOK_SECRET: stringa casuale che Telegram rimanda in ogni chiamata al webhook.
 *
 * Chat autorizzate senza terminale (dalla 2.4.2): TELEGRAM_CHAT_IDS in "vars" di wrangler.jsonc, id separati da virgola.
 * Se non è vuota è l'elenco completo e TELEGRAM_CHAT_ID viene ignorato; vuota, vale TELEGRAM_CHAT_ID (anche con più id).
 * Gli id non sono segreti (un id da solo non permette di scrivere in quella chat). Avvisi e comandi valgono per tutte.
 * (Nella 2.1.1–2.4.1 c'era TELEGRAM_EXTRA_CHAT_IDS, che si sommava al segreto.)
 */
import { compareAura, formatFull } from "../../shared/aura";
import { boardSummaryLine, handleKanbanButton, handleKanbanCommand, type BotReply, type InlineKeyboard, type TelegramUser } from "./kanban";
import { personSql } from "./posts";

export type TelegramEnv = Env & {
  TELEGRAM_BOT_TOKEN?: string;
  TELEGRAM_CHAT_ID?: string;
  TELEGRAM_WEBHOOK_SECRET?: string;
  TELEGRAM_CHAT_IDS?: string;
};

const HOUR = 60 * 60 * 1000;
const DAY = 24 * HOUR;

/** Il cron del riepilogo del mattino (07:00 UTC: le 8 in inverno, le 9 d'estate). Deve stare anche in wrangler.jsonc. */
export const DAILY_SUMMARY_CRON = "0 7 * * *";

/** I comandi della bacheca (services/kanban.ts): nell'aiuto stanno in una sezione loro. */
const KANBAN_COMMANDS = new Set(["bacheca", "nuovo", "prendo", "fatto", "lascio", "assegna", "priorita", "etichetta", "etichette", "elimina"]);

export const BOT_COMMANDS = [
  { command: "bacheca", description: "Bacheca del team (filtri: /bacheca #bug, /bacheca urgente)" },
  { command: "nuovo", description: "Nuova attività (es. /nuovo Sistemare il login #bug !alta)" },
  { command: "prendo", description: "Prendi un'attività (es. /prendo 7)" },
  { command: "fatto", description: "Segna un'attività come fatta (es. /fatto 7)" },
  { command: "lascio", description: "Rimetti un'attività in Da fare (es. /lascio 7)" },
  { command: "assegna", description: "Dai un'attività a qualcuno (es. /assegna 7 @marco)" },
  { command: "priorita", description: "Priorità di un'attività (es. /priorita 7 urgente)" },
  { command: "etichetta", description: "Metti o togli un'etichetta (es. /etichetta 7 bug)" },
  { command: "etichette", description: "Elenco, nuova o elimina (es. /etichette nuova android)" },
  { command: "elimina", description: "Elimina un'attività (es. /elimina 7)" },
  { command: "stato", description: "Numeri dell'app: utenti, post, attività" },
  { command: "settimana", description: "Andamento degli ultimi 7 giorni, giorno per giorno" },
  { command: "salute", description: "Controlli: database, cron, code, errori" },
  { command: "errori", description: "Ultimi errori del Worker" },
  { command: "utenti", description: "Ultimi iscritti (es. /utenti 20)" },
  { command: "utente", description: "Scheda di un utente (es. /utente @mario)" },
  { command: "cerca", description: "Cerca utenti per nome o username (es. /cerca mar)" },
  { command: "attivi", description: "Chi ha fatto più cose negli ultimi 7 giorni" },
  { command: "soli", description: "Iscritti che non hanno ancora amici" },
  { command: "classifica", description: "Le 10 aure più alte e le 3 più basse" },
  { command: "post", description: "Ultimi post pubblicati" },
  { command: "gruppi", description: "I gruppi più numerosi" },
  { command: "id", description: "Il chat id di questa chat" },
  { command: "aiuto", description: "Elenco dei comandi" },
] as const;

/**
 * Le chat dell'amministratore: ricevono gli avvisi e possono usare i comandi. Senza doppioni.
 * TELEGRAM_CHAT_IDS (wrangler.jsonc), se non è vuota, sostituisce del tutto il segreto TELEGRAM_CHAT_ID.
 */
export function adminChatIds(env: TelegramEnv): string[] {
  const parse = (value: string | undefined) =>
    (value ?? "")
      .split(",")
      .map((id) => id.trim())
      .filter((id) => id !== "");
  const fromConfig = parse(env.TELEGRAM_CHAT_IDS);
  return [...new Set(fromConfig.length ? fromConfig : parse(env.TELEGRAM_CHAT_ID))];
}

export function telegramEnabled(env: TelegramEnv): boolean {
  return Boolean(env.TELEGRAM_BOT_TOKEN) && adminChatIds(env).length > 0;
}

/** Le risposte usano parse_mode HTML: tutto ciò che scrivono gli utenti va protetto. */
export function escapeHtml(text: string): string {
  return text.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");
}

const dateFormatter = new Intl.DateTimeFormat("it-IT", {
  timeZone: "Europe/Rome",
  day: "2-digit",
  month: "2-digit",
  year: "2-digit",
  hour: "2-digit",
  minute: "2-digit",
});

export function formatDate(ms: number): string {
  return dateFormatter.format(new Date(ms));
}

function truncate(text: string, max: number): string {
  const clean = text.replace(/\s+/g, " ").trim();
  return clean.length > max ? `${clean.slice(0, max - 1)}…` : clean;
}

/**
 * Invia un messaggio a tutte le chat dell'amministratore. Non lancia mai: il monitoraggio non deve rompere l'app.
 * Restituisce true se almeno una chat l'ha ricevuto.
 */
export async function sendTelegram(env: TelegramEnv, text: string): Promise<boolean> {
  if (!telegramEnabled(env)) return false;
  const results = await Promise.all(adminChatIds(env).map((chatId) => sendTelegramTo(env, chatId, text)));
  return results.some(Boolean);
}

/** Invia un messaggio a una chat qualsiasi (le risposte ai comandi). Registra nei log ogni errore di Telegram. */
export async function sendTelegramTo(env: TelegramEnv, chatId: string | number, text: string, keyboard?: InlineKeyboard): Promise<boolean> {
  return telegramApi(env, "sendMessage", messageBody(chatId, { text, keyboard }));
}

/** Il corpo di sendMessage (ed editMessageText): HTML, niente anteprime dei link, pulsanti se ci sono. */
export function messageBody(chatId: string | number, reply: BotReply) {
  return {
    chat_id: chatId,
    text: reply.text,
    parse_mode: "HTML",
    link_preview_options: { is_disabled: true },
    ...(reply.keyboard ? { reply_markup: { inline_keyboard: reply.keyboard } } : {}),
  };
}

/** Chiama un metodo dell'API di Telegram. Non lancia mai; registra nei log ogni errore. */
export async function telegramApi(env: TelegramEnv, method: string, body: unknown): Promise<boolean> {
  if (!env.TELEGRAM_BOT_TOKEN) return false;
  try {
    const res = await fetch(`https://api.telegram.org/bot${env.TELEGRAM_BOT_TOKEN.trim()}/${method}`, {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify(body),
    });
    if (!res.ok) console.error(`Telegram: ${method} fallito`, res.status, await res.text());
    return res.ok;
  } catch (err) {
    console.error(`Telegram: ${method} fallito`, err);
    return false;
  }
}

/** Gli aggiornamenti che il webhook deve ricevere: i messaggi e, dalla 2.3.0, i tocchi sui pulsanti della bacheca. */
export const WEBHOOK_UPDATES = ["message", "callback_query"];

/**
 * Dopo ogni deploy riallinea, una volta sola, quello che Telegram sa del bot:
 * - il webhook (indirizzo, segreto, tipi di aggiornamento) quando cambia WEBHOOK_UPDATES (dalla 2.3.0);
 * - l'elenco dei comandi del «/» quando cambia BOT_COMMANDS (dalla 2.4.2: prima solo con /aiuto e col riepilogo,
 *   e dopo la 2.3.0 i comandi della bacheca non comparivano).
 * Così non serve rilanciare scripts/telegram-webhook.mjs. La chiama il webhook stesso, che conosce il proprio indirizzo.
 * Quello già mandato lo ricorda in monitor_state (webhook_updates, bot_commands).
 */
export async function ensureBotSetup(env: TelegramEnv, requestUrl: string): Promise<void> {
  if (!env.TELEGRAM_BOT_TOKEN || !env.TELEGRAM_WEBHOOK_SECRET) return;
  const wantedUpdates = WEBHOOK_UPDATES.join(",");
  const wantedCommands = JSON.stringify(BOT_COMMANDS);
  try {
    const { results } = await env.DB.prepare("SELECT key, value FROM monitor_state WHERE key IN ('webhook_updates', 'bot_commands')").all<{
      key: string;
      value: string;
    }>();
    const sent = new Map(results.map((r) => [r.key, r.value]));
    if (sent.get("webhook_updates") !== wantedUpdates) {
      const url = new URL(requestUrl);
      const ok = await telegramApi(env, "setWebhook", {
        url: `${url.origin}${url.pathname}`,
        secret_token: env.TELEGRAM_WEBHOOK_SECRET.trim(),
        allowed_updates: WEBHOOK_UPDATES,
      });
      if (ok) await saveState(env.DB, "webhook_updates", wantedUpdates);
    }
    if (sent.get("bot_commands") !== wantedCommands && (await syncCommands(env))) {
      await saveState(env.DB, "bot_commands", wantedCommands);
    }
  } catch (err) {
    console.error("Telegram: bot non riallineato", err);
  }
}

async function saveState(db: D1Database, key: string, value: string) {
  await db.prepare("INSERT INTO monitor_state (key, value) VALUES (?1, ?2) ON CONFLICT (key) DO UPDATE SET value = ?2").bind(key, value).run();
}

// ---------------------------------------------------------------------------
// Avvisi
// ---------------------------------------------------------------------------

export async function notifyNewUser(env: TelegramEnv, user: { username: string; displayName: string }) {
  if (!telegramEnabled(env)) return;
  const total = (await env.DB.prepare("SELECT COUNT(*) AS n FROM users").first<{ n: number }>())?.n;
  let text = `🆕 <b>Nuovo utente</b>\n${escapeHtml(user.displayName)} (@${escapeHtml(user.username)})\nOra siete in ${total ?? "?"}.`;
  if (total && isMilestone(total)) text += `\n\n🎉 <b>Traguardo: ${total} utenti!</b>`;
  await sendTelegram(env, text);
}

/** 10, 25, 50, 100, 250, 500, 1000, poi ogni mille. */
export function isMilestone(n: number): boolean {
  return [10, 25, 50, 100, 250, 500].includes(n) || (n >= 1000 && n % 1000 === 0);
}

/** Errore non gestito: lo salva e avvisa su Telegram, al massimo una volta ogni 10 minuti. Non lancia mai. */
export async function recordError(env: TelegramEnv, source: string, err: unknown, now = Date.now()) {
  const message = truncate(err instanceof Error ? `${err.name}: ${err.message}` : String(err), 500);
  try {
    await env.DB.batch([
      env.DB.prepare("INSERT INTO monitor_errors (at, source, message) VALUES (?, ?, ?)").bind(now, truncate(source, 200), message),
      env.DB.prepare("INSERT OR IGNORE INTO monitor_state (key, value) VALUES ('error_alert_at', '0')"),
    ]);
    if (!telegramEnabled(env)) return;
    // Compare-and-set: con tanti errori insieme parte un avviso solo.
    const claimed = await env.DB.prepare(
      "UPDATE monitor_state SET value = ?1 WHERE key = 'error_alert_at' AND CAST(value AS INTEGER) <= ?2",
    )
      .bind(String(now), now - ERROR_ALERT_PAUSE)
      .run();
    if (!claimed.meta.changes) return;
    const lastHour = await count(env.DB, "SELECT COUNT(*) AS n FROM monitor_errors WHERE at > ?", now - HOUR);
    await sendTelegram(
      env,
      `⚠️ <b>Errore nel Worker</b>\n<code>${escapeHtml(truncate(source, 200))}</code>\n${escapeHtml(message)}\n\nErrori nell'ultima ora: ${lastHour}. Per 10 minuti non ne avviso altri: li trovi con /errori.`,
    );
  } catch (e) {
    console.error("Monitoraggio: errore non registrato", e);
  }
}

const ERROR_ALERT_PAUSE = 10 * 60 * 1000;

/** Fine di un giro del cron delle 5: /salute e il riepilogo controllano che giri. Pulisce anche gli errori vecchi. */
export async function markCronRun(db: D1Database, now = Date.now()) {
  await db.batch([
    db.prepare("INSERT INTO monitor_state (key, value) VALUES ('cron_last_run', ?1) ON CONFLICT (key) DO UPDATE SET value = ?1").bind(String(now)),
    db.prepare("DELETE FROM monitor_errors WHERE at < ?").bind(now - 30 * DAY),
  ]);
}

export async function sendDailySummary(env: TelegramEnv, now = Date.now()) {
  if (!telegramEnabled(env)) return;
  await syncCommands(env);
  const since = now - DAY;
  const newUsers = await env.DB.prepare("SELECT username, display_name FROM users WHERE created_at > ? ORDER BY created_at")
    .bind(since)
    .all<{ username: string; display_name: string }>();
  let text = `☀️ <b>Riepilogo delle ultime 24 ore</b>\n\n${await buildStats(env.DB, now)}`;
  const problems = await healthProblems(env, now);
  text += problems.length ? `\n\n⚠️ <b>Da controllare</b>\n${problems.map((p) => `• ${p}`).join("\n")}` : "\n\n✅ Nessun problema rilevato.";
  const board = await boardSummaryLine(env.DB);
  if (board) text += `\n\n${board}`;
  if (newUsers.results.length) {
    text += `\n\n<b>Iscritti nelle 24 ore</b>\n${newUsers.results
      .map((u) => `• ${escapeHtml(u.display_name)} (@${escapeHtml(u.username)})`)
      .join("\n")}`;
  }
  await sendTelegram(env, text);
}

// ---------------------------------------------------------------------------
// Comandi
// ---------------------------------------------------------------------------

async function count(db: D1Database, sql: string, ...params: unknown[]): Promise<number> {
  const row = await db
    .prepare(sql)
    .bind(...params)
    .first<{ n: number }>();
  return row?.n ?? 0;
}

export async function buildStats(db: D1Database, now = Date.now()): Promise<string> {
  const d1 = now - DAY;
  const d7 = now - 7 * DAY;
  const [users, users1, users7, posts, posts1, posts7, votes1, comments1, friends1, active1, active7, devices, groups] = await Promise.all([
    count(db, "SELECT COUNT(*) AS n FROM users"),
    count(db, "SELECT COUNT(*) AS n FROM users WHERE created_at > ?", d1),
    count(db, "SELECT COUNT(*) AS n FROM users WHERE created_at > ?", d7),
    count(db, "SELECT COUNT(*) AS n FROM feed_posts WHERE archived_at IS NULL"),
    count(db, "SELECT COUNT(*) AS n FROM feed_posts WHERE created_at > ?", d1),
    count(db, "SELECT COUNT(*) AS n FROM feed_posts WHERE created_at > ?", d7),
    count(db, "SELECT COUNT(*) AS n FROM feed_votes WHERE updated_at > ?", d1),
    count(db, "SELECT COUNT(*) AS n FROM feed_comments WHERE created_at > ?", d1),
    count(db, "SELECT COUNT(*) AS n FROM friendships WHERE status = 'accepted' AND accepted_at > ?", d1),
    count(db, ACTIVE_SQL, d1),
    count(db, ACTIVE_SQL, d7),
    count(db, "SELECT COUNT(*) AS n FROM push_subscriptions"),
    count(db, "SELECT COUNT(*) AS n FROM groups"),
  ]);
  return [
    `👥 <b>Utenti:</b> ${users} (+${users1} in 24 ore, +${users7} in 7 giorni)`,
    `🔥 <b>Attivi:</b> ${active1} in 24 ore, ${active7} in 7 giorni`,
    `📝 <b>Post:</b> ${posts} della stagione (+${posts1} in 24 ore, +${posts7} in 7 giorni)`,
    `✨ <b>Aura data</b> in 24 ore: ${votes1} volte`,
    `💬 <b>Commenti</b> in 24 ore: ${comments1}`,
    `🤝 <b>Nuove amicizie</b> in 24 ore: ${friends1}`,
    `🔔 <b>Dispositivi con le push:</b> ${devices}`,
    `🏆 <b>Gruppi:</b> ${groups}`,
  ].join("\n");
}

/** Chi ha scritto un post, dato aura, commentato o reagito dopo `?1`. */
const ACTIVE_SQL = `SELECT COUNT(*) AS n FROM (
  SELECT author_id AS u FROM feed_posts WHERE created_at > ?1
  UNION SELECT user_id FROM feed_votes WHERE updated_at > ?1
  UNION SELECT author_id FROM feed_comments WHERE created_at > ?1
  UNION SELECT user_id FROM feed_reactions WHERE created_at > ?1
)`;

export async function buildRecentUsers(db: D1Database, limit = 10): Promise<string> {
  const n = Math.min(Math.max(Math.trunc(limit) || 10, 1), 50);
  const rows = await db
    .prepare("SELECT username, display_name, created_at FROM users ORDER BY created_at DESC LIMIT ?")
    .bind(n)
    .all<{ username: string; display_name: string; created_at: number }>();
  if (!rows.results.length) return "Ancora nessun utente.";
  return `<b>Ultimi ${rows.results.length} iscritti</b>\n${rows.results
    .map((u) => `• ${formatDate(u.created_at)} · ${escapeHtml(u.display_name)} (@${escapeHtml(u.username)})`)
    .join("\n")}`;
}

export async function buildUserInfo(db: D1Database, rawUsername: string): Promise<string> {
  const username = rawUsername.trim().replace(/^@/, "");
  if (!username) return "Scrivi l'username, per esempio: /utente @mario";
  const u = await db
    .prepare("SELECT id, username, display_name, aura, created_at FROM users WHERE username = ? COLLATE NOCASE")
    .bind(username)
    .first<{ id: string; username: string; display_name: string; aura: string; created_at: number }>();
  if (!u) return `Nessun utente @${escapeHtml(username)}.`;
  const [friends, about, written, given, lastSession, devices] = await Promise.all([
    count(db, "SELECT COUNT(*) AS n FROM friendships WHERE status = 'accepted' AND (user_a = ?1 OR user_b = ?1)", u.id),
    count(db, `SELECT COUNT(*) AS n FROM feed_posts p WHERE ${personSql("?1")} AND p.archived_at IS NULL`, u.id),
    count(db, `SELECT COUNT(*) AS n FROM feed_posts p WHERE p.author_id = ?1 AND NOT ${personSql("?1")} AND p.archived_at IS NULL`, u.id),
    count(db, "SELECT COUNT(*) AS n FROM feed_votes WHERE user_id = ?", u.id),
    db.prepare("SELECT MAX(created_at) AS t FROM sessions WHERE user_id = ?").bind(u.id).first<{ t: number | null }>(),
    count(db, "SELECT COUNT(*) AS n FROM push_subscriptions WHERE user_id = ?", u.id),
  ]);
  return [
    `👤 <b>${escapeHtml(u.display_name)}</b> (@${escapeHtml(u.username)})`,
    `Aura: <b>${formatFull(u.aura, true)}</b>`,
    `Iscritto il ${formatDate(u.created_at)}`,
    `Ultimo accesso: ${lastSession?.t ? formatDate(lastSession.t) : "nessuna sessione attiva"}`,
    `Amici: ${friends} · post su di lui/lei: ${about} · scritti su altri: ${written}`,
    `Aura data: ${given} volte · push: ${devices ? `sì (${devices})` : "no"}`,
  ].join("\n");
}

export async function buildLeaderboard(db: D1Database): Promise<string> {
  const rows = await db.prepare("SELECT username, display_name, aura FROM users").all<{ username: string; display_name: string; aura: string }>();
  if (!rows.results.length) return "Ancora nessun utente.";
  const sorted = [...rows.results].sort((a, b) => compareAura(b.aura, a.aura));
  const line = (u: (typeof sorted)[number], i: number) =>
    `${i + 1}. ${escapeHtml(u.display_name)} (@${escapeHtml(u.username)}) · ${formatFull(u.aura, true)}`;
  let text = `🏆 <b>Classifica generale</b>\n${sorted.slice(0, 10).map(line).join("\n")}`;
  if (sorted.length > 13) {
    text += `\n…\n${sorted
      .slice(-3)
      .map((u, i) => line(u, sorted.length - 3 + i))
      .join("\n")}`;
  }
  return text;
}

export async function buildRecentPosts(db: D1Database, limit = 5): Promise<string> {
  const rows = await db
    .prepare(
      `SELECT p.body, p.created_at, p.image_key, a.username AS author, t.username AS target,
              (SELECT COUNT(*) FROM feed_votes v WHERE v.post_id = p.id) AS votes,
              (SELECT COUNT(*) FROM feed_post_people pp WHERE pp.post_id = p.id) AS others
         FROM feed_posts p
         JOIN users a ON a.id = p.author_id
         JOIN users t ON t.id = p.target_user_id
        WHERE p.archived_at IS NULL
        ORDER BY p.created_at DESC LIMIT ?`,
    )
    .bind(limit)
    .all<{ body: string; created_at: number; image_key: string | null; author: string; target: string; votes: number; others: number }>();
  if (!rows.results.length) return "Ancora nessun post in questa stagione.";
  return `<b>Ultimi post</b>\n${rows.results
    .map((p) => {
      const others = p.others ? ` e altri ${p.others}` : "";
      const who = p.author === p.target && !p.others ? `@${escapeHtml(p.author)} su di sé` : `@${escapeHtml(p.author)} su @${escapeHtml(p.target)}${others}`;
      const media = p.image_key ? " 📷" : "";
      return `• ${formatDate(p.created_at)} · ${who}${media} · ${p.votes} aura\n  «${escapeHtml(truncate(p.body, 120))}»`;
    })
    .join("\n")}`;
}

// --- Salute -----------------------------------------------------------------

interface Health {
  dbMs: number;
  cronLastRun: number | null;
  pendingContributions: number;
  pendingPush: number;
  orphanUploads: number;
  errors24h: number;
  lastError: { at: number; source: string; message: string } | null;
  pushConfigured: boolean;
}

async function readHealth(env: TelegramEnv, now: number): Promise<Health> {
  const db = env.DB;
  const t0 = Date.now();
  await db.prepare("SELECT 1").first();
  const dbMs = Date.now() - t0;
  const [cron, pendingVotes, pendingShares, pendingPush, orphanUploads, errors24h, lastError] = await Promise.all([
    db.prepare("SELECT value FROM monitor_state WHERE key = 'cron_last_run'").first<{ value: string }>(),
    count(
      db,
      `SELECT COUNT(*) AS n FROM feed_votes v JOIN feed_posts p ON p.id = v.post_id
        WHERE p.status = 'open' AND p.archived_at IS NULL AND v.applied IS NOT v.value`,
    ),
    count(
      db,
      `SELECT COUNT(*) AS n FROM feed_vote_shares s JOIN feed_posts p ON p.id = s.post_id
        WHERE p.status = 'open' AND p.archived_at IS NULL AND (s.applied IS NOT s.value OR s.value = '0')`,
    ),
    count(db, "SELECT COUNT(*) AS n FROM user_notifications WHERE pushed_at IS NULL AND created_at < ?", now - 10 * 60 * 1000),
    count(db, "SELECT COUNT(*) AS n FROM uploads WHERE attached_at IS NULL AND created_at < ?", now - 2 * DAY),
    count(db, "SELECT COUNT(*) AS n FROM monitor_errors WHERE at > ?", now - DAY),
    db.prepare("SELECT at, source, message FROM monitor_errors ORDER BY at DESC LIMIT 1").first<{ at: number; source: string; message: string }>(),
  ]);
  return {
    dbMs,
    cronLastRun: cron ? Number(cron.value) : null,
    pendingContributions: pendingVotes + pendingShares,
    pendingPush,
    orphanUploads,
    errors24h,
    lastError: lastError ?? null,
    pushConfigured: Boolean((env as TelegramEnv & { VAPID_PRIVATE_KEY?: string }).VAPID_PRIVATE_KEY),
  };
}

function minutesAgo(ms: number, now: number): string {
  const min = Math.max(0, Math.round((now - ms) / 60000));
  if (min < 60) return `${min} min fa`;
  const h = Math.floor(min / 60);
  return h < 48 ? `${h} ore fa` : `${Math.floor(h / 24)} giorni fa`;
}

/** Le cose che non vanno, in parole: vuoto se è tutto a posto. */
function problemsOf(h: Health, now: number): string[] {
  const out: string[] = [];
  if (h.cronLastRun === null) out.push("il cron non ha ancora registrato nessun giro");
  else if (now - h.cronLastRun > 15 * 60 * 1000) out.push(`il cron non gira da ${minutesAgo(h.cronLastRun, now).replace(" fa", "")}`);
  if (h.pendingContributions > 0) out.push(`${h.pendingContributions} aggiunte di aura non ancora sommate`);
  if (h.pendingPush > 0) out.push(`${h.pendingPush} notifiche push ferme da più di 10 minuti`);
  if (h.orphanUploads > 0) out.push(`${h.orphanUploads} foto mai pubblicate non ancora cancellate`);
  if (h.errors24h > 0) out.push(`${h.errors24h} errori nelle ultime 24 ore (/errori)`);
  if (h.dbMs > 1000) out.push(`database lento (${h.dbMs} ms)`);
  return out;
}

export async function healthProblems(env: TelegramEnv, now = Date.now()): Promise<string[]> {
  return problemsOf(await readHealth(env, now), now);
}

export async function buildHealth(env: TelegramEnv, now = Date.now()): Promise<string> {
  const h = await readHealth(env, now);
  const problems = problemsOf(h, now);
  const ok = (good: boolean) => (good ? "✅" : "⚠️");
  const lines = [
    `🩺 <b>Salute di AuraTracker</b>`,
    "",
    `${ok(h.dbMs <= 1000)} Database: risponde in ${h.dbMs} ms`,
    `${ok(h.cronLastRun !== null && now - h.cronLastRun <= 15 * 60 * 1000)} Cron: ${h.cronLastRun ? `ultimo giro ${minutesAgo(h.cronLastRun, now)}` : "nessun giro registrato"}`,
    `${ok(h.pendingContributions === 0)} Aggiunte di aura da sommare: ${h.pendingContributions}`,
    `${ok(h.pendingPush === 0)} Push ferme da più di 10 minuti: ${h.pendingPush}`,
    `${ok(h.orphanUploads === 0)} Foto mai pubblicate da cancellare: ${h.orphanUploads}`,
    `${ok(h.errors24h === 0)} Errori nelle 24 ore: ${h.errors24h}`,
    `${h.pushConfigured ? "✅ Push: chiave VAPID presente" : "⚠️ Push: manca la chiave VAPID"}`,
  ];
  if (h.lastError) {
    lines.push("", `Ultimo errore ${minutesAgo(h.lastError.at, now)}:`, `<code>${escapeHtml(h.lastError.source)}</code> ${escapeHtml(truncate(h.lastError.message, 200))}`);
  }
  lines.push("", problems.length ? `Da controllare: ${problems.length}` : "Tutto a posto.");
  lines.push(`Versione ${appVersion()}${typeof __BUILD_TIME__ !== "undefined" ? ` · build ${formatDate(Date.parse(__BUILD_TIME__))}` : ""}`);
  return lines.join("\n");
}

export async function buildErrors(db: D1Database, now = Date.now()): Promise<string> {
  const rows = await db
    .prepare("SELECT at, source, message FROM monitor_errors ORDER BY at DESC LIMIT 10")
    .all<{ at: number; source: string; message: string }>();
  if (!rows.results.length) return "✅ Nessun errore registrato negli ultimi 30 giorni.";
  return `⚠️ <b>Ultimi errori</b>\n${rows.results
    .map((e) => `• ${formatDate(e.at)} (${minutesAgo(e.at, now)})\n  <code>${escapeHtml(e.source)}</code> ${escapeHtml(truncate(e.message, 200))}`)
    .join("\n")}`;
}

// --- Andamento, attività, ricerca ------------------------------------------

const dayPartsFormatter = new Intl.DateTimeFormat("en-GB", {
  timeZone: "Europe/Rome",
  hour: "2-digit",
  minute: "2-digit",
  second: "2-digit",
  hourCycle: "h23",
});
const dayLabelFormatter = new Intl.DateTimeFormat("it-IT", { timeZone: "Europe/Rome", weekday: "short", day: "2-digit", month: "2-digit" });

/** La mezzanotte (ora italiana) del giorno di `ms`. Nei giorni del cambio d'ora può sbagliare di un'ora: va bene per le statistiche. */
export function romeMidnight(ms: number): number {
  const parts = Object.fromEntries(dayPartsFormatter.formatToParts(new Date(ms)).map((p) => [p.type, p.value]));
  const sinceMidnight = (Number(parts.hour) * 3600 + Number(parts.minute) * 60 + Number(parts.second)) * 1000 + (ms % 1000);
  return ms - sinceMidnight;
}

export async function buildWeek(db: D1Database, now = Date.now()): Promise<string> {
  const today = romeMidnight(now);
  // Sette giorni, da sei giorni fa a oggi; i confini dei giorni ricalcolati a mezzogiorno per stare lontani dal cambio d'ora.
  const starts = Array.from({ length: 7 }, (_, i) => romeMidnight(today - (6 - i) * DAY + 12 * HOUR));
  const ranges = starts.map((start, i) => [start, starts[i + 1] ?? now + 1] as const);
  const queries = [
    "SELECT COUNT(*) AS n FROM users WHERE created_at >= ?1 AND created_at < ?2",
    "SELECT COUNT(*) AS n FROM feed_posts WHERE created_at >= ?1 AND created_at < ?2",
    "SELECT COUNT(*) AS n FROM feed_votes WHERE updated_at >= ?1 AND updated_at < ?2",
    `SELECT COUNT(*) AS n FROM (
       SELECT author_id AS u FROM feed_posts WHERE created_at >= ?1 AND created_at < ?2
       UNION SELECT user_id FROM feed_votes WHERE updated_at >= ?1 AND updated_at < ?2
       UNION SELECT author_id FROM feed_comments WHERE created_at >= ?1 AND created_at < ?2
       UNION SELECT user_id FROM feed_reactions WHERE created_at >= ?1 AND created_at < ?2)`,
  ];
  const results = await db.batch<{ n: number }>(ranges.flatMap(([a, b]) => queries.map((q) => db.prepare(q).bind(a, b))));
  const value = (day: number, q: number) => results[day * queries.length + q]?.results[0]?.n ?? 0;
  const rows = ranges.map(([start], d) => {
    const label = dayLabelFormatter.format(new Date(start + 12 * HOUR)).replace(",", "");
    return `${label.padEnd(10)} ${String(value(d, 0)).padStart(4)} ${String(value(d, 1)).padStart(5)} ${String(value(d, 2)).padStart(5)} ${String(value(d, 3)).padStart(6)}`;
  });
  const total = (q: number) => ranges.reduce((sum, _, d) => sum + value(d, q), 0);
  return [
    "📈 <b>Ultimi 7 giorni</b>",
    "<pre>",
    `${"giorno".padEnd(10)} ${"iscr".padStart(4)} ${"post".padStart(5)} ${"aura".padStart(5)} ${"attivi".padStart(6)}`,
    ...rows,
    `${"totale".padEnd(10)} ${String(total(0)).padStart(4)} ${String(total(1)).padStart(5)} ${String(total(2)).padStart(5)}`,
    "</pre>",
  ].join("\n");
}

export async function buildMostActive(db: D1Database, now = Date.now()): Promise<string> {
  const rows = await db
    .prepare(
      `SELECT u.username, u.display_name, COUNT(*) AS n,
              SUM(a.kind = 'p') AS posts, SUM(a.kind = 'v') AS votes, SUM(a.kind = 'c') AS comments
         FROM (
           SELECT author_id AS uid, 'p' AS kind FROM feed_posts WHERE created_at > ?1
           UNION ALL SELECT user_id, 'v' FROM feed_votes WHERE updated_at > ?1
           UNION ALL SELECT author_id, 'c' FROM feed_comments WHERE created_at > ?1
           UNION ALL SELECT user_id, 'r' FROM feed_reactions WHERE created_at > ?1
         ) a JOIN users u ON u.id = a.uid
        GROUP BY u.id ORDER BY n DESC LIMIT 10`,
    )
    .bind(now - 7 * DAY)
    .all<{ username: string; display_name: string; n: number; posts: number; votes: number; comments: number }>();
  if (!rows.results.length) return "Nessuna attività negli ultimi 7 giorni.";
  return `🔥 <b>I più attivi (7 giorni)</b>\n${rows.results
    .map((u, i) => `${i + 1}. ${escapeHtml(u.display_name)} (@${escapeHtml(u.username)}) · ${u.n} azioni (${u.posts} post, ${u.votes} aura, ${u.comments} commenti)`)
    .join("\n")}`;
}

export async function buildLonely(db: D1Database, now = Date.now()): Promise<string> {
  const lonely = `FROM users u WHERE NOT EXISTS (
      SELECT 1 FROM friendships f WHERE f.status = 'accepted' AND (f.user_a = u.id OR f.user_b = u.id))`;
  const [total, pending, rows] = await Promise.all([
    count(db, `SELECT COUNT(*) AS n ${lonely}`),
    count(
      db,
      `SELECT COUNT(*) AS n ${lonely} AND EXISTS (
         SELECT 1 FROM friendships f WHERE f.status <> 'accepted' AND (f.user_a = u.id OR f.user_b = u.id))`,
    ),
    db
      .prepare(`SELECT u.username, u.display_name, u.created_at ${lonely} ORDER BY u.created_at DESC LIMIT 15`)
      .all<{ username: string; display_name: string; created_at: number }>(),
  ]);
  if (!total) return "🤝 Tutti gli iscritti hanno almeno un amico.";
  return `🫥 <b>Iscritti senza amici: ${total}</b> (${pending} con una richiesta in sospeso)\n${rows.results
    .map((u) => `• ${escapeHtml(u.display_name)} (@${escapeHtml(u.username)}) · iscritto ${minutesAgo(u.created_at, now)}`)
    .join("\n")}${total > rows.results.length ? "\n…" : ""}`;
}

export async function buildSearch(db: D1Database, rawQuery: string): Promise<string> {
  const query = rawQuery.trim().replace(/^@/, "");
  if (query.length < 2) return "Scrivi almeno due lettere, per esempio: /cerca mar";
  const like = `%${query.replace(/[\\%_]/g, (ch) => `\\${ch}`)}%`;
  const rows = await db
    .prepare(
      `SELECT username, display_name, aura, created_at FROM users
        WHERE username LIKE ?1 ESCAPE '\\' OR display_name LIKE ?1 ESCAPE '\\'
        ORDER BY created_at DESC LIMIT 15`,
    )
    .bind(like)
    .all<{ username: string; display_name: string; aura: string; created_at: number }>();
  if (!rows.results.length) return `Nessun utente trovato per «${escapeHtml(query)}».`;
  return `🔎 <b>Risultati per «${escapeHtml(query)}»</b>\n${rows.results
    .map((u) => `• ${escapeHtml(u.display_name)} (@${escapeHtml(u.username)}) · ${formatFull(u.aura, true)} · dal ${formatDate(u.created_at).split(",")[0]}`)
    .join("\n")}\n\nPer la scheda: /utente @username`;
}

export async function buildGroups(db: D1Database): Promise<string> {
  const rows = await db
    .prepare(
      `SELECT g.name, g.emoji, g.created_at, COUNT(m.user_id) AS members
         FROM groups g LEFT JOIN group_members m ON m.group_id = g.id
        GROUP BY g.id ORDER BY members DESC, g.created_at DESC LIMIT 10`,
    )
    .all<{ name: string; emoji: string; created_at: number; members: number }>();
  if (!rows.results.length) return "Ancora nessun gruppo.";
  const total = await count(db, "SELECT COUNT(*) AS n FROM groups");
  return `🏆 <b>Gruppi (${total})</b>\n${rows.results
    .map((g) => `• ${escapeHtml(g.emoji)} ${escapeHtml(g.name)} · ${g.members} membri · dal ${formatDate(g.created_at).split(",")[0]}`)
    .join("\n")}`;
}

function appVersion(): string {
  return typeof __APP_VERSION__ !== "undefined" ? __APP_VERSION__ : "dev";
}

/** Aggiorna l'elenco dei comandi che Telegram mostra col «/» (così non serve rilanciare lo script). */
export async function syncCommands(env: TelegramEnv): Promise<boolean> {
  return telegramApi(env, "setMyCommands", { commands: BOT_COMMANDS });
}

function helpText(): string {
  const line = (c: (typeof BOT_COMMANDS)[number]) => `/${c.command} · ${c.description}`;
  const kanban = BOT_COMMANDS.filter((c) => KANBAN_COMMANDS.has(c.command)).map(line);
  const monitor = BOT_COMMANDS.filter((c) => !KANBAN_COMMANDS.has(c.command)).map(line);
  return `🗂 <b>Bacheca del team</b>\n${kanban.join("\n")}\n\n🤖 <b>AuraTracker · monitoraggio</b>\n${monitor.join("\n")}`;
}

/** Il pezzo di un aggiornamento di Telegram che ci serve. */
export interface TelegramUpdate {
  message?: { message_id?: number; chat: { id: number }; from?: TelegramUser; text?: string };
  callback_query?: { id: string; from?: TelegramUser; data?: string; message?: { message_id: number; chat: { id: number } } };
}

/** Cosa fare dopo un aggiornamento: rispondere con un messaggio, o (pulsanti) mostrare un avviso e aggiornare la scheda. */
export type BotAction =
  | { kind: "message"; chatId: number; reply: BotReply }
  | { kind: "button"; callbackId: string; toast: string; edit?: { chatId: number; messageId: number; reply: BotReply } };

const NOT_AUTHORIZED = "Questo bot è privato e questa chat non è autorizzata.";

/**
 * Risponde a un messaggio o al tocco su un pulsante. Null se non c'è niente da fare.
 * Chi non è in una chat autorizzata può solo chiedere /id (serve per la configurazione).
 */
export async function handleBotUpdate(env: TelegramEnv, update: TelegramUpdate, now = Date.now()): Promise<BotAction | null> {
  const cb = update.callback_query;
  if (cb) {
    const chat = cb.message?.chat.id;
    if (chat === undefined || !adminChatIds(env).includes(String(chat))) {
      return { kind: "button", callbackId: cb.id, toast: NOT_AUTHORIZED };
    }
    const { toast, card } = await handleKanbanButton(env.DB, cb.data ?? "", cb.from, now);
    return { kind: "button", callbackId: cb.id, toast, edit: card && { chatId: chat, messageId: cb.message!.message_id, reply: card } };
  }
  const msg = update.message;
  if (!msg) return null;
  const text = await handleMessage(env, msg, now);
  if (text === null) return null;
  return { kind: "message", chatId: msg.chat.id, reply: typeof text === "string" ? { text } : text };
}

/** Come handleBotUpdate, ma solo il testo (per i test e per chi non usa i pulsanti). */
export async function handleUpdate(env: TelegramEnv, update: TelegramUpdate, now = Date.now()): Promise<string | null> {
  const action = await handleBotUpdate(env, update, now);
  if (!action) return null;
  return action.kind === "message" ? action.reply.text : (action.edit?.reply.text ?? action.toast);
}

async function handleMessage(env: TelegramEnv, msg: NonNullable<TelegramUpdate["message"]>, now: number): Promise<string | BotReply | null> {
  if (!msg.text) return null;
  const [rawCommand = "", ...rest] = msg.text.trim().split(/\s+/);
  // "/stato@NomeBot" nei gruppi: il nome del bot non ci interessa.
  const command = rawCommand.toLowerCase().split("@")[0] ?? "";
  const arg = rest.join(" ");
  const chatId = String(msg.chat.id);

  if (command === "/id") return `Il chat id di questa chat è <code>${escapeHtml(chatId)}</code>.`;
  if (!command.startsWith("/")) return null;
  if (!adminChatIds(env).includes(chatId)) {
    // Lo dice chiaramente (con il numero da salvare), invece di tacere: altrimenti non si capisce cosa non va.
    return `${NOT_AUTHORIZED}\nSe sei tu l'amministratore, aggiungi a TELEGRAM_CHAT_IDS in wrangler.jsonc il numero <code>${escapeHtml(chatId)}</code>.`;
  }

  const kanban = await handleKanbanCommand(env.DB, command, arg, msg.from, now);
  if (kanban) return kanban;

  switch (command) {
    case "/start":
    case "/aiuto":
    case "/help":
      await syncCommands(env);
      return helpText();
    case "/stato":
      return `📊 <b>Stato di AuraTracker</b>\n\n${await buildStats(env.DB, now)}\n\nVersione ${appVersion()}`;
    case "/settimana":
      return buildWeek(env.DB, now);
    case "/salute":
      return buildHealth(env, now);
    case "/errori":
      return buildErrors(env.DB, now);
    case "/cerca":
      return buildSearch(env.DB, arg);
    case "/attivi":
      return buildMostActive(env.DB, now);
    case "/soli":
      return buildLonely(env.DB, now);
    case "/gruppi":
      return buildGroups(env.DB);
    case "/utenti":
      return buildRecentUsers(env.DB, arg ? Number(arg) : 10);
    case "/utente":
      return buildUserInfo(env.DB, arg);
    case "/classifica":
      return buildLeaderboard(env.DB);
    case "/post":
      return buildRecentPosts(env.DB);
    default:
      return `Comando non riconosciuto.\n\n${helpText()}`;
  }
}

/** Confronto a tempo costante del segreto del webhook. */
export function sameSecret(a: string, b: string): boolean {
  const enc = new TextEncoder();
  const x = enc.encode(a);
  const y = enc.encode(b);
  if (x.length !== y.length) return false;
  let diff = 0;
  for (let i = 0; i < x.length; i++) diff |= x[i]! ^ y[i]!;
  return diff === 0;
}
