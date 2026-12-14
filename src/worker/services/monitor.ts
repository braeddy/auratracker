/**
 * Dati del monitoraggio (dalla 2.8.0): le query usate sia dal bot Telegram (services/telegram.ts, che ne fa
 * testi HTML) sia dalla dashboard admin (routes/admin.ts, che le manda come JSON). Un posto solo per i numeri.
 */
import { compareAura } from "../../shared/aura";
import type {
  AdminActiveUser,
  AdminErrorEntry,
  AdminHealth,
  AdminLeaderboardEntry,
  AdminPost,
  AdminStats,
  AdminUserInfo,
  AdminUserRow,
  AdminWeekDay,
} from "../../shared/types";
import { personSql } from "./posts";
import { apnsConfig, fcmConfig } from "./nativePush";

const HOUR = 60 * 60 * 1000;
const DAY = 24 * HOUR;

export async function count(db: D1Database, sql: string, ...params: unknown[]): Promise<number> {
  const row = await db
    .prepare(sql)
    .bind(...params)
    .first<{ n: number }>();
  return row?.n ?? 0;
}

/** Chi ha scritto un post, dato aura, commentato o reagito dopo `?1`. */
const ACTIVE_SQL = `SELECT COUNT(*) AS n FROM (
  SELECT author_id AS u FROM feed_posts WHERE created_at > ?1
  UNION SELECT user_id FROM feed_votes WHERE updated_at > ?1
  UNION SELECT author_id FROM feed_comments WHERE created_at > ?1
  UNION SELECT user_id FROM feed_reactions WHERE created_at > ?1
)`;

export async function statsData(db: D1Database, now = Date.now()): Promise<AdminStats> {
  const d1 = now - DAY;
  const d7 = now - 7 * DAY;
  const [users, users24h, users7d, posts, posts24h, posts7d, votes24h, comments24h, friendships24h, active24h, active7d, pushDevices, groups] =
    await Promise.all([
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
      count(db, "SELECT (SELECT COUNT(*) FROM push_subscriptions) + (SELECT COUNT(*) FROM device_push_tokens) AS n"),
      count(db, "SELECT COUNT(*) AS n FROM groups"),
    ]);
  return { users, users24h, users7d, posts, posts24h, posts7d, votes24h, comments24h, friendships24h, active24h, active7d, pushDevices, groups };
}

type UserDbRow = { id: string; username: string; display_name: string; created_at: number; verified_at?: number | null };
const toUserRow = (u: UserDbRow): AdminUserRow => ({
  id: u.id,
  username: u.username,
  displayName: u.display_name,
  createdAt: u.created_at,
  ...(u.verified_at != null ? { verified: true } : {}),
});

export async function recentUsersData(db: D1Database, limit = 10): Promise<AdminUserRow[]> {
  const n = Math.min(Math.max(Math.trunc(limit) || 10, 1), 50);
  const { results } = await db.prepare("SELECT id, username, display_name, created_at, verified_at FROM users ORDER BY created_at DESC LIMIT ?").bind(n).all<UserDbRow>();
  return results.map(toUserRow);
}

export async function userInfoData(
  db: D1Database,
  rawUsername: string,
  /** Admin fisso, aggiunto o no (services/team.ts, dalla 2.29.0): dipende da ADMIN_USERNAMES. */
  adminOf: (username: string, adminAt: number | null) => AdminUserInfo["admin"] = (_u, a) => (a != null ? "added" : null),
): Promise<AdminUserInfo | null> {
  const username = rawUsername.trim().replace(/^@/, "");
  if (!username) return null;
  const u = await db
    .prepare("SELECT id, username, display_name, aura, created_at, verified_at, admin_at FROM users WHERE username = ? COLLATE NOCASE")
    .bind(username)
    .first<UserDbRow & { aura: string; verified_at: number | null; admin_at: number | null }>();
  if (!u) return null;
  const [friends, postsAbout, postsWritten, auraGiven, lastSession, pushDevices] = await Promise.all([
    count(db, "SELECT COUNT(*) AS n FROM friendships WHERE status = 'accepted' AND (user_a = ?1 OR user_b = ?1)", u.id),
    count(db, `SELECT COUNT(*) AS n FROM feed_posts p WHERE ${personSql("?1")} AND p.archived_at IS NULL`, u.id),
    count(db, `SELECT COUNT(*) AS n FROM feed_posts p WHERE p.author_id = ?1 AND NOT ${personSql("?1")} AND p.archived_at IS NULL`, u.id),
    count(db, "SELECT COUNT(*) AS n FROM feed_votes WHERE user_id = ?", u.id),
    db.prepare("SELECT MAX(created_at) AS t FROM sessions WHERE user_id = ?").bind(u.id).first<{ t: number | null }>(),
    count(db, "SELECT (SELECT COUNT(*) FROM push_subscriptions WHERE user_id = ?1) + (SELECT COUNT(*) FROM device_push_tokens WHERE user_id = ?1) AS n", u.id),
  ]);
  return {
    ...toUserRow(u),
    aura: u.aura,
    verified: u.verified_at != null,
    admin: adminOf(u.username, u.admin_at),
    lastLoginAt: lastSession?.t ?? null, friends, postsAbout, postsWritten, auraGiven, pushDevices };
}

/** Tutti gli utenti dall'aura più alta (l'ordine vero si fa con compareAura, non con aura_sort). */
export async function leaderboardData(db: D1Database): Promise<AdminLeaderboardEntry[]> {
  const { results } = await db.prepare("SELECT id, username, display_name, aura FROM users").all<{ id: string; username: string; display_name: string; aura: string }>();
  return results
    .sort((a, b) => compareAura(b.aura, a.aura))
    .map((u, i) => ({ rank: i + 1, id: u.id, username: u.username, displayName: u.display_name, aura: u.aura }));
}

export async function recentPostsData(db: D1Database, limit = 5): Promise<AdminPost[]> {
  const { results } = await db
    .prepare(
      `SELECT p.id, p.body, p.created_at, p.image_key, a.username AS author, t.username AS target,
              (SELECT COUNT(*) FROM feed_votes v WHERE v.post_id = p.id) AS votes,
              (SELECT COUNT(*) FROM feed_post_people pp WHERE pp.post_id = p.id) AS others
         FROM feed_posts p
         JOIN users a ON a.id = p.author_id
         JOIN users t ON t.id = p.target_user_id
        WHERE p.archived_at IS NULL
        ORDER BY p.created_at DESC LIMIT ?`,
    )
    .bind(Math.min(Math.max(limit, 1), 50))
    .all<{ id: string; body: string; created_at: number; image_key: string | null; author: string; target: string; votes: number; others: number }>();
  return results.map((p) => ({
    id: p.id,
    body: p.body,
    createdAt: p.created_at,
    hasMedia: p.image_key !== null,
    author: p.author,
    target: p.target,
    others: p.others,
    votes: p.votes,
  }));
}

// --- Salute -----------------------------------------------------------------

export async function healthData(env: Env, now = Date.now()): Promise<AdminHealth> {
  const db = env.DB;
  const t0 = Date.now();
  await db.prepare("SELECT 1").first();
  const dbMs = Date.now() - t0;
  const [cron, pendingVotes, pendingShares, pendingPush, orphanUploads, errors24h, lastError] = await Promise.all([
    db.prepare("SELECT value FROM monitor_state WHERE key = 'cron_last_run'").first<{ value: string }>(),
    count(
      db,
      `SELECT COUNT(*) AS n FROM feed_votes v JOIN feed_posts p ON p.id = v.post_id
        WHERE p.status = 'open' AND p.archived_at IS NULL AND p.season_closed_at IS NULL AND v.applied IS NOT v.value`,
    ),
    count(
      db,
      `SELECT COUNT(*) AS n FROM feed_vote_shares s JOIN feed_posts p ON p.id = s.post_id
        WHERE p.status = 'open' AND p.archived_at IS NULL AND p.season_closed_at IS NULL AND (s.applied IS NOT s.value OR s.value = '0')`,
    ),
    count(db, "SELECT COUNT(*) AS n FROM user_notifications WHERE pushed_at IS NULL AND created_at < ?", now - 10 * 60 * 1000),
    count(db, "SELECT COUNT(*) AS n FROM uploads WHERE attached_at IS NULL AND created_at < ?", now - 2 * DAY),
    count(db, "SELECT COUNT(*) AS n FROM monitor_errors WHERE at > ?", now - DAY),
    db.prepare("SELECT at, source, message FROM monitor_errors ORDER BY at DESC LIMIT 1").first<AdminErrorEntry>(),
  ]);
  const health = {
    dbMs,
    cronLastRun: cron ? Number(cron.value) : null,
    pendingContributions: pendingVotes + pendingShares,
    pendingPush,
    orphanUploads,
    errors24h,
    lastError: lastError ?? null,
    pushConfigured: Boolean((env as Env & { VAPID_PRIVATE_KEY?: string }).VAPID_PRIVATE_KEY),
    appPush: { ios: apnsConfig(env) !== null, android: fcmConfig(env) !== null },
  };
  return { ...health, problems: problemsOf(health, now) };
}

export function minutesAgo(ms: number, now: number): string {
  const min = Math.max(0, Math.round((now - ms) / 60000));
  if (min < 60) return `${min} min fa`;
  const h = Math.floor(min / 60);
  return h < 48 ? `${h} ore fa` : `${Math.floor(h / 24)} giorni fa`;
}

export const CRON_LATE_AFTER = 15 * 60 * 1000;

/** Le cose che non vanno, in parole: vuoto se è tutto a posto. */
function problemsOf(h: Omit<AdminHealth, "problems">, now: number): string[] {
  const out: string[] = [];
  if (h.cronLastRun === null) out.push("il cron non ha ancora registrato nessun giro");
  else if (now - h.cronLastRun > CRON_LATE_AFTER) out.push(`il cron non gira da ${minutesAgo(h.cronLastRun, now).replace(" fa", "")}`);
  if (h.pendingContributions > 0) out.push(`${h.pendingContributions} aggiunte di aura non ancora sommate`);
  if (h.pendingPush > 0) out.push(`${h.pendingPush} notifiche push ferme da più di 10 minuti`);
  if (h.orphanUploads > 0) out.push(`${h.orphanUploads} foto mai pubblicate non ancora cancellate`);
  if (h.errors24h > 0) out.push(`${h.errors24h} errori nelle ultime 24 ore`);
  if (h.dbMs > 1000) out.push(`database lento (${h.dbMs} ms)`);
  return out;
}

export async function errorsData(db: D1Database, limit = 10): Promise<AdminErrorEntry[]> {
  const { results } = await db.prepare("SELECT at, source, message FROM monitor_errors ORDER BY at DESC LIMIT ?").bind(limit).all<AdminErrorEntry>();
  return results;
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

/** Sette giorni (ora italiana), da sei giorni fa a oggi. */
export async function weekData(db: D1Database, now = Date.now()): Promise<AdminWeekDay[]> {
  const today = romeMidnight(now);
  // I confini dei giorni ricalcolati a mezzogiorno, per stare lontani dal cambio d'ora.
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
  return ranges.map(([start], d) => ({
    start,
    label: dayLabelFormatter.format(new Date(start + 12 * HOUR)).replace(",", ""),
    users: value(d, 0),
    posts: value(d, 1),
    votes: value(d, 2),
    active: value(d, 3),
  }));
}

export async function mostActiveData(db: D1Database, now = Date.now()): Promise<AdminActiveUser[]> {
  const { results } = await db
    .prepare(
      `SELECT u.id, u.username, u.display_name, u.created_at, u.verified_at, COUNT(*) AS actions,
              SUM(a.kind = 'p') AS posts, SUM(a.kind = 'v') AS votes, SUM(a.kind = 'c') AS comments
         FROM (
           SELECT author_id AS uid, 'p' AS kind FROM feed_posts WHERE created_at > ?1
           UNION ALL SELECT user_id, 'v' FROM feed_votes WHERE updated_at > ?1
           UNION ALL SELECT author_id, 'c' FROM feed_comments WHERE created_at > ?1
           UNION ALL SELECT user_id, 'r' FROM feed_reactions WHERE created_at > ?1
         ) a JOIN users u ON u.id = a.uid
        GROUP BY u.id ORDER BY actions DESC LIMIT 10`,
    )
    .bind(now - 7 * DAY)
    .all<UserDbRow & { actions: number; posts: number; votes: number; comments: number }>();
  return results.map((u) => ({ ...toUserRow(u), actions: u.actions, posts: u.posts, votes: u.votes, comments: u.comments }));
}

export async function lonelyData(db: D1Database, limit = 15): Promise<{ total: number; pending: number; users: AdminUserRow[] }> {
  const lonely = `FROM users u WHERE NOT EXISTS (
      SELECT 1 FROM friendships f WHERE f.status = 'accepted' AND (f.user_a = u.id OR f.user_b = u.id))`;
  const [total, pending, rows] = await Promise.all([
    count(db, `SELECT COUNT(*) AS n ${lonely}`),
    count(
      db,
      `SELECT COUNT(*) AS n ${lonely} AND EXISTS (
         SELECT 1 FROM friendships f WHERE f.status <> 'accepted' AND (f.user_a = u.id OR f.user_b = u.id))`,
    ),
    db.prepare(`SELECT u.id, u.username, u.display_name, u.created_at, u.verified_at ${lonely} ORDER BY u.created_at DESC LIMIT ?`).bind(limit).all<UserDbRow>(),
  ]);
  return { total, pending, users: rows.results.map(toUserRow) };
}

/** Utenti per nome o username; null se la ricerca è troppo corta (meno di due lettere). */
export async function searchUsersData(db: D1Database, rawQuery: string): Promise<Array<AdminUserRow & { aura: string }> | null> {
  const query = rawQuery.trim().replace(/^@/, "");
  if (query.length < 2) return null;
  const like = `%${query.replace(/[\\%_]/g, (ch) => `\\${ch}`)}%`;
  const { results } = await db
    .prepare(
      `SELECT id, username, display_name, aura, created_at, verified_at FROM users
        WHERE username LIKE ?1 ESCAPE '\\' OR display_name LIKE ?1 ESCAPE '\\'
        ORDER BY created_at DESC LIMIT 15`,
    )
    .bind(like)
    .all<UserDbRow & { aura: string }>();
  return results.map((u) => ({ ...toUserRow(u), aura: u.aura }));
}
