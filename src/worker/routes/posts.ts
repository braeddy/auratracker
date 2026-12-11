import { Hono } from "hono";
import { archivePostSchema, createPostSchema, editPostSchema, voteSchema } from "../../shared/schemas";
import type { Page, Post, VoteEntry } from "../../shared/types";
import { ApiError } from "../lib/errors";
import { readJson } from "../lib/validate";
import { applyContribution } from "../services/contributions";
import { areFriends, FRIEND_IDS_SQL, friendIdsSql } from "../services/friends";
import { notificationStmts } from "../services/notifications";
import { deletePost } from "../services/postDelete";
import {
  decodeCursor,
  encodeCursor,
  FRIEND_OF_A_PERSON_SQL,
  getPost,
  MAX_POST_PEOPLE,
  NOT_HIDDEN_SQL,
  personSql,
  postPeopleIds,
  queryPosts,
  requireVisiblePost,
} from "../services/posts";
import { toUserPublic, type AppEnv, type UserRow } from "../types";

const PAGE_SIZE = 20;
const PENDING_WINDOW_MS = 7 * 24 * 60 * 60 * 1000;

/**
 * GET /api/feed: post che riguardano un tuo amico o sono scritti da un tuo amico (più i tuoi), dal più recente.
 * ?user=<id> → solo i post su quella persona; ?author=<id> → solo quelli scritti da lei su altri (profilo).
 * Sempre e solo tra quelli che puoi vedere; ?user= di chi non è tuo amico è vuoto (profilo privato, dalla 2.14.0).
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
  // «Archiviati» (dalla 2.19.0): i tuoi post archiviati, che vedi solo tu
  const archivedOnly = c.req.query("archiviati") === "1";

  const where = [archivedOnly ? "p.author_id = ?1 AND p.hidden_at IS NOT NULL" : NOT_HIDDEN_SQL];
  const binds: unknown[] = [];
  if (cursor) {
    where.push(`(p.created_at < ?${binds.length + 2} OR (p.created_at = ?${binds.length + 2} AND p.id < ?${binds.length + 3}))`);
    binds.push(cursor.createdAt, cursor.id);
  }
  if (userFilter) {
    // profilo privato (dalla 2.14.0): i post su una persona si elencano solo a lei e ai suoi amici
    if (userFilter !== me.id && !(await areFriends(db, me.id, userFilter))) return c.json({ items: [], nextCursor: null } satisfies Page<Post>);
    // la persona è nel post, come prima o insieme ad altri
    where.push(personSql(`?${binds.length + 2}`));
    binds.push(userFilter);
  }
  if (authorFilter) {
    // «Scritti» (dalla 2.1.0) si vede solo nel proprio profilo: i post scritti dagli altri non si elencano
    if (authorFilter !== me.id) return c.json({ items: [], nextCursor: null } satisfies Page<Post>);
    // i post dove c'è anche lei stanno già tra quelli «su» di lei
    where.push(`p.author_id = ?${binds.length + 2} AND NOT ${personSql(`?${binds.length + 2}`)}`);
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
 * Crea un post su uno o più tuoi amici (e/o su di te).
 * L'aura scelta dall'autore è la sua aggiunta e va a ciascuna persona del post, subito.
 * Se nel post ci sei anche tu non ne dai (decidono gli amici), come sui post su di sé.
 */
postRoutes.post("/", async (c) => {
  const me = c.get("user");
  const db = c.env.DB;
  const input = await readJson(c, createPostSchema);
  // Un'app ancora alla 2.10–2.11 potrebbe chiedere un post «amici stretti»: non c'è più, meglio dirlo che pubblicarlo per tutti.
  if (input.audience === "close") {
    throw new ApiError("VALIDATION", "Gli amici stretti non ci sono più: aggiorna l'app e pubblica di nuovo.", { audience: "Non più disponibile." });
  }
  const ids = [...new Set(input.targetUserIds ?? (input.targetUserId ? [input.targetUserId] : []))];
  if (ids.length === 0) throw new ApiError("VALIDATION", "Scegli la persona.", { targetUserIds: "Scegli la persona." });
  if (ids.length > MAX_POST_PEOPLE) {
    throw new ApiError("VALIDATION", `Al massimo ${MAX_POST_PEOPLE} persone per post.`, { targetUserIds: `Al massimo ${MAX_POST_PEOPLE} persone.` });
  }
  const { results: found } = await db
    .prepare(`SELECT id FROM users WHERE id IN (${ids.map((_, i) => `?${i + 1}`).join(",")})`)
    .bind(...ids)
    .all<{ id: string }>();
  if (found.length !== ids.length) throw new ApiError("VALIDATION", "Persona non trovata.", { targetUserIds: "Persona non valida." });
  const { results: myFriendRows } = await db.prepare(FRIEND_IDS_SQL).bind(me.id).all<Record<string, string>>();
  const myFriends = new Set(myFriendRows.map((r) => Object.values(r)[0]!));
  if (ids.some((id) => id !== me.id && !myFriends.has(id))) {
    throw new ApiError("FORBIDDEN", "Puoi pubblicare solo post sui tuoi amici (o su di te).");
  }
  const selfIn = ids.includes(me.id);
  const multi = ids.length > 1;
  const value = selfIn ? null : input.proposedValue;
  if (!selfIn && (!value || value === "0")) {
    throw new ApiError("VALIDATION", "Scegli quanta aura dare.", { proposedValue: "Scegli quanta aura dare." });
  }

  // Foto e video: dalla 2.18.0 più di uno (imageKeys); le app vecchie mandano ancora imageKey.
  const mediaKeys = input.imageKeys?.length ? input.imageKeys : input.imageKey ? [input.imageKey] : [];
  if (new Set(mediaKeys).size !== mediaKeys.length) throw new ApiError("VALIDATION", "La stessa foto è stata scelta due volte.", { imageKeys: "Foto ripetuta." });
  if (mediaKeys.length > 0) {
    // Ogni foto (o video) deve essere stata caricata da me e non ancora usata.
    const { results: ups } = await db
      .prepare(
        `SELECT key FROM uploads WHERE user_id = ?1 AND kind = 'post' AND attached_at IS NULL AND key IN (${mediaKeys.map((_, i) => `?${i + 2}`).join(",")})`,
      )
      .bind(me.id, ...mediaKeys)
      .all<{ key: string }>();
    if (ups.length !== mediaKeys.length) throw new ApiError("VALIDATION", "Immagine non valida.", { imageKey: "Immagine non valida." });
  }

  // Da avvisare: gli amici di almeno una persona del post (né le persone, né l'autore).
  const friendLists = await Promise.all(ids.map((id) => db.prepare(friendIdsSql("?1")).bind(id).all<Record<string, string>>()));
  const people = new Set(ids);
  const friendIds = [...new Set(friendLists.flatMap((l) => l.results.map((r) => Object.values(r)[0]!)))].filter((id) => !people.has(id) && id !== me.id);

  const id = crypto.randomUUID();
  const now = Date.now();
  const stmts: D1PreparedStatement[] = [
    db
      .prepare(
        `INSERT INTO feed_posts (id, author_id, target_user_id, body, image_key, proposed_value, status, created_at, closes_at, eligible_count)
         VALUES (?, ?, ?, ?, ?, ?, 'open', ?, ?, 0)`,
      )
      .bind(id, me.id, ids[0]!, input.body, mediaKeys[0] ?? null, value ?? "0", now, now),
    ...ids.slice(1).map((uid, i) => db.prepare("INSERT INTO feed_post_people (post_id, user_id, position) VALUES (?, ?, ?)").bind(id, uid, i + 1)),
  ];
  // il primo media resta in feed_posts.image_key, gli altri in feed_post_media (dalla 2.18.0)
  mediaKeys.slice(1).forEach((key, i) => stmts.push(db.prepare("INSERT INTO feed_post_media (post_id, position, media_key) VALUES (?, ?, ?)").bind(id, i + 1, key)));
  for (const key of mediaKeys) stmts.push(db.prepare("UPDATE uploads SET attached_at = ? WHERE key = ?").bind(now, key));
  if (value) {
    // Con più persone l'aggiunta arriva a ciascuna tramite feed_vote_shares: feed_votes resta solo il valore scelto.
    stmts.push(
      db
        .prepare("INSERT INTO feed_votes (post_id, user_id, value, applied, created_at, updated_at) VALUES (?, ?, ?, ?, ?, ?)")
        .bind(id, me.id, value, multi ? value : null, now, now),
    );
    if (multi) stmts.push(...shareStmts(db, id, me.id, ids, value, now));
  }
  stmts.push(
    ...notificationStmts(
      db,
      [
        ...ids.filter((uid) => uid !== me.id).map((uid) => ({ userId: uid, type: "post_about_you" as const, postId: id, actorId: me.id })),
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

/** Quanto deve arrivare a ciascuna persona (post con più persone): aggiorna solo il valore, non quanto è già arrivato. */
function shareStmts(db: D1Database, postId: string, voterId: string, userIds: string[], value: string, now: number) {
  return userIds.map((uid) =>
    db
      .prepare(
        `INSERT INTO feed_vote_shares (post_id, voter_id, user_id, value, applied, updated_at) VALUES (?1, ?2, ?3, ?4, NULL, ?5)
         ON CONFLICT (post_id, voter_id, user_id) DO UPDATE SET value = excluded.value, updated_at = excluded.updated_at`,
      )
      .bind(postId, voterId, uid, value, now),
  );
}

postRoutes.get("/:postId", async (c) => {
  const me = c.get("user");
  const postId = c.req.param("postId");
  await requireVisiblePost(c.env.DB, me.id, postId);
  return c.json({ post: await getPost(c.env.DB, me.id, postId) });
});

/**
 * Controlla che `me` possa dare aura sul post: non è tra le persone, è amico di almeno una di loro, post aperto.
 * Restituisce a chi va la sua aura (le persone di cui è amico) e se il post ha più persone.
 */
async function requireGiver(db: D1Database, meId: string, postId: string) {
  const post = await requireVisiblePost(db, meId, postId);
  const people = await postPeopleIds(db, postId, post.target_user_id);
  const multi = people.length > 1;
  if (people.includes(meId)) {
    throw new ApiError("FORBIDDEN", multi ? "In questo post ci sei anche tu: l'aura la danno gli amici." : "Non puoi darti aura da solo: ci pensano i tuoi amici.");
  }
  if (post.status !== "open") throw new ApiError("CONFLICT", "Questo post è di prima della versione 1.0: la votazione è conclusa.");
  if (post.archived_at !== null) throw new ApiError("CONFLICT", "Questo post è di prima dell'azzeramento dell'aura: è solo un ricordo.");
  if (post.hidden_at !== null) throw new ApiError("CONFLICT", "Il post è archiviato: rimettilo nel profilo per dare aura.");
  let recipients: string[];
  if (multi) {
    const { results } = await db.prepare(FRIEND_IDS_SQL).bind(meId).all<Record<string, string>>();
    const friends = new Set(results.map((r) => Object.values(r)[0]!));
    recipients = people.filter((id) => friends.has(id));
  } else {
    recipients = (await areFriends(db, meId, post.target_user_id)) ? [post.target_user_id] : [];
  }
  if (recipients.length === 0) {
    throw new ApiError("FORBIDDEN", multi ? "Possono dare aura solo gli amici delle persone del post." : "Possono dare aura solo gli amici della persona.");
  }
  return { post, recipients, multi };
}

/**
 * Salva l'aggiunta di `meId` e la porta nell'aura. "0" la toglie.
 * Con più persone l'aggiunta va a quelle di cui è amico adesso; togliendola sparisce da tutte.
 */
async function setContribution(db: D1Database, meId: string, postId: string, value: string) {
  const { recipients, multi } = await requireGiver(db, meId, postId);
  const now = Date.now();
  if (!multi) {
    await db
      .prepare(
        `INSERT INTO feed_votes (post_id, user_id, value, created_at, updated_at) VALUES (?1, ?2, ?3, ?4, ?4)
         ON CONFLICT (post_id, user_id) DO UPDATE SET value = excluded.value, updated_at = excluded.updated_at`,
      )
      .bind(postId, meId, value, now)
      .run();
  } else if (value === "0") {
    await db.batch([
      db.prepare("DELETE FROM feed_votes WHERE post_id = ? AND user_id = ?").bind(postId, meId),
      db.prepare("UPDATE feed_vote_shares SET value = '0', updated_at = ? WHERE post_id = ? AND voter_id = ?").bind(now, postId, meId),
    ]);
  } else {
    await db.batch([
      db
        .prepare(
          `INSERT INTO feed_votes (post_id, user_id, value, applied, created_at, updated_at) VALUES (?1, ?2, ?3, ?3, ?4, ?4)
           ON CONFLICT (post_id, user_id) DO UPDATE SET value = excluded.value, applied = excluded.value, updated_at = excluded.updated_at`,
        )
        .bind(postId, meId, value, now),
      ...shareStmts(db, postId, meId, recipients, value, now),
    ]);
  }
  await applyContribution(db, postId, meId, now);
}

/** PUT /api/posts/:id/aura { value } → dai (o cambi) la tua aura sul post. "0" la toglie. */
postRoutes.put("/:postId/aura", async (c) => {
  const me = c.get("user");
  const postId = c.req.param("postId");
  const { value } = await readJson(c, voteSchema);
  await setContribution(c.env.DB, me.id, postId, value);
  return c.json({ post: await getPost(c.env.DB, me.id, postId) });
});

/** DELETE /api/posts/:id/aura → togli la tua aura dal post. */
postRoutes.delete("/:postId/aura", async (c) => {
  const me = c.get("user");
  const postId = c.req.param("postId");
  await setContribution(c.env.DB, me.id, postId, "0");
  return c.json({ post: await getPost(c.env.DB, me.id, postId) });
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
  // accanto all'aura di ciascuno, le reazioni che ha messo al post (dalla 2.21.0)
  const { results: reacted } = await c.env.DB.prepare("SELECT user_id, emoji FROM feed_reactions WHERE post_id = ? ORDER BY created_at ASC")
    .bind(postId)
    .all<{ user_id: string; emoji: string }>();
  const byUser = new Map<string, string[]>();
  for (const r of reacted) byUser.set(r.user_id, [...(byUser.get(r.user_id) ?? []), r.emoji]);
  const votes: VoteEntry[] = results.map((r) => ({ user: toUserPublic(r), value: r.value, reactions: byUser.get(r.id) ?? [] }));
  return c.json({ votes });
});

/**
 * Archivia (o rimette com'era) un post: solo chi l'ha scritto (dalla 2.19.0). Archiviato lo vede solo l'autore,
 * nel profilo sotto «Archiviati»; l'aura che ha portato resta, ma nessuno ne può dare o cambiare.
 */
postRoutes.put("/:postId/archivio", async (c) => {
  const me = c.get("user");
  const postId = c.req.param("postId");
  const { archived } = await readJson(c, archivePostSchema);
  const visible = await requireVisiblePost(c.env.DB, me.id, postId);
  if (visible.author_id !== me.id) throw new ApiError("FORBIDDEN", "Puoi archiviare solo i post che hai scritto tu.");
  await c.env.DB.prepare("UPDATE feed_posts SET hidden_at = ? WHERE id = ?")
    .bind(archived ? Date.now() : null, postId)
    .run();
  return c.json({ post: await getPost(c.env.DB, me.id, postId) });
});

/**
 * Cambia il testo di un post: solo chi l'ha scritto (dalla 2.20.0). Persone, foto e aura restano; il post mostra
 * «modificato» (`edited_at`). Vuoto solo se c'è una foto o un video, come quando lo si pubblica.
 */
postRoutes.patch("/:postId", async (c) => {
  const me = c.get("user");
  const postId = c.req.param("postId");
  const { body } = await readJson(c, editPostSchema);
  const visible = await requireVisiblePost(c.env.DB, me.id, postId);
  if (visible.author_id !== me.id) throw new ApiError("FORBIDDEN", "Puoi modificare solo i post che hai scritto tu.");
  if (visible.archived_at !== null || visible.status !== "open") throw new ApiError("CONFLICT", "Questo post è di prima dell'azzeramento dell'aura: non si può più modificare.");
  if (body === "" && visible.image_key === null) throw new ApiError("BAD_REQUEST", "Scrivi cosa è successo: il post non ha foto né video.", { body: "Scrivi cosa è successo." });
  if (body !== visible.body) {
    await c.env.DB.prepare("UPDATE feed_posts SET body = ?, edited_at = ? WHERE id = ?").bind(body, Date.now(), postId).run();
  }
  return c.json({ post: await getPost(c.env.DB, me.id, postId) });
});

/** Elimina un post: solo chi l'ha scritto (aura e storico ricalcolati in `deletePost`). */
postRoutes.delete("/:postId", async (c) => {
  const me = c.get("user");
  const postId = c.req.param("postId");
  const visible = await requireVisiblePost(c.env.DB, me.id, postId);
  if (visible.author_id !== me.id) throw new ApiError("FORBIDDEN", "Puoi eliminare solo i post che hai scritto tu.");
  if (!(await deletePost(c.env, postId, (p) => c.executionCtx.waitUntil(p)))) throw new ApiError("NOT_FOUND", "Post non trovato.");
  return c.json({ ok: true });
});

/** Post degli ultimi 7 giorni sui tuoi amici (dove non ci sei anche tu) e dove non hai ancora dato aura. */
export async function pendingVotesCount(db: D1Database, meId: string, now = Date.now()) {
  const row = await db
    .prepare(
      `SELECT COUNT(*) AS n FROM feed_posts p
        WHERE p.status = 'open' AND p.archived_at IS NULL AND p.hidden_at IS NULL AND p.audience <> 'close' AND p.created_at > ?2 AND NOT ${personSql("?1")}
          AND ${FRIEND_OF_A_PERSON_SQL}
          AND NOT EXISTS (SELECT 1 FROM feed_votes v WHERE v.post_id = p.id AND v.user_id = ?1)`,
    )
    .bind(meId, now - PENDING_WINDOW_MS)
    .first<{ n: number }>();
  return row?.n ?? 0;
}
