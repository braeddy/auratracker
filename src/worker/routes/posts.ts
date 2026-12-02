import { Hono } from "hono";
import { createPostSchema, voteSchema } from "../../shared/schemas";
import type { Page, Post, VoteEntry } from "../../shared/types";
import { ApiError } from "../lib/errors";
import { requireMember } from "../lib/membership";
import { readJson } from "../lib/validate";
import { notificationStmts } from "../services/notifications";
import { decodeCursor, encodeCursor, getPost, queryPosts } from "../services/posts";
import { closeExpiredPosts, closePostIfDue, guard, QUORUM, VOTING_WINDOW_MS } from "../services/voting";
import { toUserPublic, type AppEnv, type UserRow } from "../types";

const PAGE_SIZE = 20;

/** Rotte annidate sotto /groups/:groupId/posts */
export const groupPostRoutes = new Hono<AppEnv>();

groupPostRoutes.get("/", async (c) => {
  const me = c.get("user");
  const groupId = c.req.param("groupId")!;
  await requireMember(c.env.DB, groupId, me.id);
  // Chiusura "pigra": chi apre il feed chiude le votazioni scadute senza aspettare il cron.
  await closeExpiredPosts(c.env.DB, { groupId, limit: 25 });

  const cursorParam = c.req.query("cursor");
  const cursor = cursorParam ? decodeCursor(cursorParam) : null;
  if (cursorParam && !cursor) throw new ApiError("BAD_REQUEST", "Cursore di paginazione non valido.");
  const targetFilter = c.req.query("target");

  const where = ["p.group_id = ?2"];
  const binds: unknown[] = [groupId];
  if (cursor) {
    where.push(`(p.created_at < ?${binds.length + 2} OR (p.created_at = ?${binds.length + 2} AND p.id < ?${binds.length + 3}))`);
    binds.push(cursor.createdAt, cursor.id);
  }
  if (targetFilter) {
    where.push(`p.target_user_id = ?${binds.length + 2}`);
    binds.push(targetFilter);
  }
  const rows = await queryPosts(c.env.DB, me.id, where.join(" AND "), binds, `ORDER BY p.created_at DESC, p.id DESC LIMIT ${PAGE_SIZE + 1}`);
  const items = rows.slice(0, PAGE_SIZE);
  const last = items.at(-1);
  const page: Page<Post> = {
    items,
    nextCursor: rows.length > PAGE_SIZE && last ? encodeCursor(last.createdAt, last.id) : null,
  };
  return c.json(page);
});

groupPostRoutes.post("/", async (c) => {
  const me = c.get("user");
  const groupId = c.req.param("groupId")!;
  const db = c.env.DB;
  await requireMember(db, groupId, me.id);
  const input = await readJson(c, createPostSchema);

  const target = await db.prepare("SELECT 1 FROM group_members WHERE group_id = ? AND user_id = ?").bind(groupId, input.targetUserId).first();
  if (!target) throw new ApiError("VALIDATION", "Il membro scelto non fa parte del gruppo.", { targetUserId: "Membro non valido." });

  const { results: voters } = await db
    .prepare("SELECT user_id FROM group_members WHERE group_id = ? AND user_id <> ?")
    .bind(groupId, input.targetUserId)
    .all<{ user_id: string }>();
  if (voters.length < QUORUM) {
    throw new ApiError(
      "CONFLICT",
      `Servono almeno ${QUORUM} membri che possano votare (escluso il membro interessato). Invita altri amici nel gruppo!`,
    );
  }
  if (input.imageKey) {
    // La foto deve essere stata caricata da me, per questo gruppo, e non ancora usata.
    const up = await db
      .prepare("SELECT 1 FROM uploads WHERE key = ? AND user_id = ? AND group_id = ? AND kind = 'post' AND attached_at IS NULL")
      .bind(input.imageKey, me.id, groupId)
      .first();
    if (!up) throw new ApiError("VALIDATION", "Immagine non valida.", { imageKey: "Immagine non valida." });
  }

  const id = crypto.randomUUID();
  const now = Date.now();
  const stmts: D1PreparedStatement[] = [
    db
      .prepare(
        `INSERT INTO posts (id, group_id, author_id, target_user_id, body, image_key, proposed_value, status, created_at, closes_at)
         VALUES (?, ?, ?, ?, ?, ?, ?, 'open', ?, ?)`,
      )
      .bind(id, groupId, me.id, input.targetUserId, input.body, input.imageKey ?? null, input.proposedValue, now, now + VOTING_WINDOW_MS),
  ];
  if (input.imageKey) {
    stmts.push(db.prepare("UPDATE uploads SET attached_at = ? WHERE key = ?").bind(now, input.imageKey));
  }
  // Il voto proposto dall'autore conta come il suo voto (se non sta parlando di sé stesso).
  if (input.targetUserId !== me.id) {
    stmts.push(
      db.prepare("INSERT INTO votes (post_id, user_id, value, created_at, updated_at) VALUES (?, ?, ?, ?, ?)").bind(id, me.id, input.proposedValue, now, now),
    );
  }
  stmts.push(
    ...notificationStmts(
      db,
      [
        ...(input.targetUserId !== me.id ? [{ userId: input.targetUserId, type: "post_about_you" as const, groupId, postId: id, actorId: me.id }] : []),
        ...voters
          .filter((v) => v.user_id !== me.id)
          .map((v) => ({ userId: v.user_id, type: "vote_needed" as const, groupId, postId: id, actorId: me.id })),
      ],
      now,
    ),
  );
  await db.batch(stmts);
  return c.json({ post: await getPost(db, me.id, id) }, 201);
});

/** Rotte sotto /posts/:postId */
export const postRoutes = new Hono<AppEnv>();

async function loadAccessiblePost(db: D1Database, postId: string, userId: string) {
  const row = await db.prepare("SELECT group_id FROM posts WHERE id = ?").bind(postId).first<{ group_id: string }>();
  if (!row) throw new ApiError("NOT_FOUND", "Post non trovato.");
  const membership = await requireMember(db, row.group_id, userId);
  return { groupId: row.group_id, membership };
}

postRoutes.get("/:postId", async (c) => {
  const me = c.get("user");
  const postId = c.req.param("postId");
  await loadAccessiblePost(c.env.DB, postId, me.id);
  await closePostIfDue(c.env.DB, postId); // chiusura pigra
  return c.json({ post: await getPost(c.env.DB, me.id, postId) });
});

postRoutes.put("/:postId/vote", async (c) => {
  const me = c.get("user");
  const postId = c.req.param("postId");
  const db = c.env.DB;
  const { membership, groupId } = await loadAccessiblePost(db, postId, me.id);
  const { value } = await readJson(c, voteSchema);

  const post = await db
    .prepare("SELECT target_user_id, status, created_at, closes_at FROM posts WHERE id = ?")
    .bind(postId)
    .first<{ target_user_id: string; status: string; created_at: number; closes_at: number }>();
  if (!post) throw new ApiError("NOT_FOUND", "Post non trovato.");
  if (post.target_user_id === me.id) throw new ApiError("FORBIDDEN", "Non puoi votare un post che ti riguarda.");
  if (membership.joined_at > post.created_at) throw new ApiError("FORBIDDEN", "Sei entrato nel gruppo dopo la pubblicazione di questo post.");
  const now = Date.now();
  if (post.status !== "open" || post.closes_at <= now) {
    await closePostIfDue(db, postId, now);
    throw new ApiError("CONFLICT", "La votazione è chiusa.");
  }

  try {
    await db.batch([
      // Il post deve essere ancora aperto nel momento esatto in cui il voto viene scritto.
      guard(db, "EXISTS (SELECT 1 FROM posts WHERE id = ? AND status = 'open' AND closes_at > ?)", postId, now),
      // ...e io devo essere ancora nel gruppo.
      guard(db, "EXISTS (SELECT 1 FROM group_members WHERE group_id = ? AND user_id = ?)", groupId, me.id),
      db
        .prepare(
          `INSERT INTO votes (post_id, user_id, value, created_at, updated_at) VALUES (?1, ?2, ?3, ?4, ?4)
           ON CONFLICT (post_id, user_id) DO UPDATE SET value = excluded.value, updated_at = excluded.updated_at`,
        )
        .bind(postId, me.id, value, now),
      db.prepare("UPDATE posts SET vote_rev = vote_rev + 1 WHERE id = ?").bind(postId),
    ]);
  } catch (err) {
    if (String(err).includes("batch_guard")) throw new ApiError("CONFLICT", "La votazione è chiusa.");
    throw err;
  }
  // Se hanno votato tutti, la votazione si chiude subito.
  await closePostIfDue(db, postId);
  return c.json({ post: await getPost(db, me.id, postId) });
});

/** Chi deve ancora votare (solo i nomi, mai i valori). Vuoto se la votazione è conclusa. */
postRoutes.get("/:postId/pending", async (c) => {
  const me = c.get("user");
  const postId = c.req.param("postId");
  await loadAccessiblePost(c.env.DB, postId, me.id);
  const { results } = await c.env.DB.prepare(
    `SELECT u.id, u.username, u.display_name, u.avatar_key
       FROM posts p
       JOIN group_members gm ON gm.group_id = p.group_id
       JOIN users u ON u.id = gm.user_id
      WHERE p.id = ?1 AND p.status = 'open'
        AND gm.joined_at <= p.created_at AND gm.user_id <> p.target_user_id
        AND NOT EXISTS (SELECT 1 FROM votes v WHERE v.post_id = p.id AND v.user_id = gm.user_id)
      ORDER BY u.display_name COLLATE NOCASE`,
  )
    .bind(postId)
    .all<UserRow>();
  return c.json({ users: results.map(toUserPublic) });
});

postRoutes.get("/:postId/votes", async (c) => {
  const me = c.get("user");
  const postId = c.req.param("postId");
  await loadAccessiblePost(c.env.DB, postId, me.id);
  await closePostIfDue(c.env.DB, postId);
  const post = await c.env.DB.prepare("SELECT status FROM posts WHERE id = ?").bind(postId).first<{ status: string }>();
  // Solo votazioni concluse: un post annullato (es. il membro è uscito) non rivela i voti.
  if (post?.status !== "closed") throw new ApiError("FORBIDDEN", "I voti sono visibili solo a votazione conclusa.");
  const { results } = await c.env.DB.prepare(
    `SELECT u.id, u.username, u.display_name, u.avatar_key, v.value
       FROM votes v JOIN users u ON u.id = v.user_id
      WHERE v.post_id = ?
      ORDER BY CAST(v.value AS REAL) DESC`,
  )
    .bind(postId)
    .all<UserRow & { value: string }>();
  const votes: VoteEntry[] = results.map((r) => ({ user: toUserPublic(r), value: r.value }));
  return c.json({ votes });
});

/**
 * Elimina un post: può farlo chi l'ha scritto o un admin del gruppo.
 * Se la votazione era già chiusa, l'aura assegnata viene tolta e lo storico (grafico) ricalcolato.
 * Tutto in un'unica transazione con controlli: se nel frattempo cambia qualcosa, si riprova.
 */
postRoutes.delete("/:postId", async (c) => {
  const me = c.get("user");
  const postId = c.req.param("postId");
  const db = c.env.DB;
  const { groupId, membership } = await loadAccessiblePost(db, postId, me.id);
  const post = await db
    .prepare("SELECT author_id, target_user_id, image_key FROM posts WHERE id = ?")
    .bind(postId)
    .first<{ author_id: string; target_user_id: string; image_key: string | null }>();
  if (!post) throw new ApiError("NOT_FOUND", "Post non trovato.");
  if (post.author_id !== me.id && membership.role !== "admin") {
    throw new ApiError("FORBIDDEN", "Puoi eliminare solo i post che hai scritto tu (o tutti, se sei admin del gruppo).");
  }

  for (let attempt = 0; attempt < 5; attempt++) {
    const hist = await db
      .prepare("SELECT id, delta, created_at FROM aura_history WHERE post_id = ?")
      .bind(postId)
      .first<{ id: string; delta: string; created_at: number }>();
    const stmts: D1PreparedStatement[] = [
      // Nessuna chiusura avvenuta tra la lettura e la scrittura.
      guard(db, "(SELECT COUNT(*) FROM aura_history WHERE post_id = ?) = ?", postId, hist ? 1 : 0),
    ];
    if (hist) {
      const member = await db
        .prepare("SELECT aura FROM group_members WHERE group_id = ? AND user_id = ?")
        .bind(groupId, post.target_user_id)
        .first<{ aura: string }>();
      if (member) {
        const delta = BigInt(hist.delta);
        const newAura = BigInt(member.aura) - delta;
        stmts.push(
          guard(db, "EXISTS (SELECT 1 FROM group_members WHERE group_id = ? AND user_id = ? AND aura = ?)", groupId, post.target_user_id, member.aura),
          db.prepare("UPDATE group_members SET aura = ?, aura_sort = ? WHERE group_id = ? AND user_id = ?").bind(newAura.toString(), Number(newAura), groupId, post.target_user_id),
        );
        // Le variazioni successive restano, ma i loro totali scendono (o salgono) dello stesso valore.
        const { results: later } = await db
          .prepare("SELECT id, total_after FROM aura_history WHERE group_id = ? AND user_id = ? AND (created_at > ?3 OR (created_at = ?3 AND id > ?4))")
          .bind(groupId, post.target_user_id, hist.created_at, hist.id)
          .all<{ id: string; total_after: string }>();
        for (const h of later) {
          const t = BigInt(h.total_after) - delta;
          stmts.push(db.prepare("UPDATE aura_history SET total_after = ?, total_after_sort = ? WHERE id = ?").bind(t.toString(), Number(t), h.id));
        }
      }
    }
    // Voti, commenti, reazioni, notifiche e storico del post se ne vanno in cascata.
    stmts.push(db.prepare("DELETE FROM posts WHERE id = ?").bind(postId));
    if (post.image_key) stmts.push(db.prepare("DELETE FROM uploads WHERE key = ?").bind(post.image_key));
    try {
      await db.batch(stmts);
      if (post.image_key) c.executionCtx.waitUntil(c.env.BUCKET.delete(post.image_key));
      return c.json({ ok: true });
    } catch (err) {
      if (!String(err).includes("batch_guard")) throw err;
    }
  }
  throw new ApiError("CONFLICT", "Il post è cambiato proprio adesso. Riprova.");
});
