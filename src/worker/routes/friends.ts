import { Hono } from "hono";
import { z } from "zod";
import type { FriendsOverview, FriendUser, Page, Post } from "../../shared/types";
import { ApiError } from "../lib/errors";
import { hitLimit } from "../lib/ratelimit";
import { parse } from "../lib/validate";
import { FRIEND_IDS_SQL, friendStatus, pair, type FriendStatus } from "../services/friends";
import { decodeCursor, encodeCursor, queryPosts } from "../services/posts";
import { toUserPublic, type AppEnv, type UserRow } from "../types";

const PAGE_SIZE = 20;
const MAX_FRIENDS = 500;
const userIdSchema = z.string().regex(/^[0-9a-f-]{36}$/, { error: "Utente non valido." });

function friendNotification(db: D1Database, userId: string, type: "friend_request" | "friend_accepted", actorId: string, now: number) {
  return db
    .prepare("INSERT INTO friend_notifications (id, user_id, type, actor_id, created_at) VALUES (?, ?, ?, ?, ?)")
    .bind(crypto.randomUUID(), userId, type, actorId, now);
}

export const userRoutes = new Hono<AppEnv>();

/** Ricerca utenti per username: trova chi ha uno username che inizia con quello che scrivi (almeno 2 caratteri). */
userRoutes.get("/search", async (c) => {
  const me = c.get("user");
  const q = (c.req.query("q") ?? "").trim().replace(/^@/, "");
  if (q.length < 2) return c.json({ users: [] });
  if (q.length > 40) throw new ApiError("VALIDATION", "Ricerca troppo lunga.");
  if (await hitLimit(c.env.DB, `search:${me.id}`, 60, 60 * 1000)) throw new ApiError("RATE_LIMITED");
  // LIKE con i caratteri speciali neutralizzati
  const like = `${q.replace(/[\\%_]/g, (ch) => `\\${ch}`)}%`;
  const { results } = await c.env.DB.prepare(
    `SELECT u.id, u.username, u.display_name, u.avatar_key, f.status, f.requested_by
       FROM users u
       LEFT JOIN friendships f
         ON f.user_a = MIN(u.id, ?1) AND f.user_b = MAX(u.id, ?1)
      WHERE u.id <> ?1 AND u.username LIKE ?2 ESCAPE '\\'
      ORDER BY (u.username = ?3 COLLATE NOCASE) DESC, length(u.username), u.username COLLATE NOCASE
      LIMIT 20`,
  )
    .bind(me.id, like, q)
    .all<UserRow & { status: string | null; requested_by: string | null }>();
  const users: FriendUser[] = results.map((r) => ({
    user: toUserPublic(r),
    status: !r.status ? "none" : r.status === "accepted" ? "friends" : r.requested_by === me.id ? "outgoing" : "incoming",
  }));
  return c.json({ users });
});

export const friendRoutes = new Hono<AppEnv>();

/** Amici, richieste ricevute e richieste inviate. */
friendRoutes.get("/", async (c) => {
  const me = c.get("user");
  const { results } = await c.env.DB.prepare(
    `SELECT u.id, u.username, u.display_name, u.avatar_key, f.status, f.requested_by
       FROM friendships f
       JOIN users u ON u.id = CASE WHEN f.user_a = ?1 THEN f.user_b ELSE f.user_a END
      WHERE f.user_a = ?1 OR f.user_b = ?1
      ORDER BY u.display_name COLLATE NOCASE`,
  )
    .bind(me.id)
    .all<UserRow & { status: string; requested_by: string }>();
  const out: FriendsOverview = { friends: [], incoming: [], outgoing: [] };
  for (const r of results) {
    const u = toUserPublic(r);
    if (r.status === "accepted") out.friends.push(u);
    else if (r.requested_by === me.id) out.outgoing.push(u);
    else out.incoming.push(u);
  }
  return c.json(out);
});

/** Manda la richiesta, oppure accetta quella ricevuta. */
friendRoutes.post("/:userId", async (c) => {
  const me = c.get("user");
  const other = parse(userIdSchema, c.req.param("userId"));
  if (other === me.id) throw new ApiError("VALIDATION", "Non puoi aggiungere te stesso.");
  const exists = await c.env.DB.prepare("SELECT 1 FROM users WHERE id = ?").bind(other).first();
  if (!exists) throw new ApiError("NOT_FOUND", "Utente non trovato.");
  const [a, b] = pair(me.id, other);
  const now = Date.now();
  const status = await friendStatus(c.env.DB, me.id, other);
  if (status === "incoming") {
    await c.env.DB.batch([
      c.env.DB.prepare("UPDATE friendships SET status = 'accepted', accepted_at = ? WHERE user_a = ? AND user_b = ? AND status = 'pending'").bind(now, a, b),
      // la richiesta ricevuta non serve più nell'elenco; chi l'aveva mandata viene avvisato
      c.env.DB.prepare("DELETE FROM friend_notifications WHERE user_id = ? AND actor_id = ? AND type = 'friend_request'").bind(me.id, other),
      friendNotification(c.env.DB, other, "friend_accepted", me.id, now),
    ]);
  } else if (status === "none") {
    if (await hitLimit(c.env.DB, `friendreq:${me.id}`, 50, 60 * 60 * 1000)) throw new ApiError("RATE_LIMITED");
    const count = await c.env.DB.prepare(`SELECT COUNT(*) AS n FROM (${FRIEND_IDS_SQL})`).bind(me.id).first<{ n: number }>();
    if ((count?.n ?? 0) >= MAX_FRIENDS) throw new ApiError("CONFLICT", `Puoi avere al massimo ${MAX_FRIENDS} amici.`);
    const res = await c.env.DB.prepare(
      "INSERT INTO friendships (user_a, user_b, requested_by, status, created_at) VALUES (?, ?, ?, 'pending', ?) ON CONFLICT DO NOTHING",
    )
      .bind(a, b, me.id, now)
      .run();
    if (res.meta.changes) await friendNotification(c.env.DB, other, "friend_request", me.id, now).run();
  }
  return c.json({ status: await friendStatus(c.env.DB, me.id, other) satisfies FriendStatus });
});

/** Annulla la richiesta inviata, rifiuta quella ricevuta o rimuove l'amicizia. */
friendRoutes.delete("/:userId", async (c) => {
  const me = c.get("user");
  const other = parse(userIdSchema, c.req.param("userId"));
  const [a, b] = pair(me.id, other);
  await c.env.DB.batch([
    c.env.DB.prepare("DELETE FROM friendships WHERE user_a = ? AND user_b = ?").bind(a, b),
    // una richiesta annullata o rifiutata sparisce anche dalle notifiche
    c.env.DB.prepare(
      "DELETE FROM friend_notifications WHERE type = 'friend_request' AND ((user_id = ?1 AND actor_id = ?2) OR (user_id = ?2 AND actor_id = ?1))",
    ).bind(me.id, other),
  ]);
  return c.json({ status: "none" satisfies FriendStatus });
});

/**
 * Post che riguardano i tuoi amici, da tutti i gruppi (anche quelli di cui non fai parte).
 * Dove non sei membro il post è in sola lettura: canVote è false e i voti restano segreti come per tutti.
 */
export const friendFeedRoutes = new Hono<AppEnv>();

friendFeedRoutes.get("/", async (c) => {
  const me = c.get("user");
  const cursorParam = c.req.query("cursor");
  const cursor = cursorParam ? decodeCursor(cursorParam) : null;
  if (cursorParam && !cursor) throw new ApiError("BAD_REQUEST", "Cursore di paginazione non valido.");
  const where = [`p.target_user_id IN (${FRIEND_IDS_SQL})`];
  const binds: unknown[] = [];
  if (cursor) {
    where.push("(p.created_at < ?2 OR (p.created_at = ?2 AND p.id < ?3))");
    binds.push(cursor.createdAt, cursor.id);
  }
  const rows = await queryPosts(c.env.DB, me.id, where.join(" AND "), binds, `ORDER BY p.created_at DESC, p.id DESC LIMIT ${PAGE_SIZE + 1}`);
  const items = rows.slice(0, PAGE_SIZE);
  const last = items.at(-1);

  const groupIds = [...new Set(items.map((p) => p.groupId))];
  const groups: Record<string, { name: string; emoji: string }> = {};
  if (groupIds.length) {
    const { results } = await c.env.DB.prepare(`SELECT id, name, emoji FROM groups WHERE id IN (${groupIds.map((_, i) => `?${i + 1}`).join(",")})`)
      .bind(...groupIds)
      .all<{ id: string; name: string; emoji: string }>();
    for (const g of results) groups[g.id] = { name: g.name, emoji: g.emoji };
  }
  const page: Page<Post> & { groups: typeof groups } = {
    items,
    nextCursor: rows.length > PAGE_SIZE && last ? encodeCursor(last.createdAt, last.id) : null,
    groups,
  };
  return c.json(page);
});
