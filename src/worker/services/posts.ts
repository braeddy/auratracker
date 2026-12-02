import { REACTIONS, type Reaction } from "../../shared/schemas";
import type { Post, PostStatus, ReactionCount } from "../../shared/types";
import { ApiError } from "../lib/errors";
import { toUserPublic } from "../types";
import { FRIEND_IDS_SQL } from "./friends";
import { mediaTypeOfKey } from "./uploads";

/**
 * Chi vede un post: l'autore, la persona interessata e gli amici di entrambi.
 * SQL booleano sul post con alias `p`; ?1 = utente che guarda.
 */
// Chi è tra gli aventi diritto lo vede sempre (anche i post copiati dai vecchi gruppi, dove non tutti erano amici).
export const VISIBLE_SQL = `(p.author_id = ?1 OR p.target_user_id = ?1
   OR p.author_id IN (${FRIEND_IDS_SQL}) OR p.target_user_id IN (${FRIEND_IDS_SQL})
   OR EXISTS (SELECT 1 FROM feed_post_voters fv WHERE fv.post_id = p.id AND fv.user_id = ?1))`;

interface PostRow {
  id: string;
  body: string;
  image_key: string | null;
  proposed_value: string;
  status: PostStatus;
  created_at: number;
  closes_at: number;
  closed_at: number | null;
  eligible_count: number;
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
  voters_count: number;
  my_vote: string | null;
  is_voter: number;
  comment_count: number;
}

/**
 * SELECT dei post con tutto il necessario per la scheda. ?1 = id dell'utente corrente.
 * Mai inclusi i voti altrui o la media mentre la votazione è aperta.
 */
const POST_SELECT = `
  SELECT p.id, p.body, p.image_key, p.proposed_value, p.status, p.created_at, p.closes_at, p.closed_at,
         p.eligible_count, p.result_avg, p.result_voters, p.result_min, p.result_max,
         a.id AS a_id, a.username AS a_username, a.display_name AS a_display_name, a.avatar_key AS a_avatar_key,
         t.id AS t_id, t.username AS t_username, t.display_name AS t_display_name, t.avatar_key AS t_avatar_key,
         (SELECT COUNT(*) FROM feed_votes v WHERE v.post_id = p.id) AS voters_count,
         (SELECT v.value FROM feed_votes v WHERE v.post_id = p.id AND v.user_id = ?1) AS my_vote,
         EXISTS (SELECT 1 FROM feed_post_voters ev WHERE ev.post_id = p.id AND ev.user_id = ?1) AS is_voter,
         (SELECT COUNT(*) FROM feed_comments c WHERE c.post_id = p.id) AS comment_count
    FROM feed_posts p
    JOIN users a ON a.id = p.author_id
    JOIN users t ON t.id = p.target_user_id`;

function serialize(r: PostRow, meId: string, reactions: ReactionCount[], now: number): Post {
  const open = r.status === "open";
  const isAuthor = r.a_id === meId;
  return {
    id: r.id,
    author: toUserPublic({ id: r.a_id, username: r.a_username, display_name: r.a_display_name, avatar_key: r.a_avatar_key }),
    target: toUserPublic({ id: r.t_id, username: r.t_username, display_name: r.t_display_name, avatar_key: r.t_avatar_key }),
    body: r.body,
    imageUrl: r.image_key ? `/api/files/${r.image_key}` : null,
    mediaType: mediaTypeOfKey(r.image_key),
    // Il voto proposto è il voto dell'autore: segreto fino alla chiusura (tranne che per l'autore stesso).
    proposedValue: open && !isAuthor ? null : r.proposed_value,
    status: r.status,
    createdAt: r.created_at,
    closesAt: r.closes_at,
    closedAt: r.closed_at,
    votersCount: open ? r.voters_count : (r.result_voters ?? r.voters_count),
    eligibleCount: r.eligible_count,
    myVote: r.my_vote,
    isVoter: !!r.is_voter,
    canVote: open && r.closes_at > now && !!r.is_voter && r.t_id !== meId,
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
    .all<{ post_id: string; emoji: Reaction; n: number; mine: number }>();
  for (const r of results) {
    const list = map.get(r.post_id) ?? [];
    list.push({ emoji: r.emoji, count: r.n, mine: !!r.mine });
    map.set(r.post_id, list);
  }
  for (const list of map.values()) list.sort((a, b) => REACTIONS.indexOf(a.emoji) - REACTIONS.indexOf(b.emoji));
  return map;
}

/** Post che soddisfano `where` (parametri da ?2 in poi) e che `meId` può vedere, già serializzati. */
export async function queryPosts(db: D1Database, meId: string, where: string, binds: unknown[], tail = ""): Promise<Post[]> {
  const { results } = await db.prepare(`${POST_SELECT} WHERE ${VISIBLE_SQL} AND (${where}) ${tail}`).bind(meId, ...binds).all<PostRow>();
  const reactions = await loadReactions(db, results.map((r) => r.id), meId);
  const now = Date.now();
  return results.map((r) => serialize(r, meId, reactions.get(r.id) ?? [], now));
}

export async function getPost(db: D1Database, meId: string, postId: string): Promise<Post | null> {
  const [post] = await queryPosts(db, meId, "p.id = ?2", [postId]);
  return post ?? null;
}

/** Il post esiste e l'utente può vederlo, altrimenti 404 (non diciamo se esiste). */
export async function requireVisiblePost(db: D1Database, meId: string, postId: string) {
  const row = await db
    .prepare(`SELECT p.id, p.author_id, p.target_user_id, p.status FROM feed_posts p WHERE p.id = ?2 AND ${VISIBLE_SQL}`)
    .bind(meId, postId)
    .first<{ id: string; author_id: string; target_user_id: string; status: PostStatus }>();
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
