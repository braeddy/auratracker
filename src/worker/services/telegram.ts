/**
 * Bot Telegram per tenere d'occhio l'app (dalla 1.6.0).
 *
 * - Avvisa nella chat dell'amministratore quando si iscrive qualcuno, e ogni mattina manda un riepilogo.
 * - Risponde ai comandi (/stato, /utenti, /utente, /classifica, /post) solo in quella chat.
 *
 * Segreti del Worker (tutti facoltativi: senza, il bot è spento e l'app funziona come prima):
 * - TELEGRAM_BOT_TOKEN: il token dato da @BotFather;
 * - TELEGRAM_CHAT_ID: la chat che riceve avvisi e può usare i comandi (si scopre scrivendo /id al bot);
 * - TELEGRAM_WEBHOOK_SECRET: stringa casuale che Telegram rimanda in ogni chiamata al webhook.
 */
import { compareAura, formatFull } from "../../shared/aura";
import { personSql } from "./posts";

export type TelegramEnv = Env & {
  TELEGRAM_BOT_TOKEN?: string;
  TELEGRAM_CHAT_ID?: string;
  TELEGRAM_WEBHOOK_SECRET?: string;
};

const HOUR = 60 * 60 * 1000;
const DAY = 24 * HOUR;

/** Il cron del riepilogo del mattino (07:00 UTC: le 8 in inverno, le 9 d'estate). Deve stare anche in wrangler.jsonc. */
export const DAILY_SUMMARY_CRON = "0 7 * * *";

export const BOT_COMMANDS = [
  { command: "stato", description: "Numeri dell'app: utenti, post, attività" },
  { command: "utenti", description: "Ultimi iscritti (es. /utenti 20)" },
  { command: "utente", description: "Scheda di un utente (es. /utente @mario)" },
  { command: "classifica", description: "Le 10 aure più alte e le 3 più basse" },
  { command: "post", description: "Ultimi post pubblicati" },
  { command: "id", description: "Il chat id di questa chat" },
  { command: "aiuto", description: "Elenco dei comandi" },
] as const;

export function telegramEnabled(env: TelegramEnv): boolean {
  return Boolean(env.TELEGRAM_BOT_TOKEN && env.TELEGRAM_CHAT_ID);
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

/** Invia un messaggio nella chat dell'amministratore. Non lancia mai: il monitoraggio non deve rompere l'app. */
export async function sendTelegram(env: TelegramEnv, text: string): Promise<boolean> {
  if (!telegramEnabled(env)) return false;
  return sendTelegramTo(env, env.TELEGRAM_CHAT_ID!.trim(), text);
}

/** Invia un messaggio a una chat qualsiasi (le risposte ai comandi). Registra nei log ogni errore di Telegram. */
export async function sendTelegramTo(env: TelegramEnv, chatId: string | number, text: string): Promise<boolean> {
  if (!env.TELEGRAM_BOT_TOKEN) return false;
  try {
    const res = await fetch(`https://api.telegram.org/bot${env.TELEGRAM_BOT_TOKEN.trim()}/sendMessage`, {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ chat_id: chatId, text, parse_mode: "HTML", link_preview_options: { is_disabled: true } }),
    });
    if (!res.ok) console.error("Telegram: invio fallito", res.status, await res.text());
    return res.ok;
  } catch (err) {
    console.error("Telegram: invio fallito", err);
    return false;
  }
}

// ---------------------------------------------------------------------------
// Avvisi
// ---------------------------------------------------------------------------

export async function notifyNewUser(env: TelegramEnv, user: { username: string; displayName: string }) {
  if (!telegramEnabled(env)) return;
  const total = await env.DB.prepare("SELECT COUNT(*) AS n FROM users").first<{ n: number }>();
  await sendTelegram(
    env,
    `🆕 <b>Nuovo utente</b>\n${escapeHtml(user.displayName)} (@${escapeHtml(user.username)})\nOra siete in ${total?.n ?? "?"}.`,
  );
}

export async function sendDailySummary(env: TelegramEnv, now = Date.now()) {
  if (!telegramEnabled(env)) return;
  const since = now - DAY;
  const newUsers = await env.DB.prepare("SELECT username, display_name FROM users WHERE created_at > ? ORDER BY created_at")
    .bind(since)
    .all<{ username: string; display_name: string }>();
  let text = `☀️ <b>Riepilogo delle ultime 24 ore</b>\n\n${await buildStats(env.DB, now)}`;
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

function helpText(): string {
  return `🤖 <b>AuraTracker · monitoraggio</b>\n${BOT_COMMANDS.map((c) => `/${c.command} · ${c.description}`).join("\n")}`;
}

/** Il pezzo di un aggiornamento di Telegram che ci serve. */
export interface TelegramUpdate {
  message?: { chat: { id: number }; text?: string };
}

/**
 * Risponde a un messaggio. Restituisce il testo della risposta, o null se non c'è niente da dire.
 * Chi non è nella chat dell'amministratore può solo chiedere /id (serve per la configurazione).
 */
export async function handleUpdate(env: TelegramEnv, update: TelegramUpdate, now = Date.now()): Promise<string | null> {
  const msg = update.message;
  if (!msg?.text) return null;
  const [rawCommand = "", ...rest] = msg.text.trim().split(/\s+/);
  // "/stato@NomeBot" nei gruppi: il nome del bot non ci interessa.
  const command = rawCommand.toLowerCase().split("@")[0] ?? "";
  const arg = rest.join(" ");
  const chatId = String(msg.chat.id);

  if (command === "/id") return `Il chat id di questa chat è <code>${escapeHtml(chatId)}</code>.`;
  if (!command.startsWith("/")) return null;
  if (!env.TELEGRAM_CHAT_ID || chatId !== env.TELEGRAM_CHAT_ID.trim()) {
    // Lo dice chiaramente (con il numero da salvare), invece di tacere: altrimenti non si capisce cosa non va.
    return `Questo bot è privato e questa chat non è autorizzata.\nSe sei tu l'amministratore, salva come segreto TELEGRAM_CHAT_ID il numero <code>${escapeHtml(chatId)}</code>.`;
  }

  switch (command) {
    case "/start":
    case "/aiuto":
    case "/help":
      return helpText();
    case "/stato":
      return `📊 <b>Stato di AuraTracker</b>\n\n${await buildStats(env.DB, now)}\n\nVersione ${typeof __APP_VERSION__ !== "undefined" ? __APP_VERSION__ : "dev"}`;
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
