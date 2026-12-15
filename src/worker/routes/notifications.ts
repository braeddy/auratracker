import { Hono } from "hono";
import { markReadSchema } from "../../shared/schemas";
import type { AppNotification, NotificationTodo, NotificationType, Page } from "../../shared/types";
import { ApiError } from "../lib/errors";
import { readJson } from "../lib/validate";
import { blockedBetweenSql, decodeCursor, encodeCursor, PENDING_VOTE_WINDOW_MS, VISIBLE_SQL, voteTodoSql } from "../services/posts";
import { toUserPublic, type AppEnv } from "../types";

const PAGE_SIZE = 30;
/** Quante cose al massimo per tipo in «Da fare» (dalla 2.30.0). */
const TODO_LIMIT = 30;

/** I «mi piace» ai commenti (dalla 2.30.0): contano solo se il «mi piace» c'è ancora. */
const LIKE_STILL_THERE = "EXISTS (SELECT 1 FROM feed_comment_likes l WHERE l.comment_id = cl.comment_id AND l.user_id = cl.actor_id)";

/**
 * Tutte le notifiche di ?1: quelle di sempre più le menzioni nei commenti (dalla 2.18.0, in una tabella a parte
 * perché il CHECK sui tipi di user_notifications non si può cambiare) e, dalla 2.23.0, le richieste di consenso per
 * foto e video (post_media_consents). `status` (dalla 2.30.0) è la risposta sulle foto, solo per queste.
 * Con `likes` (dalla 2.30.0) anche i «mi piace» ai tuoi commenti: solo i client che li conoscono li chiedono
 * (`?likes=1`), perché l'app 0.25 non sa mostrarli.
 */
const allNotifications = (likes: boolean) => `(
  SELECT id, user_id, type, post_id, actor_id, read_at, created_at, NULL AS status FROM user_notifications WHERE user_id = ?1
  UNION ALL
  SELECT id, user_id, 'comment_mention' AS type, post_id, actor_id, read_at, created_at, NULL AS status FROM mention_notifications WHERE user_id = ?1
  UNION ALL
  SELECT id, user_id, 'media_consent' AS type, post_id, actor_id, read_at, created_at, status FROM post_media_consents WHERE user_id = ?1${
    likes
      ? `
  UNION ALL
  SELECT id, user_id, 'comment_like' AS type, post_id, actor_id, read_at, created_at, NULL AS status FROM comment_like_notifications cl
   WHERE user_id = ?1 AND ${LIKE_STILL_THERE}`
      : ""
  }
)`;

/**
 * Solo le non lette (dalla 2.22.0): con gli indici parziali `read_at IS NULL` (migrazione 0022) la campanella,
 * chiesta ogni minuto, legge le notifiche non lette invece di tutte quelle della persona.
 */
const unreadNotifications = (likes: boolean) => `(
  SELECT post_id, actor_id FROM user_notifications WHERE user_id = ?1 AND read_at IS NULL
  UNION ALL
  SELECT post_id, actor_id FROM mention_notifications WHERE user_id = ?1 AND read_at IS NULL
  UNION ALL
  SELECT post_id, actor_id FROM post_media_consents WHERE user_id = ?1 AND read_at IS NULL${
    likes ? `
  UNION ALL
  SELECT post_id, actor_id FROM comment_like_notifications cl WHERE user_id = ?1 AND read_at IS NULL AND ${LIKE_STILL_THERE}` : ""
  }
)`;

/** Il client conosce le notifiche dei «mi piace» ai commenti (dalla 2.30.0). */
const wantsLikes = (q: string | undefined) => q === "1";

/** Le tabelle delle notifiche che si segnano come lette. */
const READ_TABLES = ["user_notifications", "mention_notifications", "post_media_consents", "comment_like_notifications"];

/** Colonne di chi ha fatto l'azione (alias `a`), della prima persona del post (`t`) e quante altre (`p`). */
const PEOPLE_COLS = `a.id AS a_id, a.username AS a_username, a.display_name AS a_display_name, a.avatar_key AS a_avatar_key, a.verified_at AS a_verified_at,
            t.id AS t_id, t.username AS t_username, t.display_name AS t_display_name, t.avatar_key AS t_avatar_key, t.verified_at AS t_verified_at,
            (SELECT COUNT(*) FROM feed_post_people pp WHERE pp.post_id = p.id) AS others`;

interface PeopleRow {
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
  others: number | null;
}

const user = (id: string | null, username: string | null, name: string | null, avatar: string | null, verified: number | null) =>
  id ? toUserPublic({ id, username: username!, display_name: name!, avatar_key: avatar, verified_at: verified }) : null;
const people = (r: PeopleRow) => ({
  actor: user(r.a_id, r.a_username, r.a_display_name, r.a_avatar_key, r.a_verified_at),
  target: user(r.t_id, r.t_username, r.t_display_name, r.t_avatar_key, r.t_verified_at),
  othersCount: r.others ?? 0,
});

export const notificationRoutes = new Hono<AppEnv>();

notificationRoutes.get("/", async (c) => {
  const me = c.get("user");
  const cursorParam = c.req.query("cursor");
  const likes = wantsLikes(c.req.query("likes"));
  const cursor = cursorParam ? decodeCursor(cursorParam) : null;
  if (cursorParam && !cursor) throw new ApiError("BAD_REQUEST", "Cursore di paginazione non valido.");
  // Dalla 2.30.0 ogni notifica che chiede qualcosa dice se aspetta ancora (todo, ed è in «Da fare») o come è finita.
  // ?2 = da quando un post aspetta la tua aura, con la stessa regola del numero nella Home e di «Da fare».
  const { results } = await c.env.DB.prepare(
    `SELECT n.id, n.type, n.post_id, n.read_at, n.created_at, n.status, p.awaiting_at, ${PEOPLE_COLS},
            CASE WHEN n.type = 'vote_needed' THEN (SELECT v.value FROM feed_votes v WHERE v.post_id = n.post_id AND v.user_id = ?1) END AS my_vote,
            CASE WHEN n.type = 'vote_needed' AND ${voteTodoSql("?2")} AND ${VISIBLE_SQL} THEN 1 ELSE 0 END AS vote_todo,
            CASE WHEN n.type = 'friend_request' THEN
              EXISTS (SELECT 1 FROM friendships f WHERE f.user_a = MIN(n.actor_id, ?1) AND f.user_b = MAX(n.actor_id, ?1)
                         AND f.status = 'pending' AND f.requested_by = n.actor_id) END AS friend_todo
       FROM ${allNotifications(likes)} n
       LEFT JOIN users a ON a.id = n.actor_id
       LEFT JOIN feed_posts p ON p.id = n.post_id
       LEFT JOIN users t ON t.id = p.target_user_id
      WHERE n.user_id = ?1 AND (n.post_id IS NULL OR (p.archived_at IS NULL AND p.audience <> 'close' AND (p.hidden_at IS NULL OR p.author_id = ?1)))
        AND (n.actor_id IS NULL OR NOT ${blockedBetweenSql("n.actor_id", "?1")}) ${cursor ? "AND (n.created_at < ?3 OR (n.created_at = ?3 AND n.id < ?4))" : ""}
      ORDER BY n.created_at DESC, n.id DESC
      LIMIT ${PAGE_SIZE + 1}`,
  )
    .bind(me.id, Date.now() - PENDING_VOTE_WINDOW_MS, ...(cursor ? [cursor.createdAt, cursor.id] : []))
    .all<
      PeopleRow & {
        id: string;
        type: NotificationType;
        post_id: string | null;
        read_at: number | null;
        created_at: number;
        status: string | null;
        awaiting_at: number | null;
        my_vote: string | null;
        vote_todo: number;
        friend_todo: number | null;
      }
    >();
  const items: AppNotification[] = results.slice(0, PAGE_SIZE).map((r) => {
    const n: AppNotification = { id: r.id, type: r.type, postId: r.post_id, read: r.read_at !== null, createdAt: r.created_at, ...people(r) };
    if (r.type === "vote_needed") {
      if (r.vote_todo) n.todo = true;
      else if (r.my_vote !== null && r.my_vote !== "0") Object.assign(n, { outcome: "voted", myAura: r.my_vote });
    } else if (r.type === "friend_request") {
      // accettata o rifiutata, la notifica si cancella (routes/friends.ts): qui resta solo se aspetta ancora
      if (r.friend_todo) n.todo = true;
    } else if (r.type === "media_consent") {
      if (r.status === "pending" && r.awaiting_at !== null) n.todo = true;
      else if (r.status === "approved" || r.status === "rejected" || r.status === "expired") n.outcome = r.status;
    }
    return n;
  });
  const last = items.at(-1);
  const page: Page<AppNotification> = { items, nextCursor: results.length > PAGE_SIZE && last ? encodeCursor(last.createdAt, last.id) : null };
  return c.json(page);
});

/**
 * «Da fare» (dalla 2.30.0): quello che aspetta una tua risposta, preso dalle tabelle e non dalle notifiche, così non
 * manca niente e non ci sono doppioni. Prima le foto da approvare, poi le richieste d'amicizia, poi i post degli
 * ultimi 7 giorni che aspettano la tua aura (stessa regola del numero nella Home). Ognuno al massimo TODO_LIMIT.
 * Gli id: quello della richiesta di consenso, `fr:<persona>` e `v:<post>`.
 */
notificationRoutes.get("/todo", async (c) => {
  const me = c.get("user");
  const db = c.env.DB;
  type Row = PeopleRow & { id: string; post_id: string | null; created_at: number };
  const [consents, requests, votes] = await db.batch<Row>([
    db
      .prepare(
        `SELECT mc.id, mc.post_id, mc.created_at, ${PEOPLE_COLS}
           FROM post_media_consents mc
           JOIN feed_posts p ON p.id = mc.post_id
           LEFT JOIN users a ON a.id = mc.actor_id
           LEFT JOIN users t ON t.id = p.target_user_id
          WHERE mc.user_id = ?1 AND mc.status = 'pending' AND p.awaiting_at IS NOT NULL AND p.archived_at IS NULL
            AND (mc.actor_id IS NULL OR NOT ${blockedBetweenSql("mc.actor_id", "?1")})
          ORDER BY mc.created_at DESC LIMIT ${TODO_LIMIT}`,
      )
      .bind(me.id),
    db
      .prepare(
        `SELECT 'fr:' || f.requested_by AS id, NULL AS post_id, f.created_at, ${PEOPLE_COLS}
           FROM friendships f
           JOIN users a ON a.id = f.requested_by
           -- una richiesta d'amicizia non ha un post: p e t restano vuoti, solo per le colonne di PEOPLE_COLS
           LEFT JOIN feed_posts p ON 0
           LEFT JOIN users t ON 0
          WHERE (f.user_a = ?1 OR f.user_b = ?1) AND f.status = 'pending' AND f.requested_by <> ?1
            AND NOT ${blockedBetweenSql("f.requested_by", "?1")}
          ORDER BY f.created_at DESC LIMIT ${TODO_LIMIT}`,
      )
      .bind(me.id),
    db
      .prepare(
        `SELECT 'v:' || p.id AS id, p.id AS post_id, p.created_at, ${PEOPLE_COLS}
           FROM feed_posts p
           LEFT JOIN users a ON a.id = p.author_id
           LEFT JOIN users t ON t.id = p.target_user_id
          WHERE ${voteTodoSql("?2")} AND ${VISIBLE_SQL}
          ORDER BY p.created_at DESC LIMIT ${TODO_LIMIT}`,
      )
      .bind(me.id, Date.now() - PENDING_VOTE_WINDOW_MS),
  ]);
  const map = (rows: Row[] | undefined, type: NotificationType) =>
    (rows ?? []).map((r): AppNotification => ({ id: r.id, type, postId: r.post_id, read: true, createdAt: r.created_at, todo: true, ...people(r) }));
  const todo: NotificationTodo = {
    items: [...map(consents?.results, "media_consent"), ...map(requests?.results, "friend_request"), ...map(votes?.results, "vote_needed")],
  };
  return c.json(todo);
});

notificationRoutes.get("/unread-count", async (c) => {
  // le notifiche dei post di prima dell'azzeramento non si vedono più (dalla 2.2.0), quindi non contano
  const row = await c.env.DB.prepare(
    `SELECT COUNT(*) AS n FROM ${unreadNotifications(wantsLikes(c.req.query("likes")))} n LEFT JOIN feed_posts p ON p.id = n.post_id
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
    // post aperti: le menzioni nei loro commenti sono viste (dalla 2.18.0), e i «mi piace» ai tuoi commenti (dalla 2.30.0)
    const ph = mentionPostIds.map((_, i) => `?${i + 3}`).join(",");
    await c.env.DB.batch(
      ["mention_notifications", "comment_like_notifications"].map((t) =>
        c.env.DB.prepare(`UPDATE ${t} SET read_at = ?2 WHERE user_id = ?1 AND read_at IS NULL AND post_id IN (${ph})`).bind(me.id, now, ...mentionPostIds),
      ),
    );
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
      READ_TABLES.map((t) =>
        c.env.DB.prepare(`UPDATE ${t} SET read_at = ?2 WHERE user_id = ?1 AND read_at IS NULL AND id IN (${ph})`).bind(me.id, now, ...ids),
      ),
    );
  } else if (!mentionPostIds) {
    await c.env.DB.batch(
      READ_TABLES.map((t) =>
        c.env.DB.prepare(`UPDATE ${t} SET read_at = ? WHERE user_id = ? AND read_at IS NULL`).bind(now, me.id),
      ),
    );
  }
  return c.json({ ok: true });
});
