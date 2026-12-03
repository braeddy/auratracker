import { Hono } from "hono";
import { createPostSchema, voteSchema } from "../../shared/schemas";
import type { Page, Post, VoteEntry } from "../../shared/types";
import { ApiError } from "../lib/errors";
import { readJson } from "../lib/validate";
import { applyContribution, guard, isGuardFailure } from "../services/contributions";
import { areFriends, FRIEND_IDS_SQL, friendIdsSql } from "../services/friends";
import { notificationStmts } from "../services/notifications";
import { seasonStart } from "../services/season";
import { decodeCursor, encodeCursor, getPost, queryPosts, requireVisiblePost } from "../services/posts";
import { toUserPublic, type AppEnv, type UserRow } from "../types";
import { auraSortKey } from "../../shared/aura";

const PAGE_SIZE = 20;
const PENDING_WINDOW_MS = 7 * 24 * 60 * 60 * 1000;

/**
 * GET /api/feed: post che riguardano un tuo amico o sono scritti da un tuo amico (più i tuoi), dal più recente.
 * ?user=<id> → solo i post su quella persona; ?author=<id> → solo quelli scritti da lei su altri (profilo).
 * Sempre e solo tra quelli che puoi vedere.
 */
export const feedRoutes = new Hono<AppEnv>();

feedRoutes.get("/", async (c) => {
  const me = c.get("user");
  const db = c.env.DB;
  const cursorParam = c.req.query("cursor");
  const cursor = cursorParam ? decodeCursor(cursorParam) : null;
  if (cursorParam && !cursor) throw new ApiError("BAD_REQUEST", "Cursore di paginazione non valido.");
  const userFilter = c.req.query("user");
  const authorFilter = c.req.query("author");

  const where = ["1"];
  const binds: unknown[] = [];
  if (cursor) {
    where.push(`(p.created_at < ?${binds.length + 2} OR (p.created_at = ?${binds.length + 2} AND p.id < ?${binds.length + 3}))`);
    binds.push(cursor.createdAt, cursor.id);
  }
  if (userFilter) {
    where.push(`p.target_user_id = ?${binds.length + 2}`);
    binds.push(userFilter);
  }
  if (authorFilter) {
    // i post su di sé stanno già tra quelli «su» di lei
    where.push(`p.author_id = ?${binds.length + 2} AND p.target_user_id <> ?${binds.length + 2}`);
    binds.push(authorFilter);
  }
  const rows = await queryPosts(db, me.id, where.join(" AND "), binds, `ORDER BY p.created_at DESC, p.id DESC LIMIT ${PAGE_SIZE + 1}`);
  const items = rows.slice(0, PAGE_SIZE);
  const last = items.at(-1);
  const page: Page<Post> = { items, nextCursor: rows.length > PAGE_SIZE && last ? encodeCursor(last.createdAt, last.id) : null };
  return c.json(page);
});

/** Rotte sotto /api/posts */
export const postRoutes = new Hono<AppEnv>();

/**
 * Crea un post su un tuo amico (o su di te).
 * L'aura scelta dall'autore è la sua aggiunta e si somma subito (sui post su di sé non c'è: decidono gli amici).
 */
postRoutes.post("/", async (c) => {
  const me = c.get("user");
  const db = c.env.DB;
  const input = await readJson(c, createPostSchema);
  const target = await db.prepare("SELECT id, username, display_name, avatar_key FROM users WHERE id = ?").bind(input.targetUserId).first<UserRow>();
  if (!target) throw new ApiError("VALIDATION", "Persona non trovata.", { targetUserId: "Persona non valida." });
  const self = target.id === me.id;
  if (!self && !(await areFriends(db, me.id, target.id))) {
    throw new ApiError("FORBIDDEN", "Puoi pubblicare solo post sui tuoi amici (o su di te).");
  }
  const value = self ? null : input.proposedValue;
  if (!self && (!value || value === "0")) {
    throw new ApiError("VALIDATION", "Scegli quanta aura dare.", { proposedValue: "Scegli quanta aura dare." });
  }

  if (input.imageKey) {
    // La foto (o il video) deve essere stata caricata da me e non ancora usata.
    const up = await db
      .prepare("SELECT 1 FROM uploads WHERE key = ? AND user_id = ? AND kind = 'post' AND attached_at IS NULL")
      .bind(input.imageKey, me.id)
      .first();
    if (!up) throw new ApiError("VALIDATION", "Immagine non valida.", { imageKey: "Immagine non valida." });
  }

  const { results: friendRows } = await db.prepare(friendIdsSql("?1")).bind(target.id).all<Record<string, string>>();
  const friendIds = friendRows.map((r) => Object.values(r)[0]!).filter((id) => id !== target.id && id !== me.id);

  const id = crypto.randomUUID();
  const now = Date.now();
  const stmts: D1PreparedStatement[] = [
    db
      .prepare(
        `INSERT INTO feed_posts (id, author_id, target_user_id, body, image_key, proposed_value, status, created_at, closes_at, eligible_count)
         VALUES (?, ?, ?, ?, ?, ?, 'open', ?, ?, 0)`,
      )
      .bind(id, me.id, target.id, input.body, input.imageKey ?? null, value ?? "0", now, now),
  ];
  if (input.imageKey) stmts.push(db.prepare("UPDATE uploads SET attached_at = ? WHERE key = ?").bind(now, input.imageKey));
  if (value) {
    stmts.push(db.prepare("INSERT INTO feed_votes (post_id, user_id, value, created_at, updated_at) VALUES (?, ?, ?, ?, ?)").bind(id, me.id, value, now, now));
  }
  stmts.push(
    ...notificationStmts(
      db,
      [
        ...(self ? [] : [{ userId: target.id, type: "post_about_you" as const, postId: id, actorId: me.id }]),
        // «vote_needed» = «nuovo post su un tuo amico: dai la tua aura»
        ...friendIds.map((uid) => ({ userId: uid, type: "vote_needed" as const, postId: id, actorId: me.id })),
      ],
      now,
    ),
  );
  await db.batch(stmts);
  if (value) await applyContribution(db, id, me.id, now);
  return c.json({ post: await getPost(db, me.id, id) }, 201);
});

postRoutes.get("/:postId", async (c) => {
  const me = c.get("user");
  const postId = c.req.param("postId");
  await requireVisiblePost(c.env.DB, me.id, postId);
  return c.json({ post: await getPost(c.env.DB, me.id, postId) });
});

/** Controlla che `me` possa dare aura sul post (amico della persona, non lei, post aperto). */
async function requireGiver(db: D1Database, meId: string, postId: string) {
  const post = await requireVisiblePost(db, meId, postId);
  if (post.target_user_id === meId) throw new ApiError("FORBIDDEN", "Non puoi darti aura da solo: ci pensano i tuoi amici.");
  if (post.status !== "open") throw new ApiError("CONFLICT", "Questo post è di prima della versione 1.0: la votazione è conclusa.");
  if (post.archived_at !== null) throw new ApiError("CONFLICT", "Questo post è di prima dell'azzeramento dell'aura: è solo un ricordo.");
  if (!(await areFriends(db, meId, post.target_user_id))) throw new ApiError("FORBIDDEN", "Possono dare aura solo gli amici della persona.");
  return post;
}

/** PUT /api/posts/:id/aura { value } → dai (o cambi) la tua aura sul post. "0" la toglie. */
postRoutes.put("/:postId/aura", async (c) => {
  const me = c.get("user");
  const postId = c.req.param("postId");
  const db = c.env.DB;
  await requireGiver(db, me.id, postId);
  const { value } = await readJson(c, voteSchema);
  const now = Date.now();
  await db
    .prepare(
      `INSERT INTO feed_votes (post_id, user_id, value, created_at, updated_at) VALUES (?1, ?2, ?3, ?4, ?4)
       ON CONFLICT (post_id, user_id) DO UPDATE SET value = excluded.value, updated_at = excluded.updated_at`,
    )
    .bind(postId, me.id, value, now)
    .run();
  await applyContribution(db, postId, me.id, now);
  return c.json({ post: await getPost(db, me.id, postId) });
});

/** DELETE /api/posts/:id/aura → togli la tua aura dal post. */
postRoutes.delete("/:postId/aura", async (c) => {
  const me = c.get("user");
  const postId = c.req.param("postId");
  const db = c.env.DB;
  await requireGiver(db, me.id, postId);
  const now = Date.now();
  await db.prepare("UPDATE feed_votes SET value = '0', updated_at = ? WHERE post_id = ? AND user_id = ?").bind(now, postId, me.id).run();
  await applyContribution(db, postId, me.id, now);
  return c.json({ post: await getPost(db, me.id, postId) });
});

/** Chi ha dato quanta aura (per i post vecchi: chi ha votato cosa; mai per le votazioni non valide). */
postRoutes.get("/:postId/aura", async (c) => {
  const me = c.get("user");
  const postId = c.req.param("postId");
  const post = await requireVisiblePost(c.env.DB, me.id, postId);
  if (post.status === "invalid") return c.json({ votes: [] satisfies VoteEntry[] });
  const { results } = await c.env.DB.prepare(
    `SELECT u.id, u.username, u.display_name, u.avatar_key, v.value
       FROM feed_votes v JOIN users u ON u.id = v.user_id
      WHERE v.post_id = ?
      ORDER BY v.updated_at DESC`,
  )
    .bind(postId)
    .all<UserRow & { value: string }>();
  const votes: VoteEntry[] = results.map((r) => ({ user: toUserPublic(r), value: r.value }));
  return c.json({ votes });
});

/**
 * Elimina un post: solo chi l'ha scritto.
 * L'aura che aveva portato viene tolta e lo storico ricalcolato, tutto in una transazione.
 */
postRoutes.delete("/:postId", async (c) => {
  const me = c.get("user");
  const postId = c.req.param("postId");
  const db = c.env.DB;
  const visible = await requireVisiblePost(db, me.id, postId);
  if (visible.author_id !== me.id) throw new ApiError("FORBIDDEN", "Puoi eliminare solo i post che hai scritto tu.");
  const post = await db.prepare("SELECT target_user_id, image_key FROM feed_posts WHERE id = ?").bind(postId).first<{ target_user_id: string; image_key: string | null }>();
  if (!post) throw new ApiError("NOT_FOUND", "Post non trovato.");
  const userId = post.target_user_id;
  // Contano solo i movimenti dall'ultimo azzeramento: un post di prima non cambia più l'aura.
  const since = await seasonStart(db);

  for (let attempt = 0; attempt < 6; attempt++) {
    const user = await db.prepare("SELECT aura FROM users WHERE id = ?").bind(userId).first<{ aura: string }>();
    const { results: events } = await db
      .prepare("SELECT id, post_id, delta, total_after FROM aura_events WHERE user_id = ? AND created_at >= ? ORDER BY rowid")
      .bind(userId, since)
      .all<{ id: string; post_id: string; delta: string; total_after: string }>();
    const removed = events.filter((e) => e.post_id === postId).reduce((s, e) => s + BigInt(e.delta), 0n);
    const stmts: D1PreparedStatement[] = [
      // Nessun movimento nuovo nel frattempo (altrimenti si riprova con i numeri aggiornati).
      guard(db, "(SELECT COUNT(*) FROM aura_events WHERE user_id = ? AND created_at >= ?) = ?", userId, since, events.length),
      // Aggiunte non ancora sommate su questo post: l'aggiornamento è in corso, si riprova.
      guard(db, "NOT EXISTS (SELECT 1 FROM feed_votes WHERE post_id = ? AND applied IS NOT value)", postId),
    ];
    if (user && removed !== 0n) {
      const total = BigInt(user.aura) - removed;
      stmts.push(
        guard(db, "EXISTS (SELECT 1 FROM users WHERE id = ? AND aura = ?)", userId, user.aura),
        db.prepare("UPDATE users SET aura = ?, aura_sort = ? WHERE id = ?").bind(total.toString(), auraSortKey(total), userId),
      );
      // I movimenti successivi restano, ma i loro totali si spostano di quanto tolto prima di loro.
      let shift = 0n;
      for (const e of events) {
        if (e.post_id === postId) {
          shift += BigInt(e.delta);
          continue;
        }
        if (shift === 0n) continue;
        const t = BigInt(e.total_after) - shift;
        stmts.push(db.prepare("UPDATE aura_events SET total_after = ?, total_after_sort = ? WHERE id = ?").bind(t.toString(), auraSortKey(t), e.id));
      }
    }
    // Aggiunte, commenti, reazioni, notifiche e storico se ne vanno in cascata.
    stmts.push(db.prepare("DELETE FROM feed_posts WHERE id = ?").bind(postId));
    // Se era un post copiato dai gruppi, via anche la copia vecchia.
    stmts.push(db.prepare("DELETE FROM posts WHERE id = ?").bind(postId));
    if (post.image_key) stmts.push(db.prepare("DELETE FROM uploads WHERE key = ?").bind(post.image_key));
    try {
      await db.batch(stmts);
      if (post.image_key) c.executionCtx.waitUntil(c.env.BUCKET.delete(post.image_key));
      return c.json({ ok: true });
    } catch (err) {
      if (!isGuardFailure(err)) throw err;
    }
  }
  throw new ApiError("CONFLICT", "Il post è cambiato proprio adesso. Riprova.");
});

/** Post degli ultimi 7 giorni sui tuoi amici dove non hai ancora dato aura. */
export async function pendingVotesCount(db: D1Database, meId: string, now = Date.now()) {
  const row = await db
    .prepare(
      `SELECT COUNT(*) AS n FROM feed_posts p
        WHERE p.status = 'open' AND p.archived_at IS NULL AND p.created_at > ?2 AND p.target_user_id <> ?1
          AND p.target_user_id IN (${FRIEND_IDS_SQL})
          AND NOT EXISTS (SELECT 1 FROM feed_votes v WHERE v.post_id = p.id AND v.user_id = ?1)`,
    )
    .bind(meId, now - PENDING_WINDOW_MS)
    .first<{ n: number }>();
  return row?.n ?? 0;
}
