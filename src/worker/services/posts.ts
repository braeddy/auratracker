import { REACTIONS, type Reaction } from "../../shared/schemas";
import type { Post, PostStatus, ReactionCount } from "../../shared/types";
import { toUserPublic } from "../types";
import { mediaTypeOfKey } from "./uploads";
import { ELIGIBLE_SQL } from "./voting";

interface PostRow {
  id: string;
  group_id: string;
  body: string;
  image_key: string | null;
  proposed_value: string;
  status: PostStatus;
  created_at: number;
  closes_at: number;
  closed_at: number | null;
  eligible_count: number | null;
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
  eligible_now: number;
  my_vote: string | null;
  my_joined: number | null;
  comment_count: number;
}

/**
 * SELECT dei post con tutto il necessario per la card. ?1 = id dell'utente corrente.
 * Mai inclusi i voti altrui o la media mentre la votazione è aperta.
 */
const POST_SELECT = `
  SELECT p.id, p.group_id, p.body, p.image_key, p.proposed_value, p.status, p.created_at, p.closes_at, p.closed_at,
         p.eligible_count, p.result_avg, p.result_voters, p.result_min, p.result_max,
         a.id AS a_id, a.username AS a_username, a.display_name AS a_display_name, a.avatar_key AS a_avatar_key,
         t.id AS t_id, t.username AS t_username, t.display_name AS t_display_name, t.avatar_key AS t_avatar_key,
         (SELECT COUNT(*) FROM votes v WHERE v.post_id = p.id) AS voters_count,
         ${ELIGIBLE_SQL} AS eligible_now,
         (SELECT v.value FROM votes v WHERE v.post_id = p.id AND v.user_id = ?1) AS my_vote,
         (SELECT m.joined_at FROM group_members m WHERE m.group_id = p.group_id AND m.user_id = ?1) AS my_joined,
         (SELECT COUNT(*) FROM comments c WHERE c.post_id = p.id) AS comment_count
    FROM posts p
    JOIN users a ON a.id = p.author_id
    JOIN users t ON t.id = p.target_user_id`;

function serialize(r: PostRow, meId: string, reactions: ReactionCount[], now: number): Post {
  const open = r.status === "open";
  const isAuthor = r.a_id === meId;
  return {
    id: r.id,
    groupId: r.group_id,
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
    eligibleCount: open ? r.eligible_now : (r.eligible_count ?? r.eligible_now),
    myVote: r.my_vote,
    canVote: open && r.closes_at > now && r.t_id !== meId && r.my_joined !== null && r.my_joined <= r.created_at,
    inMyGroup: r.my_joined !== null,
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
         FROM reactions WHERE post_id IN (${placeholders}) GROUP BY post_id, emoji`,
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

/** Carica i post che soddisfano `where` (con parametri da ?2 in poi), già serializzati per `meId`. */
export async function queryPosts(db: D1Database, meId: string, where: string, binds: unknown[], tail = ""): Promise<Post[]> {
  const { results } = await db.prepare(`${POST_SELECT} WHERE ${where} ${tail}`).bind(meId, ...binds).all<PostRow>();
  const reactions = await loadReactions(db, results.map((r) => r.id), meId);
  const now = Date.now();
  return results.map((r) => serialize(r, meId, reactions.get(r.id) ?? [], now));
}

export async function getPost(db: D1Database, meId: string, postId: string): Promise<Post | null> {
  const [post] = await queryPosts(db, meId, "p.id = ?2", [postId]);
  return post ?? null;
}

// Cursore opaco per la paginazione del feed: "<created_at>:<id>" in base64url.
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
