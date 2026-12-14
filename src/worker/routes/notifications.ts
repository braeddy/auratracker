import { Hono } from "hono";
import { markReadSchema } from "../../shared/schemas";
import type { AppNotification, NotificationType, Page } from "../../shared/types";
import { ApiError } from "../lib/errors";
import { readJson } from "../lib/validate";
import { blockedBetweenSql, decodeCursor, encodeCursor } from "../services/posts";
import { toUserPublic, type AppEnv } from "../types";

const PAGE_SIZE = 30;

/**
 * Tutte le notifiche di ?1: quelle di sempre più le menzioni nei commenti (dalla 2.18.0, in una tabella a parte
 * perché il CHECK sui tipi di user_notifications non si può cambiare) e, dalla 2.23.0, le richieste di consenso per
 * foto e video (post_media_consents).
 */
const ALL_NOTIFICATIONS = `(
  SELECT id, user_id, type, post_id, actor_id, read_at, created_at FROM user_notifications WHERE user_id = ?1
  UNION ALL
  SELECT id, user_id, 'comment_mention' AS type, post_id, actor_id, read_at, created_at FROM mention_notifications WHERE user_id = ?1
  UNION ALL
  SELECT id, user_id, 'media_consent' AS type, post_id, actor_id, read_at, created_at FROM post_media_consents WHERE user_id = ?1
)`;

/**
 * Solo le non lette (dalla 2.22.0): con gli indici parziali `read_at IS NULL` (migrazione 0022) la campanella,
 * chiesta ogni minuto, legge le notifiche non lette invece di tutte quelle della persona.
 */
const UNREAD_NOTIFICATIONS = `(
  SELECT post_id, actor_id FROM user_notifications WHERE user_id = ?1 AND read_at IS NULL
  UNION ALL
  SELECT post_id, actor_id FROM mention_notifications WHERE user_id = ?1 AND read_at IS NULL
  UNION ALL
  SELECT post_id, actor_id FROM post_media_consents WHERE user_id = ?1 AND read_at IS NULL
)`;

export const notificationRoutes = new Hono<AppEnv>();

notificationRoutes.get("/", async (c) => {
  const me = c.get("user");
  const cursorParam = c.req.query("cursor");
  const cursor = cursorParam ? decodeCursor(cursorParam) : null;
  if (cursorParam && !cursor) throw new ApiError("BAD_REQUEST", "Cursore di paginazione non valido.");
  const { results } = await c.env.DB.prepare(
    `SELECT n.id, n.type, n.post_id, n.read_at, n.created_at,
            a.id AS a_id, a.username AS a_username, a.display_name AS a_display_name, a.avatar_key AS a_avatar_key, a.verified_at AS a_verified_at,
            t.id AS t_id, t.username AS t_username, t.display_name AS t_display_name, t.avatar_key AS t_avatar_key, t.verified_at AS t_verified_at,
            (SELECT COUNT(*) FROM feed_post_people pp WHERE pp.post_id = n.post_id) AS others
       FROM ${ALL_NOTIFICATIONS} n
       LEFT JOIN users a ON a.id = n.actor_id
       LEFT JOIN feed_posts p ON p.id = n.post_id
       LEFT JOIN users t ON t.id = p.target_user_id
      WHERE n.user_id = ?1 AND (n.post_id IS NULL OR (p.archived_at IS NULL AND p.audience <> 'close' AND (p.hidden_at IS NULL OR p.author_id = ?1)))
        AND (n.actor_id IS NULL OR NOT ${blockedBetweenSql("n.actor_id", "?1")}) ${cursor ? "AND (n.created_at < ?2 OR (n.created_at = ?2 AND n.id < ?3))" : ""}
      ORDER BY n.created_at DESC, n.id DESC
      LIMIT ${PAGE_SIZE + 1}`,
  )
    .bind(me.id, ...(cursor ? [cursor.createdAt, cursor.id] : []))
    .all<{
      id: string;
      type: NotificationType;
      post_id: string | null;
      read_at: number | null;
      created_at: number;
      a_id: string | null;
      a_username: string | null;
      a_display_name: string | null;
      a_avatar_key: string | null;
      a_verified_at: number | null;
      t_id: string | null;
      t_username: string | null;
      t_display_name: string | null;
      t_avatar_key: string | null;
      t_verified_at: number | null;
      others: number;
    }>();
  const user = (id: string | null, username: string | null, name: string | null, avatar: string | null, verified: number | null) =>
    id ? toUserPublic({ id, username: username!, display_name: name!, avatar_key: avatar, verified_at: verified }) : null;
  const items: AppNotification[] = results.slice(0, PAGE_SIZE).map((r) => ({
    id: r.id,
    type: r.type,
    postId: r.post_id,
    read: r.read_at !== null,
    createdAt: r.created_at,
    actor: user(r.a_id, r.a_username, r.a_display_name, r.a_avatar_key, r.a_verified_at),
    target: user(r.t_id, r.t_username, r.t_display_name, r.t_avatar_key, r.t_verified_at),
    othersCount: r.others,
  }));
  const last = items.at(-1);
  const page: Page<AppNotification> = { items, nextCursor: results.length > PAGE_SIZE && last ? encodeCursor(last.createdAt, last.id) : null };
  return c.json(page);
});

notificationRoutes.get("/unread-count", async (c) => {
  // le notifiche dei post di prima dell'azzeramento non si vedono più (dalla 2.2.0), quindi non contano
  const row = await c.env.DB.prepare(
    `SELECT COUNT(*) AS n FROM ${UNREAD_NOTIFICATIONS} n LEFT JOIN feed_posts p ON p.id = n.post_id
      WHERE (n.post_id IS NULL OR (p.archived_at IS NULL AND p.audience <> 'close' AND (p.hidden_at IS NULL OR p.author_id = ?1)))
        AND (n.actor_id IS NULL OR NOT ${blockedBetweenSql("n.actor_id", "?1")})`,
  )
    .bind(c.get("user").id)
    .first<{ n: number }>();
  return c.json({ count: row?.n ?? 0 });
});

/** Segna come lette alcune notifiche (ids), quelle di alcuni post (postIds) o tutte. */
notificationRoutes.post("/read", async (c) => {
  const me = c.get("user");
  const { ids, postIds, mentionPostIds } = await readJson(c, markReadSchema);
  const now = Date.now();
  if (mentionPostIds && mentionPostIds.length > 0) {
    // post aperti: le menzioni nei loro commenti sono viste (dalla 2.18.0)
    const ph = mentionPostIds.map((_, i) => `?${i + 3}`).join(",");
    await c.env.DB.prepare(`UPDATE mention_notifications SET read_at = ?2 WHERE user_id = ?1 AND read_at IS NULL AND post_id IN (${ph})`)
      .bind(me.id, now, ...mentionPostIds)
      .run();
  }
  if (postIds) {
    // post visti nel feed o aperti: basta averli visti, non serve aprire la notifica
    if (postIds.length > 0) {
      const ph = postIds.map((_, i) => `?${i + 3}`).join(",");
      // anche la richiesta di consenso per le foto di quel post (dalla 2.23.0)
      await c.env.DB.batch(
        ["user_notifications", "post_media_consents"].map((t) =>
          c.env.DB.prepare(`UPDATE ${t} SET read_at = ?2 WHERE user_id = ?1 AND read_at IS NULL AND post_id IN (${ph})`).bind(me.id, now, ...postIds),
        ),
      );
    }
  } else if (ids && ids.length > 0) {
    const ph = ids.map((_, i) => `?${i + 3}`).join(",");
    await c.env.DB.batch(
      ["user_notifications", "mention_notifications", "post_media_consents"].map((t) =>
        c.env.DB.prepare(`UPDATE ${t} SET read_at = ?2 WHERE user_id = ?1 AND read_at IS NULL AND id IN (${ph})`).bind(me.id, now, ...ids),
      ),
    );
  } else if (!mentionPostIds) {
    await c.env.DB.batch(
      ["user_notifications", "mention_notifications", "post_media_consents"].map((t) =>
        c.env.DB.prepare(`UPDATE ${t} SET read_at = ? WHERE user_id = ? AND read_at IS NULL`).bind(now, me.id),
      ),
    );
  }
  return c.json({ ok: true });
});
