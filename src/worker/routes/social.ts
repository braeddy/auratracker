import { Hono } from "hono";
import { commentSchema, reactionSchema, REACTIONS } from "../../shared/schemas";
import type { Comment, ReactionCount } from "../../shared/types";
import { ApiError } from "../lib/errors";
import { parse, readJson } from "../lib/validate";
import { mentionedUsers, mentionNotificationStmts, mentionRecipients, mentionsIn } from "../services/mentions";
import { blockedBetweenSql, requireVisiblePost } from "../services/posts";
import { toUserPublic, type AppEnv, type UserRow } from "../types";

// Commenti e reazioni: chiunque possa vedere il post (autore, interessato e i loro amici).

async function reactionsOf(db: D1Database, postId: string, meId: string): Promise<ReactionCount[]> {
  const { results } = await db
    .prepare("SELECT emoji, COUNT(*) AS n, MAX(user_id = ?2) AS mine FROM feed_reactions WHERE post_id = ?1 GROUP BY emoji")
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
  await requireVisiblePost(c.env.DB, me.id, postId);
  const { results } = await c.env.DB.prepare(
    `SELECT c.id, c.body, c.created_at, u.id AS uid, u.username, u.display_name, u.avatar_key
       FROM feed_comments c JOIN users u ON u.id = c.author_id
      WHERE c.post_id = ?1
        -- dalla 2.16.0 non si vedono i commenti di chi ha un blocco con te
        AND (c.author_id = ?2 OR NOT ${blockedBetweenSql("c.author_id", "?2")})
      ORDER BY c.created_at ASC, c.id ASC
      LIMIT 500`,
  )
    .bind(postId, me.id)
    .all<Omit<UserRow, "id"> & { id: string; uid: string; body: string; created_at: number }>();
  // le «@username» che esistono diventano toccabili (dalla 2.18.0)
  const mentioned = await mentionedUsers(c.env.DB, results.map((r) => r.body));
  const comments: Comment[] = results.map((r) => ({
    id: r.id,
    body: r.body,
    createdAt: r.created_at,
    author: toUserPublic({ id: r.uid, username: r.username, display_name: r.display_name, avatar_key: r.avatar_key }),
    mentions: mentionsIn(r.body, mentioned),
  }));
  return c.json({ comments });
});

postSocialRoutes.post("/:postId/comments", async (c) => {
  const me = c.get("user");
  const postId = c.req.param("postId");
  await requireVisiblePost(c.env.DB, me.id, postId);
  const { body } = await readJson(c, commentSchema);
  const id = crypto.randomUUID();
  const now = Date.now();
  const db = c.env.DB;
  // Dalla 2.18.0 le persone citate con «@username» ricevono una notifica (se possono vedere il post).
  const notify = await mentionRecipients(db, postId, me.id, body);
  await db.batch([
    db.prepare("INSERT INTO feed_comments (id, post_id, author_id, body, created_at) VALUES (?, ?, ?, ?, ?)").bind(id, postId, me.id, body, now),
    ...mentionNotificationStmts(db, notify, { postId, commentId: id, actorId: me.id }, now),
  ]);
  const { sessionId: _s, ...author } = me;
  const comment: Comment = { id, body, createdAt: now, author, mentions: mentionsIn(body, await mentionedUsers(db, [body])) };
  return c.json({ comment }, 201);
});

/** Attiva/disattiva una reazione emoji; restituisce i conteggi aggiornati del post. */
postSocialRoutes.put("/:postId/reactions/:emoji", async (c) => {
  const me = c.get("user");
  const postId = c.req.param("postId");
  const emoji = parse(reactionSchema, decodeURIComponent(c.req.param("emoji")));
  const db = c.env.DB;
  await requireVisiblePost(db, me.id, postId);
  const removed = await db.prepare("DELETE FROM feed_reactions WHERE post_id = ? AND user_id = ? AND emoji = ?").bind(postId, me.id, emoji).run();
  if (!removed.meta.changes) {
    await db
      .prepare("INSERT INTO feed_reactions (post_id, user_id, emoji, created_at) VALUES (?, ?, ?, ?) ON CONFLICT DO NOTHING")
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
    .prepare("SELECT c.author_id, c.post_id, p.author_id AS post_author FROM feed_comments c JOIN feed_posts p ON p.id = c.post_id WHERE c.id = ?")
    .bind(c.req.param("commentId"))
    .first<{ author_id: string; post_id: string; post_author: string }>();
  if (!row) throw new ApiError("NOT_FOUND", "Commento non trovato.");
  await requireVisiblePost(db, me.id, row.post_id);
  // Il tuo commento, oppure un commento sotto un post che hai scritto tu.
  if (row.author_id !== me.id && row.post_author !== me.id) throw new ApiError("FORBIDDEN", "Puoi eliminare solo i tuoi commenti.");
  await db.prepare("DELETE FROM feed_comments WHERE id = ?").bind(c.req.param("commentId")).run();
  return c.json({ ok: true });
});
