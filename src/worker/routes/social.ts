import { Hono } from "hono";
import { commentSchema, reactionSchema, REACTIONS } from "../../shared/schemas";
import type { Comment, ReactionCount } from "../../shared/types";
import { ApiError } from "../lib/errors";
import { requireMember } from "../lib/membership";
import { parse, readJson } from "../lib/validate";
import { toUserPublic, type AppEnv, type UserRow } from "../types";

async function postGroup(db: D1Database, postId: string, userId: string) {
  const row = await db.prepare("SELECT group_id FROM posts WHERE id = ?").bind(postId).first<{ group_id: string }>();
  if (!row) throw new ApiError("NOT_FOUND", "Post non trovato.");
  const membership = await requireMember(db, row.group_id, userId);
  return { groupId: row.group_id, membership };
}

async function reactionsOf(db: D1Database, postId: string, meId: string): Promise<ReactionCount[]> {
  const { results } = await db
    .prepare("SELECT emoji, COUNT(*) AS n, MAX(user_id = ?2) AS mine FROM reactions WHERE post_id = ?1 GROUP BY emoji")
    .bind(postId, meId)
    .all<{ emoji: ReactionCount["emoji"]; n: number; mine: number }>();
  return results
    .map((r) => ({ emoji: r.emoji, count: r.n, mine: !!r.mine }))
    .sort((a, b) => REACTIONS.indexOf(a.emoji) - REACTIONS.indexOf(b.emoji));
}

/** Rotte sotto /posts/:postId (commenti e reazioni). */
export const postSocialRoutes = new Hono<AppEnv>();

postSocialRoutes.get("/:postId/comments", async (c) => {
  const me = c.get("user");
  const postId = c.req.param("postId");
  await postGroup(c.env.DB, postId, me.id);
  const { results } = await c.env.DB.prepare(
    `SELECT c.id, c.body, c.created_at, u.id AS uid, u.username, u.display_name, u.avatar_key
       FROM comments c JOIN users u ON u.id = c.author_id
      WHERE c.post_id = ?
      ORDER BY c.created_at ASC, c.id ASC
      LIMIT 500`,
  )
    .bind(postId)
    .all<Omit<UserRow, "id"> & { id: string; uid: string; body: string; created_at: number }>();
  const comments: Comment[] = results.map((r) => ({
    id: r.id,
    body: r.body,
    createdAt: r.created_at,
    author: toUserPublic({ id: r.uid, username: r.username, display_name: r.display_name, avatar_key: r.avatar_key }),
  }));
  return c.json({ comments });
});

postSocialRoutes.post("/:postId/comments", async (c) => {
  const me = c.get("user");
  const postId = c.req.param("postId");
  await postGroup(c.env.DB, postId, me.id);
  const { body } = await readJson(c, commentSchema);
  const id = crypto.randomUUID();
  const now = Date.now();
  await c.env.DB.prepare("INSERT INTO comments (id, post_id, author_id, body, created_at) VALUES (?, ?, ?, ?, ?)")
    .bind(id, postId, me.id, body, now)
    .run();
  const { sessionId: _s, ...author } = me;
  const comment: Comment = { id, body, createdAt: now, author };
  return c.json({ comment }, 201);
});

/** Attiva/disattiva una reazione emoji; restituisce i conteggi aggiornati del post. */
postSocialRoutes.put("/:postId/reactions/:emoji", async (c) => {
  const me = c.get("user");
  const postId = c.req.param("postId");
  const emoji = parse(reactionSchema, decodeURIComponent(c.req.param("emoji")));
  const db = c.env.DB;
  await postGroup(db, postId, me.id);
  const removed = await db.prepare("DELETE FROM reactions WHERE post_id = ? AND user_id = ? AND emoji = ?").bind(postId, me.id, emoji).run();
  if (!removed.meta.changes) {
    await db
      .prepare("INSERT INTO reactions (post_id, user_id, emoji, created_at) VALUES (?, ?, ?, ?) ON CONFLICT DO NOTHING")
      .bind(postId, me.id, emoji, Date.now())
      .run();
  }
  return c.json({ reactions: await reactionsOf(db, postId, me.id) });
});

/** Rotte sotto /comments/:commentId */
export const commentRoutes = new Hono<AppEnv>();

commentRoutes.delete("/:commentId", async (c) => {
  const me = c.get("user");
  const db = c.env.DB;
  const row = await db
    .prepare("SELECT c.author_id, p.group_id FROM comments c JOIN posts p ON p.id = c.post_id WHERE c.id = ?")
    .bind(c.req.param("commentId"))
    .first<{ author_id: string; group_id: string }>();
  if (!row) throw new ApiError("NOT_FOUND", "Commento non trovato.");
  const membership = await requireMember(db, row.group_id, me.id);
  if (row.author_id !== me.id && membership.role !== "admin") {
    throw new ApiError("FORBIDDEN", "Puoi eliminare solo i tuoi commenti.");
  }
  await db.prepare("DELETE FROM comments WHERE id = ?").bind(c.req.param("commentId")).run();
  return c.json({ ok: true });
});
