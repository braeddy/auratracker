import { sortReactions } from "../../shared/emoji";
import { LIMITS } from "../../shared/schemas";
import type { Post, PostStatus, ReactionCount, UserPublic } from "../../shared/types";
import { ApiError } from "../lib/errors";
import { toUserPublic, type UserRow } from "../types";
import { FRIEND_IDS_SQL } from "./friends";
import { mediaTypeOfKey } from "./uploads";

/** Numero massimo di persone in un post (dalla 1.7.0). */
export const MAX_POST_PEOPLE = LIMITS.postPeopleMax;

/**
 * L'utente `param` (es. "?2") è una delle persone del post con alias `p`:
 * la prima (target_user_id) o una delle altre (feed_post_people, dalla 1.7.0).
 */
export const personSql = (param: string) =>
  `(p.target_user_id = ${param} OR EXISTS (SELECT 1 FROM feed_post_people pp WHERE pp.post_id = p.id AND pp.user_id = ${param}))`;

/** Almeno una persona del post con alias `p` è amica di ?1. */
export const FRIEND_OF_A_PERSON_SQL = `(p.target_user_id IN (${FRIEND_IDS_SQL})
   OR EXISTS (SELECT 1 FROM feed_post_people pp WHERE pp.post_id = p.id AND pp.user_id IN (${FRIEND_IDS_SQL})))`;

/**
 * C'è un blocco (in un verso o nell'altro) tra `a` e `b` (espressioni SQL). Dalla 2.16.0, tabella user_blocks.
 */
export const blockedBetweenSql = (a: string, b: string) =>
  `EXISTS (SELECT 1 FROM user_blocks ub WHERE (ub.blocker_id = ${a} AND ub.blocked_id = ${b}) OR (ub.blocker_id = ${b} AND ub.blocked_id = ${a}))`;

/**
 * `viewer` ha un blocco (in un verso o nell'altro) con l'autore o con una delle persone del post con alias `p`.
 * Dalla 2.16.0 quei post non li vede, a meno che sia lui l'autore o una persona del post (un post su di te lo vedi
 * sempre: così puoi anche segnalarlo).
 */
const blockedWithPostSql = (viewer: string) =>
  `EXISTS (SELECT 1 FROM user_blocks ub
            WHERE (ub.blocker_id = ${viewer} AND (ub.blocked_id = p.author_id OR ${personSql("ub.blocked_id")}))
               OR (ub.blocked_id = ${viewer} AND (ub.blocker_id = p.author_id OR ${personSql("ub.blocker_id")})))`;

/**
 * Chi vede un post: l'autore, le persone del post e gli amici delle persone.
 * I vecchi post «amici stretti» (audience 'close', 2.10–2.11) non li vede nessuno: il cron li elimina (dalla 2.12.0).
 * Dalla 2.2.0 nessuno vede più i post di prima dell'azzeramento (archived_at, migrazione 0010):
 * non contavano per l'aura. Restano nel database (migrazioni solo additive, rollback), ma l'app non li mostra.
 * Dalla 2.1.0 non più gli amici di chi l'ha scritto: un post su Marco lo vedono gli amici di Marco.
 * In più chi era tra gli aventi diritto delle vecchie votazioni (post copiati dai gruppi).
 * Dalla 2.16.0 gli altri (amici delle persone) non lo vedono se hanno un blocco con l'autore o con una persona.
 * Dalla 2.19.0 un post archiviato dall'autore (`hidden_at`) lo vede solo l'autore; feed e numeri lo escludono anche per lui
 * (`NOT_HIDDEN_SQL`), tranne l'elenco «Archiviati».
 * SQL booleano sul post con alias `p`; ?1 = utente che guarda.
 */
export const NOT_HIDDEN_SQL = "p.hidden_at IS NULL";
export const VISIBLE_SQL = `(p.archived_at IS NULL AND p.audience <> 'close' AND (p.hidden_at IS NULL OR p.author_id = ?1) AND (p.author_id = ?1 OR ${personSql("?1")}
   OR ((${FRIEND_OF_A_PERSON_SQL}
        OR EXISTS (SELECT 1 FROM feed_post_voters fv WHERE fv.post_id = p.id AND fv.user_id = ?1))
       AND NOT ${blockedWithPostSql("?1")})))`;

/** Persone del post in ordine: la prima e poi le altre. */
export async function postPeopleIds(db: D1Database, postId: string, targetUserId: string): Promise<string[]> {
  const { results } = await db.prepare("SELECT user_id FROM feed_post_people WHERE post_id = ? ORDER BY position").bind(postId).all<{ user_id: string }>();
  return [targetUserId, ...results.map((r) => r.user_id)];
}

interface PostRow {
  id: string;
  body: string;
  image_key: string | null;
  proposed_value: string;
  status: PostStatus;
  created_at: number;
  archived_at: number | null;
  hidden_at: number | null;
  edited_at: number | null;
  result_avg: string | null;
  result_voters: number | null;
  result_min: string | null;
  result_max: string | null;
  a_id: string;
  a_username: string;
  a_display_name: string;
  a_avatar_key: string | null;
  t_id: string;
  t_username: string;
  t_display_name: string;
  t_avatar_key: string | null;
  givers_count: number;
  given_total: string | null;
  my_vote: string | null;
  is_friend: number;
  am_person: number;
  comment_count: number;
}

/** SELECT dei post con tutto il necessario per la scheda. ?1 = id dell'utente corrente. */
const POST_SELECT = `
  SELECT p.id, p.body, p.image_key, p.proposed_value, p.status, p.created_at, p.archived_at, p.hidden_at, p.edited_at,
         p.result_avg, p.result_voters, p.result_min, p.result_max,
         a.id AS a_id, a.username AS a_username, a.display_name AS a_display_name, a.avatar_key AS a_avatar_key,
         t.id AS t_id, t.username AS t_username, t.display_name AS t_display_name, t.avatar_key AS t_avatar_key,
         (SELECT COUNT(*) FROM feed_votes v WHERE v.post_id = p.id) AS givers_count,
         (SELECT CAST(SUM(CAST(v.value AS INTEGER)) AS TEXT) FROM feed_votes v WHERE v.post_id = p.id) AS given_total,
         (SELECT v.value FROM feed_votes v WHERE v.post_id = p.id AND v.user_id = ?1) AS my_vote,
         p.target_user_id IN (${FRIEND_IDS_SQL}) AS is_friend,
         ${personSql("?1")} AS am_person,
         (SELECT COUNT(*) FROM feed_comments c WHERE c.post_id = p.id) AS comment_count
    FROM feed_posts p
    JOIN users a ON a.id = p.author_id
    JOIN users t ON t.id = p.target_user_id`;

interface ExtraPerson {
  user: UserPublic;
  isFriend: boolean;
}

function serialize(r: PostRow, reactions: ReactionCount[], extra: ExtraPerson[], extraMedia: string[]): Post {
  const open = r.status === "open";
  const target = toUserPublic({ id: r.t_id, username: r.t_username, display_name: r.t_display_name, avatar_key: r.t_avatar_key });
  // A chi va la mia aura: le persone del post di cui sono amico (nessuna se ci sono anch'io).
  const recipientIds = r.am_person ? [] : [...(r.is_friend ? [target.id] : []), ...extra.filter((e) => e.isFriend).map((e) => e.user.id)];
  return {
    id: r.id,
    author: toUserPublic({ id: r.a_id, username: r.a_username, display_name: r.a_display_name, avatar_key: r.a_avatar_key }),
    target,
    people: [target, ...extra.map((e) => e.user)],
    recipientIds,
    body: r.body,
    imageUrl: r.image_key ? `/api/files/${r.image_key}` : null,
    mediaType: mediaTypeOfKey(r.image_key),
    media: [r.image_key, ...extraMedia].filter((k): k is string => !!k).map((k) => ({ url: `/api/files/${k}`, type: mediaTypeOfKey(k)! })),
    status: r.status,
    createdAt: r.created_at,
    // Post nuovi: somma delle aggiunte. Post vecchi: il risultato della votazione (0 se non valida).
    auraTotal: open ? (r.given_total ?? "0") : (r.result_avg ?? "0"),
    giversCount: open ? r.givers_count : (r.result_voters ?? r.givers_count),
    myAura: r.my_vote,
    canGive: open && r.archived_at === null && r.hidden_at === null && recipientIds.length > 0,
    archived: r.archived_at !== null,
    hidden: r.hidden_at !== null,
    editedAt: r.edited_at,
    result:
      r.status === "closed" && r.result_avg !== null
        ? { avg: r.result_avg, voters: r.result_voters ?? 0, min: r.result_min ?? "0", max: r.result_max ?? "0" }
        : null,
    reactions,
    commentCount: r.comment_count,
  };
}

async function loadReactions(db: D1Database, postIds: string[], meId: string) {
  const map = new Map<string, ReactionCount[]>();
  if (postIds.length === 0) return map;
  const placeholders = postIds.map((_, i) => `?${i + 2}`).join(",");
  const { results } = await db
    .prepare(
      `SELECT post_id, emoji, COUNT(*) AS n, MAX(user_id = ?1) AS mine
         FROM feed_reactions WHERE post_id IN (${placeholders}) GROUP BY post_id, emoji`,
    )
    .bind(meId, ...postIds)
    .all<{ post_id: string; emoji: string; n: number; mine: number }>();
  for (const r of results) {
    const list = map.get(r.post_id) ?? [];
    list.push({ emoji: r.emoji, count: r.n, mine: !!r.mine });
    map.set(r.post_id, list);
  }
  for (const [id, list] of map) map.set(id, sortReactions(list));
  return map;
}

/** Le persone oltre la prima di ogni post, in ordine, con «è amica di chi guarda». */
async function loadExtraPeople(db: D1Database, postIds: string[], meId: string) {
  const map = new Map<string, ExtraPerson[]>();
  if (postIds.length === 0) return map;
  const placeholders = postIds.map((_, i) => `?${i + 2}`).join(",");
  const { results } = await db
    .prepare(
      `SELECT pp.post_id, u.id, u.username, u.display_name, u.avatar_key, u.id IN (${FRIEND_IDS_SQL}) AS is_friend
         FROM feed_post_people pp JOIN users u ON u.id = pp.user_id
        WHERE pp.post_id IN (${placeholders}) ORDER BY pp.post_id, pp.position`,
    )
    .bind(meId, ...postIds)
    .all<UserRow & { post_id: string; is_friend: number }>();
  for (const r of results) {
    const list = map.get(r.post_id) ?? [];
    list.push({ user: toUserPublic(r), isFriend: !!r.is_friend });
    map.set(r.post_id, list);
  }
  return map;
}

/** Foto e video oltre il primo di ogni post, in ordine (dalla 2.18.0). */
async function loadExtraMedia(db: D1Database, postIds: string[]) {
  const map = new Map<string, string[]>();
  if (postIds.length === 0) return map;
  const { results } = await db
    .prepare(`SELECT post_id, media_key FROM feed_post_media WHERE post_id IN (${postIds.map((_, i) => `?${i + 1}`).join(",")}) ORDER BY post_id, position`)
    .bind(...postIds)
    .all<{ post_id: string; media_key: string }>();
  for (const r of results) map.set(r.post_id, [...(map.get(r.post_id) ?? []), r.media_key]);
  return map;
}

/** Tutte le chiavi dei media di un post: la prima (image_key) e le altre (dalla 2.18.0). */
export async function postMediaKeys(db: D1Database, postId: string, imageKey: string | null): Promise<string[]> {
  const { results } = await db.prepare("SELECT media_key FROM feed_post_media WHERE post_id = ? ORDER BY position").bind(postId).all<{ media_key: string }>();
  return [...(imageKey ? [imageKey] : []), ...results.map((r) => r.media_key)];
}

/**
 * Superinsieme dei post che ?1 può vedere (dalla 2.22.0): quelli scritti da lui, su di lui o sui suoi amici
 * (anche come persona in più) e quelli delle vecchie votazioni. Si trova con gli indici per persona, così una pagina
 * del feed non scorre più tutti i post: le righe lette crescono con i post degli amici, non con quelli di tutti.
 * Copre ogni caso «sì» di `VISIBLE_SQL`, che resta comunque da applicare.
 */
const CANDIDATE_SQL = `p.id IN (
  SELECT id FROM feed_posts WHERE author_id = ?1
  UNION SELECT id FROM feed_posts WHERE target_user_id = ?1 OR target_user_id IN (${FRIEND_IDS_SQL})
  UNION SELECT post_id FROM feed_post_people WHERE user_id = ?1 OR user_id IN (${FRIEND_IDS_SQL})
  UNION SELECT post_id FROM feed_post_voters WHERE user_id = ?1)`;

/**
 * Post che soddisfano `where` (parametri da ?2 in poi) e che `meId` può vedere, già serializzati.
 * Con `limit` (le pagine del feed, dal più recente) prima si scelgono gli id e poi si calcolano conteggi e persone
 * solo per quelli (dalla 2.22.0).
 */
export async function queryPosts(db: D1Database, meId: string, where: string, binds: unknown[], limit?: number): Promise<Post[]> {
  const sql =
    limit === undefined
      ? `${POST_SELECT} WHERE ${VISIBLE_SQL} AND (${where})`
      : `${POST_SELECT} WHERE p.id IN (
           SELECT p.id FROM feed_posts p WHERE ${VISIBLE_SQL} AND ${CANDIDATE_SQL} AND (${where})
            ORDER BY p.created_at DESC, p.id DESC LIMIT ${Math.trunc(limit)})
         ORDER BY p.created_at DESC, p.id DESC`;
  const { results } = await db.prepare(sql).bind(meId, ...binds).all<PostRow>();
  const ids = results.map((r) => r.id);
  const [reactions, extra, media] = await Promise.all([loadReactions(db, ids, meId), loadExtraPeople(db, ids, meId), loadExtraMedia(db, ids)]);
  return results.map((r) => serialize(r, reactions.get(r.id) ?? [], extra.get(r.id) ?? [], media.get(r.id) ?? []));
}

export async function getPost(db: D1Database, meId: string, postId: string): Promise<Post | null> {
  const [post] = await queryPosts(db, meId, "p.id = ?2", [postId]);
  return post ?? null;
}

/** Il post esiste e l'utente può vederlo, altrimenti 404 (non diciamo se esiste). */
export async function requireVisiblePost(db: D1Database, meId: string, postId: string) {
  const row = await db
    .prepare(`SELECT p.id, p.author_id, p.target_user_id, p.status, p.archived_at, p.hidden_at, p.image_key, p.body FROM feed_posts p WHERE p.id = ?2 AND ${VISIBLE_SQL}`)
    .bind(meId, postId)
    .first<{ id: string; author_id: string; target_user_id: string; status: PostStatus; archived_at: number | null; hidden_at: number | null; image_key: string | null; body: string }>();
  if (!row) throw new ApiError("NOT_FOUND", "Post non trovato.");
  return row;
}

// Cursore opaco per la paginazione: "<created_at>:<id>" in base64url.
export function encodeCursor(createdAt: number, id: string) {
  return btoa(`${createdAt}:${id}`).replaceAll("+", "-").replaceAll("/", "_").replaceAll("=", "");
}

export function decodeCursor(cursor: string): { createdAt: number; id: string } | null {
  try {
    const raw = atob(cursor.replaceAll("-", "+").replaceAll("_", "/"));
    const idx = raw.indexOf(":");
    const createdAt = Number(raw.slice(0, idx));
    const id = raw.slice(idx + 1);
    if (!Number.isSafeInteger(createdAt) || !id) return null;
    return { createdAt, id };
  } catch {
    return null;
  }
}
