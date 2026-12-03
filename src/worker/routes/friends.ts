import { Hono } from "hono";
import { z } from "zod";
import type { FriendsOverview, FriendSuggestion, FriendUser, UserPublic } from "../../shared/types";
import { ApiError } from "../lib/errors";
import { hitLimit } from "../lib/ratelimit";
import { parse } from "../lib/validate";
import { FRIEND_IDS_SQL, friendStatus, pair, type FriendStatus } from "../services/friends";
import { toUserPublic, type AppEnv, type UserRow } from "../types";

const MAX_FRIENDS = 500;
const userIdSchema = z.string().regex(/^[0-9a-f-]{36}$/, { error: "Utente non valido." });

function friendNotification(db: D1Database, userId: string, type: "friend_request" | "friend_accepted", actorId: string, now: number) {
  return db
    .prepare("INSERT INTO user_notifications (id, user_id, type, actor_id, created_at) VALUES (?, ?, ?, ?, ?)")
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

const SUGGESTIONS_LIMIT = 10;

/**
 * Persone che potresti conoscere (dalla 1.8.0): amici dei tuoi amici e chi è nei tuoi stessi gruppi.
 * Prima chi ha più amici in comune, poi chi condivide più gruppi. Mai te, i tuoi amici o chi ha già
 * una richiesta in sospeso con te (le richieste ricevute e inviate hanno già il loro elenco).
 */
friendRoutes.get("/suggestions", async (c) => {
  const me = c.get("user");
  const db = c.env.DB;
  const { results } = await db
    .prepare(
      `WITH mine(id) AS (${FRIEND_IDS_SQL}),
            fof AS (
              SELECT CASE WHEN f.user_a = m.id THEN f.user_b ELSE f.user_a END AS cand, m.id AS via
                FROM mine m JOIN friendships f ON (f.user_a = m.id OR f.user_b = m.id) AND f.status = 'accepted'
            ),
            grp AS (
              SELECT other.user_id AS cand, other.group_id
                FROM group_members mg JOIN group_members other ON other.group_id = mg.group_id
               WHERE mg.user_id = ?1
            ),
            cands AS (
              SELECT cand, COUNT(DISTINCT via) AS mutual, 0 AS shared_groups FROM fof GROUP BY cand
              UNION ALL
              SELECT cand, 0, COUNT(DISTINCT group_id) FROM grp GROUP BY cand
            )
       SELECT u.id, u.username, u.display_name, u.avatar_key, SUM(c.mutual) AS mutual, SUM(c.shared_groups) AS shared_groups,
              (SELECT g.name FROM groups g JOIN group_members a ON a.group_id = g.id AND a.user_id = ?1
                 JOIN group_members b ON b.group_id = g.id AND b.user_id = u.id
                ORDER BY g.name COLLATE NOCASE LIMIT 1) AS group_name
         FROM cands c JOIN users u ON u.id = c.cand
        WHERE u.id <> ?1
          AND NOT EXISTS (SELECT 1 FROM friendships f WHERE f.user_a = MIN(u.id, ?1) AND f.user_b = MAX(u.id, ?1))
        GROUP BY u.id
        ORDER BY SUM(c.mutual) DESC, SUM(c.shared_groups) DESC, u.display_name COLLATE NOCASE
        LIMIT ${SUGGESTIONS_LIMIT}`,
    )
    .bind(me.id)
    .all<UserRow & { mutual: number; shared_groups: number; group_name: string | null }>();

  // Alcuni amici in comune per ciascuno: i miei amici che sono anche amici suoi.
  const mutualOf = new Map<string, UserPublic[]>();
  const withMutual = results.filter((r) => r.mutual > 0).map((r) => r.id);
  if (withMutual.length) {
    const { results: pairs } = await db
      .prepare(
        `WITH mine(id) AS (${FRIEND_IDS_SQL})
         SELECT CASE WHEN f.user_a = m.id THEN f.user_b ELSE f.user_a END AS cand,
                u.id, u.username, u.display_name, u.avatar_key
           FROM mine m
           JOIN friendships f ON (f.user_a = m.id OR f.user_b = m.id) AND f.status = 'accepted'
           JOIN users u ON u.id = m.id
          WHERE (CASE WHEN f.user_a = m.id THEN f.user_b ELSE f.user_a END) IN (${withMutual.map((_, i) => `?${i + 2}`).join(",")})
          ORDER BY u.display_name COLLATE NOCASE`,
      )
      .bind(me.id, ...withMutual)
      .all<UserRow & { cand: string }>();
    for (const p of pairs) {
      const list = mutualOf.get(p.cand) ?? [];
      if (list.length < 3) list.push(toUserPublic(p));
      mutualOf.set(p.cand, list);
    }
  }

  const suggestions: FriendSuggestion[] = results.map((r) => ({
    user: toUserPublic(r),
    mutualCount: r.mutual,
    mutualFriends: mutualOf.get(r.id) ?? [],
    groupName: r.shared_groups > 0 ? r.group_name : null,
  }));
  return c.json({ suggestions });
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
      c.env.DB.prepare("DELETE FROM user_notifications WHERE user_id = ? AND actor_id = ? AND type = 'friend_request'").bind(me.id, other),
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
      "DELETE FROM user_notifications WHERE type = 'friend_request' AND ((user_id = ?1 AND actor_id = ?2) OR (user_id = ?2 AND actor_id = ?1))",
    ).bind(me.id, other),
  ]);
  return c.json({ status: "none" satisfies FriendStatus });
});
