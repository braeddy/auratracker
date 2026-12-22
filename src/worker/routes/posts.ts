import { Hono } from "hono";
import { archivePostSchema, createPostSchema, editPostSchema, mediaConsentSchema, removeMediaSchema, voteSchema } from "../../shared/schemas";
import type { Page, Post, VoteEntry } from "../../shared/types";
import { ApiError } from "../lib/errors";
import { parse, readJson } from "../lib/validate";
import { applyContribution } from "../services/contributions";
import { areFriends, FRIEND_IDS_SQL } from "../services/friends";
import { consentNeededFrom, consentRequestStmts, friendsToNotify, goLiveStmts, keysAt, settleAwaitingPost, shareStmts, stripMedia } from "../services/mediaConsent";
import { refuseExplicit, reportDoubtfulPhotos } from "../services/photoCheck";
import { deletePost } from "../services/postDelete";
import { seasonExpired } from "../services/season";
import {
  decodeCursor,
  encodeCursor,
  getPost,
  MAX_POST_PEOPLE,
  NOT_HIDDEN_SQL,
  personSql,
  postPeopleIds,
  queryPosts,
  FEED_CANDIDATES_SQL,
  MY_POSTS_CANDIDATES_SQL,
  personCandidatesSql,
  postMediaKeys,
  requireVisiblePost,
  PENDING_VOTE_WINDOW_MS,
  voteTodoSql,
} from "../services/posts";
import { toUserPublic, type AppEnv, type UserRow } from "../types";

const PAGE_SIZE = 20;

/**
 * La Home guarda prima gli ultimi post del sito (dalla 2.32.0): finché quasi tutti sono della tua cerchia è il modo
 * che legge meno righe. Se tra questi non ne trova una pagina, passa ai post della cerchia presi dagli indici.
 */
const FEED_RECENT_SCAN = 100;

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
  // da dove partire (dalla 2.32.0): solo i post possibili, presi dagli indici, non tutti quelli del sito
  let candidates: string | null = archivedOnly ? MY_POSTS_CANDIDATES_SQL : null;
  if (cursor) {
    where.push(`(p.created_at < ?${binds.length + 2} OR (p.created_at = ?${binds.length + 2} AND p.id < ?${binds.length + 3}))`);
    binds.push(cursor.createdAt, cursor.id);
  }
  if (userFilter) {
    // profilo privato (dalla 2.14.0): i post su una persona si elencano solo a lei e ai suoi amici
    if (userFilter !== me.id && !(await areFriends(db, me.id, userFilter))) return c.json({ items: [], nextCursor: null } satisfies Page<Post>);
    // la persona è nel post, come prima o insieme ad altri
    candidates = personCandidatesSql(`?${binds.length + 2}`);
    where.push(personSql(`?${binds.length + 2}`));
    binds.push(userFilter);
  }
  if (authorFilter) {
    // «Scritti» (dalla 2.1.0) si vede solo nel proprio profilo: i post scritti dagli altri non si elencano
    if (authorFilter !== me.id) return c.json({ items: [], nextCursor: null } satisfies Page<Post>);
    // i post dove c'è anche lei stanno già tra quelli «su» di lei
    candidates = MY_POSTS_CANDIDATES_SQL;
    where.push(`p.author_id = ?${binds.length + 2} AND NOT ${personSql(`?${binds.length + 2}`)}`);
    binds.push(authorFilter);
  }
  let rows: Post[];
  if (candidates) {
    rows = await queryPosts(db, me.id, where.join(" AND "), binds, PAGE_SIZE + 1, { candidates });
  } else {
    const before = cursor ? "(x.created_at < ?2 OR (x.created_at = ?2 AND x.id < ?3))" : "1";
    rows = await queryPosts(db, me.id, where.join(" AND "), binds, PAGE_SIZE + 1, { recent: FEED_RECENT_SCAN, where: before });
    if (rows.length <= PAGE_SIZE) rows = await queryPosts(db, me.id, where.join(" AND "), binds, PAGE_SIZE + 1, { candidates: FEED_CANDIDATES_SQL });
  }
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
        `SELECT key, check_state, check_reason FROM uploads WHERE user_id = ?1 AND kind = 'post' AND attached_at IS NULL AND key IN (${mediaKeys.map((_, i) => `?${i + 2}`).join(",")})`,
      )
      .bind(me.id, ...mediaKeys)
      .all<{ key: string; check_state: string | null; check_reason: string | null }>();
    if (ups.length !== mediaKeys.length) throw new ApiError("VALIDATION", "Immagine non valida.", { imageKey: "Immagine non valida." });
    refuseExplicit(ups);
  }

  // Foto o video su altre persone (dalla 2.23.0): il post aspetta il loro sì e intanto non esce.
  const askConsent = consentNeededFrom(me.id, ids, mediaKeys.length);
  if (askConsent.length > 0 && input.body === "") {
    throw new ApiError("VALIDATION", "Con le foto o i video di altre persone serve anche un testo: se non le approvano, il post esce solo con quello.", {
      body: "Scrivi cosa è successo.",
    });
  }

  const id = crypto.randomUUID();
  const now = Date.now();
  const stmts: D1PreparedStatement[] = [
    db
      .prepare(
        `INSERT INTO feed_posts (id, author_id, target_user_id, body, image_key, proposed_value, status, created_at, closes_at, eligible_count, awaiting_at)
         VALUES (?, ?, ?, ?, ?, ?, 'open', ?, ?, 0, ?)`,
      )
      .bind(id, me.id, ids[0]!, input.body, mediaKeys[0] ?? null, value ?? "0", now, now, askConsent.length > 0 ? now : null),
    ...ids.slice(1).map((uid, i) => db.prepare("INSERT INTO feed_post_people (post_id, user_id, position) VALUES (?, ?, ?)").bind(id, uid, i + 1)),
  ];
  // il primo media resta in feed_posts.image_key, gli altri in feed_post_media (dalla 2.18.0)
  mediaKeys.slice(1).forEach((key, i) => stmts.push(db.prepare("INSERT INTO feed_post_media (post_id, position, media_key) VALUES (?, ?, ?)").bind(id, i + 1, key)));
  for (const key of mediaKeys) stmts.push(db.prepare("UPDATE uploads SET attached_at = ? WHERE key = ?").bind(now, key));
  if (askConsent.length > 0) {
    // aura e notifiche arrivano quando il post esce (settleAwaitingPost)
    stmts.push(...consentRequestStmts(db, id, me.id, askConsent, now));
    await db.batch(stmts);
  } else {
    const friendIds = await friendsToNotify(db, ids, me.id);
    stmts.push(...goLiveStmts(db, { id, authorId: me.id, peopleIds: ids, value: value ?? null, friendIds }, now));
    await db.batch(stmts);
    if (value) await applyContribution(db, id, me.id, now);
  }
  await reportDoubtfulPhotos(c.env, id, mediaKeys, (p) => c.executionCtx.waitUntil(p));
  return c.json({ post: await getPost(db, me.id, id) }, 201);
});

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
  if (post.season_closed_at !== null) throw new ApiError("CONFLICT", "Questo post è di una stagione finita: l'aura non si può più dare né cambiare.");
  if (post.hidden_at !== null) throw new ApiError("CONFLICT", "Il post è archiviato: rimettilo nel profilo per dare aura.");
  if (post.awaiting_at !== null) throw new ApiError("CONFLICT", "Il post aspetta che le persone approvino foto e video: l'aura si dà quando esce.");
  if (await seasonExpired(db)) throw new ApiError("CONFLICT", "La stagione è appena finita: tra qualche minuto ne comincia una nuova.");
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
    `SELECT u.id, u.username, u.display_name, u.avatar_key, u.verified_at, v.value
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
  if (visible.awaiting_at !== null) throw new ApiError("CONFLICT", "Il post non è ancora uscito: aspetta che le persone decidano su foto e video.");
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
  if (visible.season_closed_at !== null) throw new ApiError("CONFLICT", "Questo post è di una stagione finita: non si può più modificare.");
  if (body === "" && visible.awaiting_at !== null) throw new ApiError("BAD_REQUEST", "Il post aspetta il sì su foto e video: serve un testo, nel caso esca senza.", { body: "Scrivi cosa è successo." });
  if (body === "" && visible.image_key === null) throw new ApiError("BAD_REQUEST", "Scrivi cosa è successo: il post non ha foto né video.", { body: "Scrivi cosa è successo." });
  if (body !== visible.body) {
    await c.env.DB.prepare("UPDATE feed_posts SET body = ?, edited_at = ? WHERE id = ?").bind(body, Date.now(), postId).run();
  }
  return c.json({ post: await getPost(c.env.DB, me.id, postId) });
});

/**
 * Consenso per foto e video (dalla 2.23.0): una persona del post in attesa approva o rifiuta per sé.
 * Quando hanno deciso tutte il post esce (senza foto se c'è un no).
 */
postRoutes.post("/:postId/consenso", async (c) => {
  const me = c.get("user");
  const postId = c.req.param("postId");
  const { approve, keep } = await readJson(c, mediaConsentSchema);
  const visible = await requireVisiblePost(c.env.DB, me.id, postId);
  if (visible.awaiting_at === null) throw new ApiError("CONFLICT", "Il post è già uscito.");
  // Foto per foto: tenerle tutte è un sì pieno (kept_keys NULL), non tenerne nessuna è un no.
  let kept: string[] | null = null;
  if (approve && keep) {
    const all = await postMediaKeys(c.env.DB, postId, visible.image_key);
    kept = keysAt(all, keep);
    if (kept.length === all.length) kept = null;
  }
  const status = !approve || (kept !== null && kept.length === 0) ? "rejected" : "approved";
  const now = Date.now();
  const res = await c.env.DB.prepare(
    "UPDATE post_media_consents SET status = ?, kept_keys = ?, decided_at = ?, read_at = COALESCE(read_at, ?) WHERE post_id = ? AND user_id = ? AND status = 'pending'",
  )
    .bind(status, status === "approved" && kept ? JSON.stringify(kept) : null, now, now, postId, me.id)
    .run();
  if (res.meta.changes === 0) throw new ApiError("CONFLICT", "Hai già deciso su questo post.");
  await settleAwaitingPost(c.env, postId, now, (p) => c.executionCtx.waitUntil(p));
  return c.json({ post: await getPost(c.env.DB, me.id, postId) });
});

/**
 * Toglie foto e video da un post già uscito (dalla 2.23.0): chi è nel post (o l'autore), quando vuole.
 * Il post e l'aura restano. Con `remove` (posizioni da 0) vanno via solo quelli; senza, tutti.
 */
postRoutes.delete("/:postId/media", async (c) => {
  const me = c.get("user");
  const postId = c.req.param("postId");
  const visible = await requireVisiblePost(c.env.DB, me.id, postId);
  if (visible.awaiting_at !== null) throw new ApiError("CONFLICT", "Il post non è ancora uscito: rifiuta foto e video invece di toglierli.");
  const people = await postPeopleIds(c.env.DB, postId, visible.target_user_id);
  if (visible.author_id !== me.id && !people.includes(me.id)) throw new ApiError("FORBIDDEN", "Puoi togliere le foto solo dai post su di te.");
  // Il corpo è facoltativo: le app di prima mandano un DELETE vuoto (= togli tutto).
  const raw = await c.req.text();
  let body: unknown = {};
  if (raw.trim()) {
    try {
      body = JSON.parse(raw);
    } catch {
      throw new ApiError("BAD_REQUEST", "Il corpo della richiesta non è un JSON valido.");
    }
  }
  const { remove } = parse(removeMediaSchema, body);
  let keep: Set<string> | undefined;
  if (remove) {
    const all = await postMediaKeys(c.env.DB, postId, visible.image_key);
    const gone = new Set(keysAt(all, remove));
    keep = new Set(all.filter((k) => !gone.has(k)));
  }
  const removed = await stripMedia(c.env, postId, (p) => c.executionCtx.waitUntil(p), keep);
  if (removed === 0) throw new ApiError("CONFLICT", "Il post non ha foto né video.");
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
    .prepare(`SELECT COUNT(*) AS n FROM feed_posts p WHERE ${voteTodoSql("?2")}`)
    .bind(meId, now - PENDING_VOTE_WINDOW_MS)
    .first<{ n: number }>();
  return row?.n ?? 0;
}
