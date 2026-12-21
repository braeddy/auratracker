import { Hono } from "hono";
import { compareAura } from "../../shared/aura";
import type { SeasonTier } from "../../shared/seasons";
import type { AuraPeople, AuraPoint, LeaderboardEntry, Role, Trophy, UserProfile } from "../../shared/types";
import { ApiError } from "../lib/errors";
import { requireMember } from "../lib/membership";
import { blockDirection, FRIEND_IDS_SQL, friendIdsSql, friendStatus } from "../services/friends";
import { personSql, VISIBLE_SQL } from "../services/posts";
import { seasonInfo, seasonStart, type SeasonRow } from "../services/season";
import { adminKind } from "../services/team";
import { toUserPublic, type AppEnv, type UserRow } from "../types";

const WEEK_MS = 7 * 24 * 60 * 60 * 1000;

interface LbRow extends UserRow {
  role: Role;
  aura: string;
  joined_at: number;
  week_ago: string | null;
  frame: SeasonTier | null;
}

/** Fascia di `u` nell'ultima stagione finita: la cornice dell'avatar (dalla 2.27.0). */
const FRAME_SQL = `(SELECT sr.tier FROM season_results sr
                WHERE sr.user_id = u.id AND sr.season_id = (SELECT MAX(s.id) FROM aura_seasons s WHERE s.closed_at IS NOT NULL))`;

/**
 * Aura di `u` 7 giorni fa (?2) nella stagione (da ?3): l'ultimo evento di aura_events fino ad allora.
 * Dalla 2.22.1 si cerca prima il suo istante con l'indice (user_id, created_at), una riga per amico,
 * invece di leggere e ordinare tutti i suoi eventi della stagione; a pari istante vince l'ultimo inserito.
 */
const WEEK_AGO_SQL = `(SELECT l.total_after FROM aura_events l
                WHERE l.user_id = u.id
                  AND l.created_at = (SELECT MAX(m.created_at) FROM aura_events m
                                       WHERE m.user_id = u.id AND m.created_at <= ?2 AND m.created_at >= ?3)
                ORDER BY l.rowid DESC LIMIT 1)`;

/**
 * Classifica del gruppo sull'aura TOTALE dei membri (ordinata con BigInt: aura_sort REAL serve solo all'indice).
 * L'andamento confronta con le posizioni di 7 giorni fa, calcolate dallo storico unico (aura_events).
 */
export async function leaderboard(db: D1Database, groupId: string, now = Date.now()): Promise<LeaderboardEntry[]> {
  const weekAgo = now - WEEK_MS;
  const since = await seasonStart(db);
  const { results } = await db
    .prepare(
      `SELECT u.id, u.username, u.display_name, u.avatar_key, u.verified_at, u.aura, gm.role, gm.joined_at,
              ${WEEK_AGO_SQL} AS week_ago, ${FRAME_SQL} AS frame
         FROM group_members gm JOIN users u ON u.id = gm.user_id
        WHERE gm.group_id = ?1
        ORDER BY u.aura_sort DESC`,
    )
    .bind(groupId, weekAgo, since)
    .all<LbRow>();

  return rank(results, weekAgo);
}

/**
 * Classifica tra te e i tuoi amici (dalla 2.0.0, al posto dei gruppi): stessa aura totale e stesso andamento
 * della classifica dei gruppi. Per le posizioni di 7 giorni fa contano solo gli amici di allora (e tu).
 * Dalla 2.22.0 parte dagli amici (indici di friendships) invece di scorrere tutti gli iscritti.
 */
export async function friendsLeaderboard(db: D1Database, meId: string, now = Date.now()): Promise<LeaderboardEntry[]> {
  const weekAgo = now - WEEK_MS;
  const since = await seasonStart(db);
  const { results } = await db
    .prepare(
      `SELECT u.id, u.username, u.display_name, u.avatar_key, u.verified_at, u.aura, 'member' AS role,
              CASE WHEN u.id = ?1 THEN u.created_at ELSE COALESCE(f.accepted_at, f.created_at) END AS joined_at,
              ${WEEK_AGO_SQL} AS week_ago, ${FRAME_SQL} AS frame
         FROM users u
         LEFT JOIN friendships f ON f.user_a = MIN(u.id, ?1) AND f.user_b = MAX(u.id, ?1) AND f.status = 'accepted'
        WHERE u.id IN (SELECT ?1 UNION ALL ${FRIEND_IDS_SQL})`,
    )
    .bind(meId, weekAgo, since)
    .all<LbRow>();
  return rank(results, weekAgo);
}

/** Ordina con BigInt (a pari aura per nome) e aggiunge le posizioni di 7 giorni fa. */
function rank(results: LbRow[], weekAgo: number): LeaderboardEntry[] {
  const byName = (a: LbRow, b: LbRow) => a.display_name.localeCompare(b.display_name, "it");
  const current = [...results].sort((a, b) => compareAura(b.aura, a.aura) || byName(a, b));
  const past = results
    .filter((r) => r.joined_at <= weekAgo)
    .map((r) => ({ id: r.id, aura: r.week_ago ?? "0", row: r }))
    .sort((a, b) => compareAura(b.aura, a.aura) || byName(a.row, b.row));
  const pastRank = new Map(past.map((p, i) => [p.id, i + 1]));
  return current.map((r, i) => ({
    rank: i + 1,
    user: toUserPublic(r),
    role: r.role,
    aura: r.aura,
    weekAgoAura: r.week_ago ?? "0",
    weekAgoRank: pastRank.get(r.id) ?? null,
    frame: r.frame,
  }));
}

/** GET /api/leaderboard: la classifica tra te e i tuoi amici. */
export const leaderboardRoutes = new Hono<AppEnv>();

leaderboardRoutes.get("/", async (c) => c.json({ leaderboard: await friendsLeaderboard(c.env.DB, c.get("user").id) }));

export const statsRoutes = new Hono<AppEnv>();

statsRoutes.get("/:groupId/leaderboard", async (c) => {
  const groupId = c.req.param("groupId");
  await requireMember(c.env.DB, groupId, c.get("user").id);
  return c.json({ leaderboard: await leaderboard(c.env.DB, groupId) });
});

/** Trofei (fasce delle stagioni finite, dalla più recente) e cornice (la fascia dell'ultima). Dalla 2.27.0. */
async function seasonTrophies(db: D1Database, userId: string): Promise<{ frame: SeasonTier | null; trophies: Trophy[] }> {
  const { results } = await db
    .prepare(
      `SELECT s.id, s.started_at, s.quarter, s.ends_at, s.closed_at, sr.tier, sr.aura
         FROM aura_seasons s LEFT JOIN season_results sr ON sr.season_id = s.id AND sr.user_id = ?
        WHERE s.closed_at IS NOT NULL ORDER BY s.id DESC`,
    )
    .bind(userId)
    .all<SeasonRow & { tier: SeasonTier | null; aura: string | null }>();
  return {
    frame: results[0]?.tier ?? null,
    trophies: results.filter((r) => r.tier !== null && r.aura !== null).map((r) => ({ season: seasonInfo(r), tier: r.tier!, aura: r.aura! })),
  };
}

/**
 * Profilo di un utente. Dalla 2.14.0 chi non è amico lo vede «privato» (prima 403): foto, nome, aura e numeri,
 * ma niente post, storico né record (`isPrivate`).
 */
export const userProfileRoutes = new Hono<AppEnv>();

userProfileRoutes.get("/:userId/profile", async (c) => {
  const me = c.get("user");
  const userId = c.req.param("userId");
  const db = c.env.DB;
  const user = await db
    .prepare("SELECT id, username, display_name, avatar_key, verified_at, admin_at, aura, bio FROM users WHERE id = ?")
    .bind(userId)
    .first<UserRow & { aura: string; admin_at: number | null; bio: string | null }>();
  if (!user) throw new ApiError("NOT_FOUND", "Utente non trovato.");
  // Badge «admin» solo nel profilo (dalla 2.29.0): fa parte del team, fisso o aggiunto dalla dashboard.
  const adminBadge = adminKind(c.env, user.username, user.admin_at) ? { admin: true } : {};
  // Dalla 2.16.0: chi ti ha bloccato per te non esiste; chi hai bloccato lo vedi privato, per poterlo sbloccare.
  const block = userId === me.id ? null : await blockDirection(db, me.id, userId);
  if (block === "theirs") throw new ApiError("NOT_FOUND", "Utente non trovato.");
  const friendship = userId === me.id ? "self" : await friendStatus(db, me.id, userId);
  if (friendship !== "self" && friendship !== "friends") {
    const counts = await db
      .prepare(
        `SELECT (SELECT COUNT(*) FROM (${friendIdsSql("?1")})) AS friends,
                (SELECT COUNT(*) FROM feed_posts p WHERE ${personSql("?1")} AND p.archived_at IS NULL AND p.hidden_at IS NULL AND p.awaiting_at IS NULL AND p.audience <> 'close') AS about`,
      )
      .bind(userId)
      .first<{ friends: number; about: number }>();
    const profile: UserProfile = {
      user: toUserPublic(user),
      bio: user.bio ?? "",
      aura: user.aura,
      friendship,
      isPrivate: true,
      ...(block === "mine" ? { blockedByMe: true } : {}),
      friendsCount: counts?.friends ?? 0,
      postsAboutCount: counts?.about ?? 0,
      postsWrittenCount: 0,
      history: [],
      bestGain: null,
      worstLoss: null,
      // i premi sono pubblici: si vedono anche nei profili privati
      ...(await seasonTrophies(db, userId)),
      ...adminBadge,
    };
    return c.json(profile);
  }

  const { results: hist } = await db
    // Solo dall'ultimo azzeramento dell'aura.
    .prepare("SELECT post_id, actor_id, delta, total_after, created_at FROM aura_events WHERE user_id = ? AND created_at >= ? ORDER BY rowid")
    .bind(userId, await seasonStart(db))
    .all<{ post_id: string; actor_id: string | null; delta: string; total_after: string; created_at: number }>();
  const first = hist[0]?.created_at;
  const history: AuraPoint[] = [...(first !== undefined ? [{ t: first - 1, total: "0" }] : []), ...hist.map((h) => ({ t: h.created_at, total: h.total_after }))];
  // Record per post: quanto ha portato in tutto (somma di tutte le aggiunte, anche cambiate più volte).
  const perPost = new Map<string, bigint>();
  for (const h of hist) perPost.set(h.post_id, (perPost.get(h.post_id) ?? 0n) + BigInt(h.delta));
  let best: { post_id: string; delta: string } | null = null;
  let worst: { post_id: string; delta: string } | null = null;
  for (const [post_id, d] of perPost) {
    if (d > 0n && (!best || d > BigInt(best.delta))) best = { post_id, delta: d.toString() };
    if (d < 0n && (!worst || d < BigInt(worst.delta))) worst = { post_id, delta: d.toString() };
  }

  // Numeri del profilo. I post contano solo quelli che chi guarda può vedere, come gli elenchi;
  // gli «scritti» solo nel proprio profilo (dalla 2.1.0), negli altri valgono 0.
  const counts = await db
    .prepare(
      `SELECT (SELECT COUNT(*) FROM (${friendIdsSql("?2")})) AS friends,
              (SELECT COUNT(*) FROM feed_posts p WHERE ${personSql("?2")} AND ${VISIBLE_SQL} AND p.hidden_at IS NULL AND p.awaiting_at IS NULL) AS about,
              (SELECT COUNT(*) FROM feed_posts p WHERE ?2 = ?1 AND p.archived_at IS NULL AND p.hidden_at IS NULL AND p.awaiting_at IS NULL AND p.author_id = ?2 AND NOT ${personSql("?2")}) AS written`,
    )
    .bind(me.id, userId)
    .first<{ friends: number; about: number; written: number }>();

  const profile: UserProfile = {
    user: toUserPublic(user),
    bio: user.bio ?? "",
    aura: user.aura,
    friendship,
    isPrivate: false,
    friendsCount: counts?.friends ?? 0,
    postsAboutCount: counts?.about ?? 0,
    postsWrittenCount: counts?.written ?? 0,
    history,
    bestGain: best ? { postId: best.post_id, delta: best.delta } : null,
    worstLoss: worst ? { postId: worst.post_id, delta: worst.delta } : null,
    ...(await seasonTrophies(db, userId)),
    ...adminBadge,
    people: await auraPeople(db, me.id, userId, hist),
  };
  return c.json(profile);
});

/**
 * Fan numero uno, nemesi e quanti hanno dato aura nella stagione (dalla 2.33.0), dai movimenti di `aura_events`.
 * La nemesi solo nel proprio profilo. Chi è stato eliminato o ha un blocco con chi guarda non compare
 * (resta contato in `givers`).
 */
async function auraPeople(db: D1Database, meId: string, userId: string, hist: ReadonlyArray<{ actor_id: string | null; delta: string }>): Promise<AuraPeople> {
  const perGiver = new Map<string, bigint>();
  for (const h of hist) {
    if (h.actor_id && h.actor_id !== userId) perGiver.set(h.actor_id, (perGiver.get(h.actor_id) ?? 0n) + BigInt(h.delta));
  }
  let fan: [string, bigint] | null = null;
  let nemesis: [string, bigint] | null = null;
  for (const [id, total] of perGiver) {
    if (total > 0n && (!fan || total > fan[1])) fan = [id, total];
    if (total < 0n && (!nemesis || total < nemesis[1])) nemesis = [id, total];
  }
  const person = async (pick: [string, bigint] | null) => {
    if (!pick) return null;
    const [id, total] = pick;
    if (id !== meId && (await blockDirection(db, meId, id)) !== null) return null;
    const u = await db.prepare("SELECT id, username, display_name, avatar_key, verified_at FROM users WHERE id = ?").bind(id).first<UserRow>();
    return u ? { user: toUserPublic(u), total: total.toString() } : null;
  };
  const isMe = meId === userId;
  const [fanPerson, nemesisPerson] = await Promise.all([person(fan), isMe ? person(nemesis) : Promise.resolve(null)]);
  return { fan: fanPerson, ...(isMe ? { nemesis: nemesisPerson } : {}), givers: perGiver.size };
}
