/**
 * Dati del monitoraggio (dalla 2.8.0): le query usate sia dal bot Telegram (services/telegram.ts, che ne fa
 * testi HTML) sia dalla dashboard admin (routes/admin.ts, che le manda come JSON). Un posto solo per i numeri.
 */
import { compareAura } from "../../shared/aura";
import { REPORT_REASONS, type ReportReason } from "../../shared/schemas";
import { isOlderVersion } from "../../shared/version";
import type {
  AdminActiveDay,
  AdminActiveUser,
  AdminFunnel,
  AdminGrowth,
  AdminModeration,
  AdminRetentionWeek,
  AdminUserFilter,
  AdminUserListRow,
  AdminUserReport,
  AdminUserSort,
  AdminErrorEntry,
  AdminHealth,
  AdminLeaderboardEntry,
  AdminPost,
  AdminStats,
  AdminUserInfo,
  AdminUserRow,
  AdminWeekDay,
} from "../../shared/types";
import { romeDay } from "../lib/days";
import { adminActionsData } from "./adminLog";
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
    .prepare("SELECT id, username, display_name, aura, created_at, verified_at, admin_at, last_seen_at FROM users WHERE username = ? COLLATE NOCASE")
    .bind(username)
    .first<UserDbRow & { aura: string; verified_at: number | null; admin_at: number | null; last_seen_at: number | null }>();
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
    // dalla 2.32.1 l'ultimo accesso è users.last_seen_at; prima era la creazione della sessione (= di solito l'iscrizione)
    lastLoginAt: u.last_seen_at ?? lastSession?.t ?? null,
    lastSignInAt: lastSession?.t ?? null,
    friends, postsAbout, postsWritten, auraGiven, pushDevices };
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

/** Versioni dell'app usate negli ultimi 30 giorni (dalla 2.36.0): dice quando si può alzare APP_MIN_VERSION. */
export async function appVersionsData(db: D1Database, now = Date.now()): Promise<{ version: string; users: number }[]> {
  const { results } = await db
    .prepare("SELECT app_version AS version, COUNT(*) AS users FROM users WHERE app_version IS NOT NULL AND last_seen_at > ? GROUP BY app_version")
    .bind(now - 30 * DAY)
    .all<{ version: string; users: number }>();
  // Prima le più nuove; con la stessa versione, iOS e Android vicini.
  const num = (v: string) => v.split(" ")[1] ?? "";
  return results.sort((a, b) => (isOlderVersion(num(a.version), num(b.version)) ? 1 : isOlderVersion(num(b.version), num(a.version)) ? -1 : a.version.localeCompare(b.version)));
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

// --- Crescita: attivi, ritorno, percorso (dalla 2.33.0) ---------------------------------------------------

/** 'AAAA-MM-GG' → numero del giorno (giorni dal 1970), per contare le distanze tra giorni. */
const dayNumber = (day: string) => Math.round(Date.parse(`${day}T00:00:00Z`) / DAY);
const dayFromNumber = (n: number) => new Date(n * DAY).toISOString().slice(0, 10);
const shortLabel = new Intl.DateTimeFormat("it-IT", { timeZone: "UTC", weekday: "short", day: "2-digit", month: "2-digit" });
const dayLabel = (day: string) => shortLabel.format(new Date(dayNumber(day) * DAY + 12 * HOUR)).replace(",", "");

async function funnelData(db: D1Database, since: number): Promise<AdminFunnel> {
  const row = await db
    .prepare(
      `SELECT COUNT(*) AS users,
              COALESCE(SUM(EXISTS (SELECT 1 FROM friendships f WHERE f.status = 'accepted' AND (f.user_a = u.id OR f.user_b = u.id))), 0) AS friend,
              COALESCE(SUM(EXISTS (SELECT 1 FROM feed_votes v WHERE v.user_id = u.id AND v.value <> '0')), 0) AS gave_aura,
              COALESCE(SUM(EXISTS (SELECT 1 FROM feed_posts p WHERE p.author_id = u.id)), 0) AS posted,
              COALESCE(SUM(EXISTS (SELECT 1 FROM push_subscriptions s WHERE s.user_id = u.id)
                OR EXISTS (SELECT 1 FROM device_push_tokens t WHERE t.user_id = u.id)), 0) AS notifications
         FROM users u WHERE u.created_at > ?`,
    )
    .bind(since)
    .first<{ users: number; friend: number; gave_aura: number; posted: number; notifications: number }>();
  return {
    users: row?.users ?? 0,
    friend: row?.friend ?? 0,
    gaveAura: row?.gave_aura ?? 0,
    posted: row?.posted ?? 0,
    notifications: row?.notifications ?? 0,
  };
}

/**
 * Attivi = chi ha aperto l'app o il sito (user_days); ritorno = per settimana d'iscrizione, quanti si sono rivisti
 * da 1, 7 e 30 giorni dopo l'iscrizione in poi; percorso = quanti hanno fatto i primi passi.
 */
export async function growthData(db: D1Database, now = Date.now()): Promise<AdminGrowth> {
  const today = dayNumber(romeDay(now));
  const first = dayFromNumber(today - 29);
  const RET_WEEKS = 8;
  const [daily, week, month, signups, cohort, recent, all] = await Promise.all([
    db.prepare("SELECT day, COUNT(*) AS n FROM user_days WHERE day >= ? GROUP BY day").bind(first).all<{ day: string; n: number }>(),
    count(db, "SELECT COUNT(DISTINCT user_id) AS n FROM user_days WHERE day >= ?", dayFromNumber(today - 6)),
    count(db, "SELECT COUNT(DISTINCT user_id) AS n FROM user_days WHERE day >= ?", first),
    db.prepare("SELECT created_at FROM users WHERE created_at > ?").bind(now - 31 * DAY).all<{ created_at: number }>(),
    db
      .prepare(
        `SELECT u.id, u.created_at, d.day FROM users u LEFT JOIN user_days d ON d.user_id = u.id
          WHERE u.created_at > ?`,
      )
      .bind(now - (RET_WEEKS * 7 + 7) * DAY)
      .all<{ id: string; created_at: number; day: string | null }>(),
    funnelData(db, now - 30 * DAY),
    funnelData(db, 0),
  ]);

  const activeByDay = new Map(daily.results.map((r) => [r.day, r.n]));
  const signupsByDay = new Map<string, number>();
  for (const { created_at } of signups.results) {
    const d = romeDay(created_at);
    signupsByDay.set(d, (signupsByDay.get(d) ?? 0) + 1);
  }
  const days: AdminActiveDay[] = Array.from({ length: 30 }, (_, i) => {
    const day = dayFromNumber(today - 29 + i);
    return { day, label: dayLabel(day), active: activeByDay.get(day) ?? 0, signups: signupsByDay.get(day) ?? 0 };
  });

  // Per ogni persona: giorno d'iscrizione e ultimo giorno in cui si è vista.
  const people = new Map<string, { signup: number; last: number }>();
  for (const r of cohort.results) {
    const signup = dayNumber(romeDay(r.created_at));
    const p = people.get(r.id) ?? { signup, last: signup };
    if (r.day) p.last = Math.max(p.last, dayNumber(r.day));
    people.set(r.id, p);
  }
  // Settimane da lunedì: il 1970-01-01 (giorno 0) era un giovedì.
  const mondayOf = (n: number) => n - ((n + 3) % 7);
  const thisMonday = mondayOf(today);
  const retention: AdminRetentionWeek[] = Array.from({ length: RET_WEEKS }, (_, i) => {
    const monday = thisMonday - (RET_WEEKS - 1 - i) * 7;
    const members = [...people.values()].filter((p) => mondayOf(p.signup) === monday);
    const back = (after: number) => {
      const eligible = members.filter((p) => today - p.signup >= after);
      // la settimana conta solo quando tutti i suoi iscritti hanno avuto il tempo di tornare
      if (!members.length || eligible.length < members.length) return null;
      return eligible.filter((p) => p.last - p.signup >= after).length;
    };
    const week = dayFromNumber(monday);
    return { week, label: `dal ${dayLabel(week).split(" ")[1]}`, users: members.length, d1: back(1), d7: back(7), d30: back(30) };
  });

  return { today: activeByDay.get(dayFromNumber(today)) ?? 0, week, month, days, retention, funnel: { recent, all } };
}

// --- Elenco utenti con filtri e ordinamento (dalla 2.33.0) ---------------------------------------------------

export async function userListData(
  db: D1Database,
  sort: AdminUserSort,
  filter: AdminUserFilter,
  isAdminUser: (username: string, adminAt: number | null) => boolean,
  limit = 500,
): Promise<{ total: number; users: AdminUserListRow[] }> {
  const where = filter === "verificati" ? "WHERE u.verified_at IS NOT NULL" : filter === "sospesi" ? "WHERE u.suspended_at IS NOT NULL" : "";
  const { results } = await db
    .prepare(
      `SELECT u.id, u.username, u.display_name, u.created_at, u.verified_at, u.admin_at, u.aura, u.last_seen_at, u.suspended_at,
              (SELECT COUNT(*) FROM friendships f WHERE f.status = 'accepted' AND (f.user_a = u.id OR f.user_b = u.id)) AS friends
         FROM users u ${where}`,
    )
    .all<UserDbRow & { admin_at: number | null; aura: string; last_seen_at: number | null; suspended_at: number | null; friends: number }>();
  let rows: AdminUserListRow[] = results.map((u) => ({
    ...toUserRow(u),
    aura: u.aura,
    lastSeenAt: u.last_seen_at,
    friends: u.friends,
    admin: isAdminUser(u.username, u.admin_at),
    suspended: u.suspended_at != null,
  }));
  if (filter === "admin") rows = rows.filter((u) => u.admin);
  const byRecent = (a: AdminUserListRow, b: AdminUserListRow) => b.createdAt - a.createdAt;
  rows.sort(
    sort === "accesso"
      ? (a, b) => (b.lastSeenAt ?? 0) - (a.lastSeenAt ?? 0) || byRecent(a, b)
      : sort === "aura"
        ? (a, b) => compareAura(b.aura, a.aura) || byRecent(a, b)
        : sort === "amici"
          ? (a, b) => b.friends - a.friends || byRecent(a, b)
          : byRecent,
  );
  return { total: rows.length, users: rows.slice(0, Math.min(Math.max(limit, 1), 500)) };
}

// --- Moderazione sulla persona (dalla 2.33.0) ---------------------------------------------------------------

type ReportDbRow = { id: string; kind: AdminUserReport["kind"]; vote_post_id: string | null; reason: string; snapshot: string; status: AdminUserReport["status"]; created_at: number; o_username: string | null; o_display_name: string | null };
const toUserReport = (r: ReportDbRow): AdminUserReport => ({
  id: r.id,
  kind: r.vote_post_id ? "vote" : r.kind,
  reasonLabel: REPORT_REASONS[r.reason as ReportReason] ?? r.reason,
  snapshot: r.snapshot,
  status: r.status,
  createdAt: r.created_at,
  other: r.o_username ? { username: r.o_username, displayName: r.o_display_name ?? r.o_username } : null,
});

export async function moderationData(db: D1Database, userId: string): Promise<AdminModeration> {
  const reportSql = (mine: "reporter_id" | "target_user_id", other: "reporter_id" | "target_user_id") =>
    `SELECT r.id, r.kind, r.vote_post_id, r.reason, r.snapshot, r.status, r.created_at, o.username AS o_username, o.display_name AS o_display_name
       FROM reports r LEFT JOIN users o ON o.id = r.${other}
      WHERE r.${mine} = ? ORDER BY r.created_at DESC LIMIT 30`;
  const [user, blocked, blockedBy, received, made, actions] = await Promise.all([
    db.prepare("SELECT suspended_at, suspended_by, suspended_reason FROM users WHERE id = ?").bind(userId).first<{ suspended_at: number | null; suspended_by: string | null; suspended_reason: string | null }>(),
    db
      .prepare("SELECT u.username, u.display_name, b.created_at FROM user_blocks b JOIN users u ON u.id = b.blocked_id WHERE b.blocker_id = ? ORDER BY b.created_at DESC")
      .bind(userId)
      .all<{ username: string; display_name: string; created_at: number }>(),
    db
      .prepare("SELECT u.username, u.display_name, b.created_at FROM user_blocks b JOIN users u ON u.id = b.blocker_id WHERE b.blocked_id = ? ORDER BY b.created_at DESC")
      .bind(userId)
      .all<{ username: string; display_name: string; created_at: number }>(),
    db.prepare(reportSql("target_user_id", "reporter_id")).bind(userId).all<ReportDbRow>(),
    db.prepare(reportSql("reporter_id", "target_user_id")).bind(userId).all<ReportDbRow>(),
    adminActionsData(db, 30, userId),
  ]);
  const people = (rows: Array<{ username: string; display_name: string; created_at: number }>) =>
    rows.map((r) => ({ username: r.username, displayName: r.display_name, at: r.created_at }));
  return {
    suspendedAt: user?.suspended_at ?? null,
    suspendedBy: user?.suspended_by ?? null,
    suspendedReason: user?.suspended_reason ?? null,
    blocked: people(blocked.results),
    blockedBy: people(blockedBy.results),
    reportsReceived: received.results.map(toUserReport),
    reportsMade: made.results.map(toUserReport),
    actions,
  };
}
