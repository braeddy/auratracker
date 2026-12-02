import { Hono } from "hono";
import { markReadSchema } from "../../shared/schemas";
import type { AppNotification, NotificationType, Page } from "../../shared/types";
import { ApiError } from "../lib/errors";
import { readJson } from "../lib/validate";
import { decodeCursor, encodeCursor } from "../services/posts";
import { toUserPublic, type AppEnv } from "../types";

const PAGE_SIZE = 30;

/** Solo notifiche dei gruppi di cui l'utente fa ancora parte. */
const VISIBLE = `n.user_id = ?1 AND (n.group_id IS NULL OR EXISTS (SELECT 1 FROM group_members gm WHERE gm.group_id = n.group_id AND gm.user_id = ?1))`;

export const notificationRoutes = new Hono<AppEnv>();

notificationRoutes.get("/", async (c) => {
  const me = c.get("user");
  const cursorParam = c.req.query("cursor");
  const cursor = cursorParam ? decodeCursor(cursorParam) : null;
  if (cursorParam && !cursor) throw new ApiError("BAD_REQUEST", "Cursore di paginazione non valido.");
  // Un solo elenco: notifiche dei post + notifiche di amicizia (tabella a parte).
  const { results } = await c.env.DB.prepare(
    `SELECT x.id, x.type, x.post_id, x.read_at, x.created_at,
            g.id AS g_id, g.name AS g_name, g.emoji AS g_emoji,
            u.id AS u_id, u.username AS u_username, u.display_name AS u_display_name, u.avatar_key AS u_avatar_key
       FROM (
         SELECT n.id, n.type, n.post_id, n.read_at, n.created_at, n.group_id, n.actor_id FROM notifications n WHERE ${VISIBLE}
         UNION ALL
         SELECT f.id, f.type, NULL, f.read_at, f.created_at, NULL, f.actor_id FROM friend_notifications f WHERE f.user_id = ?1
       ) x
       LEFT JOIN groups g ON g.id = x.group_id
       LEFT JOIN users u ON u.id = x.actor_id
      ${cursor ? "WHERE (x.created_at < ?2 OR (x.created_at = ?2 AND x.id < ?3))" : ""}
      ORDER BY x.created_at DESC, x.id DESC
      LIMIT ${PAGE_SIZE + 1}`,
  )
    .bind(me.id, ...(cursor ? [cursor.createdAt, cursor.id] : []))
    .all<{
      id: string;
      type: NotificationType;
      post_id: string | null;
      read_at: number | null;
      created_at: number;
      g_id: string | null;
      g_name: string | null;
      g_emoji: string | null;
      u_id: string | null;
      u_username: string | null;
      u_display_name: string | null;
      u_avatar_key: string | null;
    }>();
  const items: AppNotification[] = results.slice(0, PAGE_SIZE).map((r) => ({
    id: r.id,
    type: r.type,
    postId: r.post_id,
    read: r.read_at !== null,
    createdAt: r.created_at,
    group: r.g_id ? { id: r.g_id, name: r.g_name!, emoji: r.g_emoji! } : null,
    actor: r.u_id ? toUserPublic({ id: r.u_id, username: r.u_username!, display_name: r.u_display_name!, avatar_key: r.u_avatar_key }) : null,
  }));
  const last = items.at(-1);
  const page: Page<AppNotification> = { items, nextCursor: results.length > PAGE_SIZE && last ? encodeCursor(last.createdAt, last.id) : null };
  return c.json(page);
});

notificationRoutes.get("/unread-count", async (c) => {
  const row = await c.env.DB.prepare(
    `SELECT (SELECT COUNT(*) FROM notifications n WHERE ${VISIBLE} AND n.read_at IS NULL)
          + (SELECT COUNT(*) FROM friend_notifications f WHERE f.user_id = ?1 AND f.read_at IS NULL) AS n`,
  )
    .bind(c.get("user").id)
    .first<{ n: number }>();
  return c.json({ count: row?.n ?? 0 });
});

/** Segna come lette alcune notifiche (ids) o tutte. */
notificationRoutes.post("/read", async (c) => {
  const me = c.get("user");
  const { ids } = await readJson(c, markReadSchema);
  const now = Date.now();
  if (ids && ids.length > 0) {
    const ph = ids.map((_, i) => `?${i + 3}`).join(",");
    await c.env.DB.batch(
      ["notifications", "friend_notifications"].map((t) =>
        c.env.DB.prepare(`UPDATE ${t} SET read_at = ?2 WHERE user_id = ?1 AND read_at IS NULL AND id IN (${ph})`).bind(me.id, now, ...ids),
      ),
    );
  } else {
    await c.env.DB.batch(
      ["notifications", "friend_notifications"].map((t) => c.env.DB.prepare(`UPDATE ${t} SET read_at = ? WHERE user_id = ? AND read_at IS NULL`).bind(now, me.id)),
    );
  }
  return c.json({ ok: true });
});
