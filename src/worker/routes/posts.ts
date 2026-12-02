import { Hono } from "hono";
import { createPostSchema, voteSchema } from "../../shared/schemas";
import type { Page, Post, UserPublic, VoteEntry } from "../../shared/types";
import { ApiError } from "../lib/errors";
import { readJson } from "../lib/validate";
import { areFriends, friendIdsSql } from "../services/friends";
import { notificationStmts } from "../services/notifications";
import { decodeCursor, encodeCursor, getPost, queryPosts, requireVisiblePost } from "../services/posts";
import { closeExpiredPosts, closePostIfDue, guard, isGuardFailure, QUORUM, VOTING_WINDOW_MS } from "../services/voting";
import { toUserPublic, type AppEnv, type UserRow } from "../types";

const PAGE_SIZE = 20;

/**
 * GET /api/feed: post che riguardano un tuo amico o sono scritti da un tuo amico (più i tuoi), dal più recente.
 * ?user=<id> → solo i post su quella persona (profilo), sempre tra quelli che puoi vedere.
 */
export const feedRoutes = new Hono<AppEnv>();

feedRoutes.get("/", async (c) => {
  const me = c.get("user");
  const db = c.env.DB;
  const cursorParam = c.req.query("cursor");
  const cursor = cursorParam ? decodeCursor(cursorParam) : null;
  if (cursorParam && !cursor) throw new ApiError("BAD_REQUEST", "Cursore di paginazione non valido.");
  const userFilter = c.req.query("user");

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
  let rows = await queryPosts(db, me.id, where.join(" AND "), binds, `ORDER BY p.created_at DESC, p.id DESC LIMIT ${PAGE_SIZE + 1}`);

  // Chiusura «pigra»: se nella pagina c'è un post scaduto o già votato da tutti, lo chiudiamo subito (senza aspettare il cron).
  const now = Date.now();
  const due = rows.filter((p) => p.status === "open" && (p.closesAt <= now || (p.eligibleCount > 0 && p.votersCount >= p.eligibleCount))).map((p) => p.id);
  if (due.length) {
    await closeExpiredPosts(db, { ids: due, now });
    rows = await queryPosts(db, me.id, where.join(" AND "), binds, `ORDER BY p.created_at DESC, p.id DESC LIMIT ${PAGE_SIZE + 1}`);
  }

  const items = rows.slice(0, PAGE_SIZE);
  const last = items.at(-1);
  const page: Page<Post> = { items, nextCursor: rows.length > PAGE_SIZE && last ? encodeCursor(last.createdAt, last.id) : null };
  return c.json(page);
});

/** Rotte sotto /api/posts */
export const postRoutes = new Hono<AppEnv>();

/**
 * Crea un post su un tuo amico (o su di te).
 * Aventi diritto = amici della persona interessata in questo momento, lei esclusa (salvati e non più ricalcolati).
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

  const { results: voters } = await db.prepare(friendIdsSql("?1")).bind(target.id).all<Record<string, string>>();
  const voterIds = voters.map((r) => Object.values(r)[0]!).filter((id) => id !== target.id);
  if (voterIds.length < QUORUM) {
    throw new ApiError(
      "CONFLICT",
      self
        ? `Servono almeno ${QUORUM} amici che possano votare. Aggiungi qualche amico!`
        : `${target.display_name} ha meno di ${QUORUM} amici che possano votare: per ora non si può pubblicare un post su di lei/lui.`,
    );
  }

  if (input.imageKey) {
    // La foto (o il video) deve essere stata caricata da me e non ancora usata.
    const up = await db
      .prepare("SELECT 1 FROM uploads WHERE key = ? AND user_id = ? AND kind = 'post' AND attached_at IS NULL")
      .bind(input.imageKey, me.id)
      .first();
    if (!up) throw new ApiError("VALIDATION", "Immagine non valida.", { imageKey: "Immagine non valida." });
  }

  const id = crypto.randomUUID();
  const now = Date.now();
  const stmts: D1PreparedStatement[] = [
    db
      .prepare(
        `INSERT INTO feed_posts (id, author_id, target_user_id, body, image_key, proposed_value, status, created_at, closes_at, eligible_count)
         VALUES (?, ?, ?, ?, ?, ?, 'open', ?, ?, ?)`,
      )
      .bind(id, me.id, target.id, input.body, input.imageKey ?? null, input.proposedValue, now, now + VOTING_WINDOW_MS, voterIds.length),
    ...voterIds.map((uid) => db.prepare("INSERT INTO feed_post_voters (post_id, user_id) VALUES (?, ?)").bind(id, uid)),
  ];
  if (input.imageKey) stmts.push(db.prepare("UPDATE uploads SET attached_at = ? WHERE key = ?").bind(now, input.imageKey));
  // La proposta dell'autore conta come suo voto (se non parla di sé stesso: lì non vota).
  if (!self) {
    stmts.push(db.prepare("INSERT INTO feed_votes (post_id, user_id, value, created_at, updated_at) VALUES (?, ?, ?, ?, ?)").bind(id, me.id, input.proposedValue, now, now));
  }
  stmts.push(
    ...notificationStmts(
      db,
      [
        ...(self ? [] : [{ userId: target.id, type: "post_about_you" as const, postId: id, actorId: me.id }]),
        ...voterIds.filter((uid) => uid !== me.id).map((uid) => ({ userId: uid, type: "vote_needed" as const, postId: id, actorId: me.id })),
      ],
      now,
    ),
  );
  await db.batch(stmts);
  return c.json({ post: await getPost(db, me.id, id) }, 201);
});

postRoutes.get("/:postId", async (c) => {
  const me = c.get("user");
  const postId = c.req.param("postId");
  await requireVisiblePost(c.env.DB, me.id, postId);
  await closePostIfDue(c.env.DB, postId); // chiusura pigra
  return c.json({ post: await getPost(c.env.DB, me.id, postId) });
});

postRoutes.put("/:postId/vote", async (c) => {
  const me = c.get("user");
  const postId = c.req.param("postId");
  const db = c.env.DB;
  const post = await requireVisiblePost(db, me.id, postId);
  const { value } = await readJson(c, voteSchema);
  if (post.target_user_id === me.id) throw new ApiError("FORBIDDEN", "Non puoi votare un post che ti riguarda.");
  const voter = await db.prepare("SELECT 1 FROM feed_post_voters WHERE post_id = ? AND user_id = ?").bind(postId, me.id).first();
  if (!voter) throw new ApiError("FORBIDDEN", "Possono votare solo gli amici della persona interessata (al momento della pubblicazione).");
  const now = Date.now();
  const row = await db.prepare("SELECT status, closes_at FROM feed_posts WHERE id = ?").bind(postId).first<{ status: string; closes_at: number }>();
  if (!row || row.status !== "open" || row.closes_at <= now) {
    await closePostIfDue(db, postId, now);
    throw new ApiError("CONFLICT", "La votazione è chiusa.");
  }
  try {
    await db.batch([
      // Il post deve essere ancora aperto nel momento esatto in cui il voto viene scritto.
      guard(db, "EXISTS (SELECT 1 FROM feed_posts WHERE id = ? AND status = 'open' AND closes_at > ?)", postId, now),
      db
        .prepare(
          `INSERT INTO feed_votes (post_id, user_id, value, created_at, updated_at) VALUES (?1, ?2, ?3, ?4, ?4)
           ON CONFLICT (post_id, user_id) DO UPDATE SET value = excluded.value, updated_at = excluded.updated_at`,
        )
        .bind(postId, me.id, value, now),
      db.prepare("UPDATE feed_posts SET vote_rev = vote_rev + 1 WHERE id = ?").bind(postId),
    ]);
  } catch (err) {
    if (isGuardFailure(err)) throw new ApiError("CONFLICT", "La votazione è chiusa.");
    throw err;
  }
  // Se hanno votato tutti, la votazione si chiude subito.
  await closePostIfDue(db, postId);
  return c.json({ post: await getPost(db, me.id, postId) });
});

/** Chi ha votato cosa: solo a votazione conclusa (mai mentre è aperta, mai per i post non validi). */
postRoutes.get("/:postId/votes", async (c) => {
  const me = c.get("user");
  const postId = c.req.param("postId");
  await requireVisiblePost(c.env.DB, me.id, postId);
  await closePostIfDue(c.env.DB, postId);
  const post = await c.env.DB.prepare("SELECT status FROM feed_posts WHERE id = ?").bind(postId).first<{ status: string }>();
  if (post?.status !== "closed") throw new ApiError("FORBIDDEN", "I voti sono visibili solo a votazione conclusa.");
  const { results } = await c.env.DB.prepare(
    `SELECT u.id, u.username, u.display_name, u.avatar_key, v.value
       FROM feed_votes v JOIN users u ON u.id = v.user_id
      WHERE v.post_id = ?
      ORDER BY CAST(v.value AS REAL) DESC`,
  )
    .bind(postId)
    .all<UserRow & { value: string }>();
  const votes: VoteEntry[] = results.map((r) => ({ user: toUserPublic(r), value: r.value }));
  return c.json({ votes });
});

/** Chi deve ancora votare (solo i nomi, mai i valori). Vuoto se la votazione è conclusa. */
postRoutes.get("/:postId/pending", async (c) => {
  const me = c.get("user");
  const postId = c.req.param("postId");
  await requireVisiblePost(c.env.DB, me.id, postId);
  const { results } = await c.env.DB.prepare(
    `SELECT u.id, u.username, u.display_name, u.avatar_key
       FROM feed_posts p
       JOIN feed_post_voters ev ON ev.post_id = p.id
       JOIN users u ON u.id = ev.user_id
      WHERE p.id = ?1 AND p.status = 'open'
        AND NOT EXISTS (SELECT 1 FROM feed_votes v WHERE v.post_id = p.id AND v.user_id = ev.user_id)
      ORDER BY u.display_name COLLATE NOCASE`,
  )
    .bind(postId)
    .all<UserRow>();
  const users: UserPublic[] = results.map(toUserPublic);
  return c.json({ users });
});

/**
 * Elimina un post: solo chi l'ha scritto.
 * Se la votazione era già chiusa, l'aura assegnata viene tolta e lo storico ricalcolato, tutto in una transazione.
 */
postRoutes.delete("/:postId", async (c) => {
  const me = c.get("user");
  const postId = c.req.param("postId");
  const db = c.env.DB;
  const visible = await requireVisiblePost(db, me.id, postId);
  if (visible.author_id !== me.id) throw new ApiError("FORBIDDEN", "Puoi eliminare solo i post che hai scritto tu.");
  const post = await db.prepare("SELECT target_user_id, image_key FROM feed_posts WHERE id = ?").bind(postId).first<{ target_user_id: string; image_key: string | null }>();
  if (!post) throw new ApiError("NOT_FOUND", "Post non trovato.");

  for (let attempt = 0; attempt < 5; attempt++) {
    const hist = await db.prepare("SELECT id, delta, created_at FROM aura_ledger WHERE post_id = ?").bind(postId).first<{ id: string; delta: string; created_at: number }>();
    const stmts: D1PreparedStatement[] = [guard(db, "(SELECT COUNT(*) FROM aura_ledger WHERE post_id = ?) = ?", postId, hist ? 1 : 0)];
    if (hist) {
      const user = await db.prepare("SELECT aura FROM users WHERE id = ?").bind(post.target_user_id).first<{ aura: string }>();
      if (user) {
        const delta = BigInt(hist.delta);
        const newAura = BigInt(user.aura) - delta;
        stmts.push(
          guard(db, "EXISTS (SELECT 1 FROM users WHERE id = ? AND aura = ?)", post.target_user_id, user.aura),
          db.prepare("UPDATE users SET aura = ?, aura_sort = ? WHERE id = ?").bind(newAura.toString(), Number(newAura), post.target_user_id),
        );
        // Le variazioni successive restano, ma i loro totali si spostano dello stesso valore.
        const { results: later } = await db
          .prepare("SELECT id, total_after FROM aura_ledger WHERE user_id = ?1 AND (created_at > ?2 OR (created_at = ?2 AND id > ?3))")
          .bind(post.target_user_id, hist.created_at, hist.id)
          .all<{ id: string; total_after: string }>();
        for (const h of later) {
          const t = BigInt(h.total_after) - delta;
          stmts.push(db.prepare("UPDATE aura_ledger SET total_after = ?, total_after_sort = ? WHERE id = ?").bind(t.toString(), Number(t), h.id));
        }
      }
    }
    // Voti, aventi diritto, commenti, reazioni, notifiche e storico se ne vanno in cascata.
    stmts.push(db.prepare("DELETE FROM feed_posts WHERE id = ?").bind(postId));
    // Se era un post copiato dai gruppi, via anche la copia vecchia (così il cron non lo ricopia).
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

/** Numero di votazioni aperte che aspettano il tuo voto. */
export async function pendingVotesCount(db: D1Database, meId: string, now = Date.now()) {
  const row = await db
    .prepare(
      `SELECT COUNT(*) AS n FROM feed_post_voters ev JOIN feed_posts p ON p.id = ev.post_id
        WHERE ev.user_id = ?1 AND p.status = 'open' AND p.closes_at > ?2 AND p.target_user_id <> ?1
          AND NOT EXISTS (SELECT 1 FROM feed_votes v WHERE v.post_id = p.id AND v.user_id = ?1)`,
    )
    .bind(meId, now)
    .first<{ n: number }>();
  return row?.n ?? 0;
}

