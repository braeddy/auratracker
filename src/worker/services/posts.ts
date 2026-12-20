import { sortReactions } from "../../shared/emoji";
import { LIMITS } from "../../shared/schemas";
import type { MediaConsentStatus, Post, PostAwaiting, PostStatus, ReactionCount, UserPublic } from "../../shared/types";
import { ApiError } from "../lib/errors";
import { toUserPublic, type UserRow } from "../types";
import { FRIEND_IDS_SQL } from "./friends";
import { mediaTypeOfKey } from "./uploads";

/** Numero massimo di persone in un post (dalla 1.7.0). */
export const MAX_POST_PEOPLE = LIMITS.postPeopleMax;

/** Quanto aspetta un post il sì su foto e video (dalla 2.23.0): dopo, chi non ha risposto conta come un no. */
export const CONSENT_WINDOW_MS = 7 * 24 * 60 * 60 * 1000;

/**
 * L'utente `param` (es. "?2") è una delle persone del post con alias `p`:
 * la prima (target_user_id) o una delle altre (feed_post_people, dalla 1.7.0).
 */
export const personSql = (param: string) =>
  `(p.target_user_id = ${param} OR EXISTS (SELECT 1 FROM feed_post_people pp WHERE pp.post_id = p.id AND pp.user_id = ${param}))`;

/** Almeno una persona del post con alias `p` è amica di ?1. */
export const FRIEND_OF_A_PERSON_SQL = `(p.target_user_id IN (${FRIEND_IDS_SQL})
   OR EXISTS (SELECT 1 FROM feed_post_people pp WHERE pp.post_id = p.id AND pp.user_id IN (${FRIEND_IDS_SQL})))`;

/** Quanto resta «da fare» un post che aspetta la tua aura: 7 giorni (numero nella Home e, dalla 2.30.0, «Da fare» nelle Notifiche). */
export const PENDING_VOTE_WINDOW_MS = 7 * 24 * 60 * 60 * 1000;

/**
 * Il post con alias `p` aspetta l'aura di ?1: aperto, della stagione in corso, uscito e non archiviato, pubblicato
 * dopo `since` (parametro SQL, di solito ora − PENDING_VOTE_WINDOW_MS), su un amico di ?1, senza ?1 tra le persone e
 * senza una sua aura. Lo usano il numero della Home e «Da fare» nelle Notifiche (dalla 2.30.0), così dicono lo stesso.
 */
export const voteTodoSql = (since: string) => `(p.status = 'open' AND p.archived_at IS NULL AND p.season_closed_at IS NULL AND p.hidden_at IS NULL
   AND p.awaiting_at IS NULL AND p.audience <> 'close' AND p.created_at > ${since} AND NOT ${personSql("?1")}
   AND ${FRIEND_OF_A_PERSON_SQL}
   AND NOT EXISTS (SELECT 1 FROM feed_votes v WHERE v.post_id = p.id AND v.user_id = ?1))`;

/**
 * C'è un blocco (in un verso o nell'altro) tra `a` e `b` (espressioni SQL). Dalla 2.16.0, tabella user_blocks.
 */
export const blockedBetweenSql = (a: string, b: string) =>
  `EXISTS (SELECT 1 FROM user_blocks ub WHERE (ub.blocker_id = ${a} AND ub.blocked_id = ${b}) OR (ub.blocker_id = ${b} AND ub.blocked_id = ${a}))`;

/**
 * `viewer` ha un blocco (in un verso o nell'altro) con l'autore o con una delle persone del post con alias `p`.
 * Dalla 2.16.0 quei post non li vede, a meno che sia lui l'autore o una persona del post (un post su di te lo vedi
 * sempre: così puoi anche segnalarlo).
 */
const blockedWithPostSql = (viewer: string) =>
  `EXISTS (SELECT 1 FROM user_blocks ub
            WHERE (ub.blocker_id = ${viewer} AND (ub.blocked_id = p.author_id OR ${personSql("ub.blocked_id")}))
               OR (ub.blocked_id = ${viewer} AND (ub.blocker_id = p.author_id OR ${personSql("ub.blocker_id")})))`;

/**
 * Chi vede un post: l'autore, le persone del post e gli amici delle persone.
 * I vecchi post «amici stretti» (audience 'close', 2.10–2.11) non li vede nessuno (in produzione non ne resta nessuno).
 * Dalla 2.2.0 nessuno vede più i post di prima dell'azzeramento (archived_at, migrazione 0010):
 * non contavano per l'aura. Restano nel database (migrazioni solo additive, rollback), ma l'app non li mostra.
 * Dalla 2.1.0 non più gli amici di chi l'ha scritto: un post su Marco lo vedono gli amici di Marco.
 * In più chi era tra gli aventi diritto delle vecchie votazioni (post copiati dai gruppi).
 * Dalla 2.16.0 gli altri (amici delle persone) non lo vedono se hanno un blocco con l'autore o con una persona.
 * Dalla 2.19.0 un post archiviato dall'autore (`hidden_at`) lo vede solo l'autore; feed e numeri lo escludono anche per lui
 * (`NOT_HIDDEN_SQL`), tranne l'elenco «Archiviati».
 * Dalla 2.23.0 un post in attesa del consenso per foto e video (`awaiting_at`) lo vedono solo l'autore e le persone.
 * SQL booleano sul post con alias `p`; ?1 = utente che guarda.
 */
export const NOT_HIDDEN_SQL = "p.hidden_at IS NULL";
export const VISIBLE_SQL = `(p.archived_at IS NULL AND p.audience <> 'close' AND (p.hidden_at IS NULL OR p.author_id = ?1)
   AND (p.awaiting_at IS NULL OR p.author_id = ?1 OR ${personSql("?1")}) AND (p.author_id = ?1 OR ${personSql("?1")}
   OR ((${FRIEND_OF_A_PERSON_SQL}
        OR EXISTS (SELECT 1 FROM feed_post_voters fv WHERE fv.post_id = p.id AND fv.user_id = ?1))
       AND NOT ${blockedWithPostSql("?1")})))`;

/** Persone del post in ordine: la prima e poi le altre. */
export async function postPeopleIds(db: D1Database, postId: string, targetUserId: string): Promise<string[]> {
  const { results } = await db.prepare("SELECT user_id FROM feed_post_people WHERE post_id = ? ORDER BY position").bind(postId).all<{ user_id: string }>();
  return [targetUserId, ...results.map((r) => r.user_id)];
}

interface PostRow {
  id: string;
  body: string;
  image_key: string | null;
  proposed_value: string;
  status: PostStatus;
  created_at: number;
  archived_at: number | null;
  /** Fine della stagione del post (dalla 2.27.0): l'aura non si dà più. */
  season_closed_at: number | null;
  hidden_at: number | null;
  awaiting_at: number | null;
  edited_at: number | null;
  result_avg: string | null;
  result_voters: number | null;
  result_min: string | null;
  result_max: string | null;
  a_id: string;
  a_username: string;
  a_display_name: string;
  a_avatar_key: string | null;
  a_verified_at: number | null;
  t_id: string;
  t_username: string;
  t_display_name: string;
  t_avatar_key: string | null;
  t_verified_at: number | null;
  /** «quanti:totale» (totale vuoto senza voti), vedi `POST_SELECT`. */
  votes_agg: string;
  my_vote: string | null;
  is_friend: number;
  am_person: number;
  comment_count: number;
}

/** SELECT dei post con tutto il necessario per la scheda. ?1 = id dell'utente corrente. */
// votes_agg: quante persone hanno dato aura e il totale in un solo passaggio sui voti («n:totale»). Dalla 2.22.1:
// prima erano due sottoquery che leggevano due volte le stesse righe (un terzo delle righe lette dal feed).
const POST_SELECT = `
  SELECT p.id, p.body, p.image_key, p.proposed_value, p.status, p.created_at, p.archived_at, p.hidden_at, p.awaiting_at, p.edited_at, p.season_closed_at,
         p.result_avg, p.result_voters, p.result_min, p.result_max,
         a.id AS a_id, a.username AS a_username, a.display_name AS a_display_name, a.avatar_key AS a_avatar_key, a.verified_at AS a_verified_at,
         t.id AS t_id, t.username AS t_username, t.display_name AS t_display_name, t.avatar_key AS t_avatar_key, t.verified_at AS t_verified_at,
         (SELECT COUNT(*) || ':' || COALESCE(CAST(SUM(CAST(v.value AS INTEGER)) AS TEXT), '') FROM feed_votes v WHERE v.post_id = p.id) AS votes_agg,
         (SELECT v.value FROM feed_votes v WHERE v.post_id = p.id AND v.user_id = ?1) AS my_vote,
         p.target_user_id IN (${FRIEND_IDS_SQL}) AS is_friend,
         ${personSql("?1")} AS am_person,
         (SELECT COUNT(*) FROM feed_comments c WHERE c.post_id = p.id) AS comment_count
`;

const POST_JOINS = `
    JOIN users a ON a.id = p.author_id
    JOIN users t ON t.id = p.target_user_id`;

/** Io e i miei amici (?1). */
const ME_AND_FRIENDS_SQL = `SELECT ?1 UNION ALL ${FRIEND_IDS_SQL}`;

/**
 * Feed (dalla 2.32.0), quando tra i post recenti del sito non ce ne sono abbastanza di visibili: i post che ?1 può
 * vedere si cercano dagli indici. Sono quelli scritti da ?1, quelli con ?1 o un suo amico tra le persone e quelli delle
 * vecchie votazioni con ?1 tra gli aventi diritto: gli stessi casi di `VISIBLE_SQL`, che poi decide davvero. Così le
 * righe lette crescono con i post della propria cerchia, non con quelli di tutto il sito. Dà `rowid` (`rid`): gli
 * indici lo contengono già, senza leggere il post.
 */
export const FEED_CANDIDATES_SQL = `
  SELECT x.rowid AS rid FROM feed_posts x WHERE x.author_id = ?1
  UNION SELECT x.rowid FROM feed_posts x WHERE x.target_user_id IN (${ME_AND_FRIENDS_SQL})
  UNION SELECT x.rowid FROM feed_post_people pp CROSS JOIN feed_posts x ON x.id = pp.post_id WHERE pp.user_id IN (${ME_AND_FRIENDS_SQL})
  UNION SELECT x.rowid FROM feed_post_voters fv CROSS JOIN feed_posts x ON x.id = fv.post_id WHERE fv.user_id = ?1`;

/** I post con `param` tra le persone (prima o una delle altre), dagli indici: per il profilo (dalla 2.32.0). */
export const personCandidatesSql = (param: string) => `
  SELECT x.rowid AS rid FROM feed_posts x WHERE x.target_user_id = ${param}
  UNION SELECT x.rowid FROM feed_post_people pp CROSS JOIN feed_posts x ON x.id = pp.post_id WHERE pp.user_id = ${param}`;

/** I post scritti da ?1, dagli indici (dalla 2.32.0). */
export const MY_POSTS_CANDIDATES_SQL = "SELECT x.rowid AS rid FROM feed_posts x WHERE x.author_id = ?1";

interface ExtraPerson {
  user: UserPublic;
  isFriend: boolean;
}

function serialize(r: PostRow, reactions: ReactionCount[], extra: ExtraPerson[], extraMedia: string[], awaiting: PostAwaiting | null, meId: string): Post {
  const open = r.status === "open";
  const sep = r.votes_agg.indexOf(":");
  const giversCount = Number(r.votes_agg.slice(0, sep));
  const givenTotal = r.votes_agg.slice(sep + 1);
  const target = toUserPublic({ id: r.t_id, username: r.t_username, display_name: r.t_display_name, avatar_key: r.t_avatar_key, verified_at: r.t_verified_at });
  // A chi va la mia aura: le persone del post di cui sono amico (nessuna se ci sono anch'io).
  const recipientIds = r.am_person ? [] : [...(r.is_friend ? [target.id] : []), ...extra.filter((e) => e.isFriend).map((e) => e.user.id)];
  return {
    id: r.id,
    author: toUserPublic({ id: r.a_id, username: r.a_username, display_name: r.a_display_name, avatar_key: r.a_avatar_key, verified_at: r.a_verified_at }),
    target,
    people: [target, ...extra.map((e) => e.user)],
    recipientIds,
    body: r.body,
    imageUrl: r.image_key ? `/api/files/${r.image_key}` : null,
    mediaType: mediaTypeOfKey(r.image_key),
    media: [r.image_key, ...extraMedia].filter((k): k is string => !!k).map((k) => ({ url: `/api/files/${k}`, type: mediaTypeOfKey(k)! })),
    status: r.status,
    createdAt: r.created_at,
    // Post nuovi: somma delle aggiunte. Post vecchi: il risultato della votazione (0 se non valida).
    auraTotal: open ? givenTotal || "0" : (r.result_avg ?? "0"),
    giversCount: open ? giversCount : (r.result_voters ?? giversCount),
    myAura: r.my_vote,
    canGive: open && r.archived_at === null && r.season_closed_at === null && r.hidden_at === null && r.awaiting_at === null && recipientIds.length > 0,
    awaiting,
    canRemoveMedia: r.awaiting_at === null && r.archived_at === null && (!!r.am_person || r.a_id === meId) && (r.image_key !== null || extraMedia.length > 0),
    archived: r.archived_at !== null,
    seasonClosed: r.season_closed_at !== null,
    hidden: r.hidden_at !== null,
    editedAt: r.edited_at,
    result:
      r.status === "closed" && r.result_avg !== null
        ? { avg: r.result_avg, voters: r.result_voters ?? 0, min: r.result_min ?? "0", max: r.result_max ?? "0" }
        : null,
    reactions,
    commentCount: r.comment_count,
  };
}

async function loadReactions(db: D1Database, postIds: string[], meId: string) {
  const map = new Map<string, ReactionCount[]>();
  if (postIds.length === 0) return map;
  const placeholders = postIds.map((_, i) => `?${i + 2}`).join(",");
  const { results } = await db
    .prepare(
      `SELECT post_id, emoji, COUNT(*) AS n, MAX(user_id = ?1) AS mine
         FROM feed_reactions WHERE post_id IN (${placeholders}) GROUP BY post_id, emoji`,
    )
    .bind(meId, ...postIds)
    .all<{ post_id: string; emoji: string; n: number; mine: number }>();
  for (const r of results) {
    const list = map.get(r.post_id) ?? [];
    list.push({ emoji: r.emoji, count: r.n, mine: !!r.mine });
    map.set(r.post_id, list);
  }
  for (const [id, list] of map) map.set(id, sortReactions(list));
  return map;
}

/** Le persone oltre la prima di ogni post, in ordine, con «è amica di chi guarda». */
async function loadExtraPeople(db: D1Database, postIds: string[], meId: string) {
  const map = new Map<string, ExtraPerson[]>();
  if (postIds.length === 0) return map;
  const placeholders = postIds.map((_, i) => `?${i + 2}`).join(",");
  const { results } = await db
    .prepare(
      `SELECT pp.post_id, u.id, u.username, u.display_name, u.avatar_key, u.verified_at, u.id IN (${FRIEND_IDS_SQL}) AS is_friend
         FROM feed_post_people pp JOIN users u ON u.id = pp.user_id
        WHERE pp.post_id IN (${placeholders}) ORDER BY pp.post_id, pp.position`,
    )
    .bind(meId, ...postIds)
    .all<UserRow & { post_id: string; is_friend: number }>();
  for (const r of results) {
    const list = map.get(r.post_id) ?? [];
    list.push({ user: toUserPublic(r), isFriend: !!r.is_friend });
    map.set(r.post_id, list);
  }
  return map;
}

/** Foto e video oltre il primo di ogni post, in ordine (dalla 2.18.0). */
async function loadExtraMedia(db: D1Database, postIds: string[]) {
  const map = new Map<string, string[]>();
  if (postIds.length === 0) return map;
  const { results } = await db
    .prepare(`SELECT post_id, media_key FROM feed_post_media WHERE post_id IN (${postIds.map((_, i) => `?${i + 1}`).join(",")}) ORDER BY post_id, position`)
    .bind(...postIds)
    .all<{ post_id: string; media_key: string }>();
  for (const r of results) map.set(r.post_id, [...(map.get(r.post_id) ?? []), r.media_key]);
  return map;
}

/** Chi deve ancora decidere su foto e video dei post in attesa, e la decisione di chi guarda (dalla 2.23.0). */
async function loadAwaiting(db: D1Database, rows: PostRow[], meId: string) {
  const map = new Map<string, PostAwaiting>();
  const waiting = rows.filter((r) => r.awaiting_at !== null);
  if (waiting.length === 0) return map;
  const { results } = await db
    .prepare(
      `SELECT c.post_id, c.status, c.kept_keys, u.id, u.username, u.display_name, u.avatar_key, u.verified_at
         FROM post_media_consents c JOIN users u ON u.id = c.user_id
        WHERE c.post_id IN (${waiting.map((_, i) => `?${i + 1}`).join(",")})`,
    )
    .bind(...waiting.map((r) => r.id))
    .all<UserRow & { post_id: string; status: MediaConsentStatus; kept_keys: string | null }>();
  const extra = await loadExtraMedia(db, waiting.map((r) => r.id));
  for (const r of waiting) map.set(r.id, { pending: [], mine: null, mineKept: null, expiresAt: r.awaiting_at! + CONSENT_WINDOW_MS });
  for (const c of results) {
    const a = map.get(c.post_id)!;
    if (c.status === "pending") a.pending.push(toUserPublic(c));
    if (c.id !== meId) continue;
    a.mine = c.status;
    if (c.kept_keys) {
      const row = waiting.find((r) => r.id === c.post_id)!;
      const all = [row.image_key, ...(extra.get(c.post_id) ?? [])].filter((k): k is string => !!k);
      const kept = new Set(JSON.parse(c.kept_keys) as string[]);
      a.mineKept = all.flatMap((k, i) => (kept.has(k) ? [i] : []));
    }
  }
  return map;
}

/** Tutte le chiavi dei media di un post: la prima (image_key) e le altre (dalla 2.18.0). */
export async function postMediaKeys(db: D1Database, postId: string, imageKey: string | null): Promise<string[]> {
  const { results } = await db.prepare("SELECT media_key FROM feed_post_media WHERE post_id = ? ORDER BY position").bind(postId).all<{ media_key: string }>();
  return [...(imageKey ? [imageKey] : []), ...results.map((r) => r.media_key)];
}

/** Da dove prendere i post (dalla 2.32.0). */
export type PostSource =
  /** Una SELECT di `rid` (rowid), presa dagli indici: si guardano solo quei post. */
  | { candidates: string }
  /** Gli ultimi `count` post del sito (dopo `where`, condizione su `x`), dal più recente, fermandosi ai primi visibili. */
  | { recent: number; where: string };

/**
 * Post che soddisfano `where` (parametri da ?2 in poi) e che `meId` può vedere, già serializzati.
 * Con `limit`: le pagine del feed, dal più recente. Senza `source` si scorre l'indice per data finché se ne trovano
 * abbastanza. Con `source` (dalla 2.32.0) si fa in due passi: prima gli id della pagina, poi voti, commenti e il resto
 * solo per quelli (in un passo solo, con i candidati, si calcolavano per tutti prima di ordinarli: il doppio delle
 * righe lette, misurato in produzione). CROSS JOIN perché SQLite non riordini le tabelle e parta davvero da lì.
 */
export async function queryPosts(db: D1Database, meId: string, where: string, binds: unknown[], limit?: number, source?: PostSource): Promise<Post[]> {
  const order = " ORDER BY p.created_at DESC, p.id DESC";
  const tail = limit === undefined ? "" : `${order} LIMIT ${Math.trunc(limit)}`;
  const filter = `${VISIBLE_SQL} AND (${where})`;
  let pick: string | null = null;
  if (source && "candidates" in source) {
    pick = `SELECT p.id FROM (${source.candidates}) c CROSS JOIN feed_posts p ON p.rowid = c.rid WHERE ${filter}${tail}`;
  } else if (source) {
    // nessun ORDER BY fuori: i post arrivano già in ordine dalla sottoquery, e così ci si ferma ai primi visibili
    pick = `SELECT p.id FROM (SELECT x.rowid AS rid FROM feed_posts x WHERE ${source.where} ORDER BY x.created_at DESC, x.id DESC LIMIT ${Math.trunc(source.recent)}) r
              CROSS JOIN feed_posts p ON p.rowid = r.rid WHERE ${filter}${limit === undefined ? "" : ` LIMIT ${Math.trunc(limit)}`}`;
  }
  const sql = pick
    ? `${POST_SELECT} FROM (${pick}) pg CROSS JOIN feed_posts p ON p.id = pg.id${POST_JOINS}${order}`
    : `${POST_SELECT} FROM feed_posts p${POST_JOINS} WHERE ${filter}${tail}`;
  const { results } = await db.prepare(sql).bind(meId, ...binds).all<PostRow>();
  const ids = results.map((r) => r.id);
  const [reactions, extra, media, awaiting] = await Promise.all([
    loadReactions(db, ids, meId),
    loadExtraPeople(db, ids, meId),
    loadExtraMedia(db, ids),
    loadAwaiting(db, results, meId),
  ]);
  return results.map((r) => serialize(r, reactions.get(r.id) ?? [], extra.get(r.id) ?? [], media.get(r.id) ?? [], awaiting.get(r.id) ?? null, meId));
}

export async function getPost(db: D1Database, meId: string, postId: string): Promise<Post | null> {
  const [post] = await queryPosts(db, meId, "p.id = ?2", [postId]);
  return post ?? null;
}

/** Il post esiste e l'utente può vederlo, altrimenti 404 (non diciamo se esiste). */
export async function requireVisiblePost(db: D1Database, meId: string, postId: string) {
  const row = await db
    .prepare(`SELECT p.id, p.author_id, p.target_user_id, p.status, p.archived_at, p.season_closed_at, p.hidden_at, p.awaiting_at, p.image_key, p.body FROM feed_posts p WHERE p.id = ?2 AND ${VISIBLE_SQL}`)
    .bind(meId, postId)
    .first<{ id: string; author_id: string; target_user_id: string; status: PostStatus; archived_at: number | null; season_closed_at: number | null; hidden_at: number | null; awaiting_at: number | null; image_key: string | null; body: string }>();
  if (!row) throw new ApiError("NOT_FOUND", "Post non trovato.");
  return row;
}

// Cursore opaco per la paginazione: "<created_at>:<id>" in base64url.
export function encodeCursor(createdAt: number, id: string) {
  return btoa(`${createdAt}:${id}`).replaceAll("+", "-").replaceAll("/", "_").replaceAll("=", "");
}

export function decodeCursor(cursor: string): { createdAt: number; id: string } | null {
  try {
    const raw = atob(cursor.replaceAll("-", "+").replaceAll("_", "/"));
    const idx = raw.indexOf(":");
    const createdAt = Number(raw.slice(0, idx));
    const id = raw.slice(idx + 1);
    if (!Number.isSafeInteger(createdAt) || !id) return null;
    return { createdAt, id };
  } catch {
    return null;
  }
}
