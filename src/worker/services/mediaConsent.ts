import { applyContribution } from "./contributions";
import { friendIdsSql } from "./friends";
import { notificationStmts } from "./notifications";
import { CONSENT_WINDOW_MS, postMediaKeys, postPeopleIds } from "./posts";

/**
 * Consenso per le foto e i video degli altri (dalla 2.23.0, migrazione 0023). Un post con foto o video su persone
 * diverse dall'autore resta «in attesa» (`feed_posts.awaiting_at`): lo vedono solo l'autore e le persone, e nessuno
 * dà aura. Ognuna approva o rifiuta per sé (`post_media_consents`), anche foto per foto (`kept_keys`). Quando hanno
 * deciso tutte il post esce con le foto che tengono tutte: senza, se qualcuna ha rifiutato. Chi non risponde entro 7 giorni conta come un no
 * (`expireAwaitingPosts`, dal cron). Dopo, chi è nel post può sempre togliere foto e video, tutti o alcuni (`stripMedia`).
 */

/** A chi chiedere il consenso: le persone del post tranne l'autore, solo se ci sono foto o video. */
export function consentNeededFrom(authorId: string, peopleIds: string[], mediaCount: number): string[] {
  return mediaCount > 0 ? peopleIds.filter((id) => id !== authorId) : [];
}

/** Quanto deve arrivare a ciascuna persona (post con più persone): aggiorna solo il valore, non quanto è già arrivato. */
export function shareStmts(db: D1Database, postId: string, voterId: string, userIds: string[], value: string, now: number) {
  return userIds.map((uid) =>
    db
      .prepare(
        `INSERT INTO feed_vote_shares (post_id, voter_id, user_id, value, applied, updated_at) VALUES (?1, ?2, ?3, ?4, NULL, ?5)
         ON CONFLICT (post_id, voter_id, user_id) DO UPDATE SET value = excluded.value, updated_at = excluded.updated_at`,
      )
      .bind(postId, voterId, uid, value, now),
  );
}

/** Gli amici di almeno una persona del post, tranne le persone e l'autore: a loro «dai la tua aura». */
export async function friendsToNotify(db: D1Database, peopleIds: string[], authorId: string): Promise<string[]> {
  const lists = await Promise.all(peopleIds.map((id) => db.prepare(friendIdsSql("?1")).bind(id).all<Record<string, string>>()));
  const people = new Set(peopleIds);
  return [...new Set(lists.flatMap((l) => l.results.map((r) => Object.values(r)[0]!)))].filter((id) => !people.has(id) && id !== authorId);
}

/**
 * Quello che succede quando un post esce: l'aura dell'autore (se non è nel post) e le notifiche a persone e amici.
 * Dopo il batch va chiamato `applyContribution` se `value` c'è.
 */
export function goLiveStmts(db: D1Database, p: { id: string; authorId: string; peopleIds: string[]; value: string | null; friendIds: string[] }, now: number) {
  const stmts: D1PreparedStatement[] = [];
  const multi = p.peopleIds.length > 1;
  if (p.value) {
    // Con più persone l'aggiunta arriva a ciascuna tramite feed_vote_shares: feed_votes resta solo il valore scelto.
    stmts.push(
      db
        .prepare("INSERT INTO feed_votes (post_id, user_id, value, applied, created_at, updated_at) VALUES (?, ?, ?, ?, ?, ?)")
        .bind(p.id, p.authorId, p.value, multi ? p.value : null, now, now),
    );
    if (multi) stmts.push(...shareStmts(db, p.id, p.authorId, p.peopleIds, p.value, now));
  }
  stmts.push(
    ...notificationStmts(
      db,
      [
        ...p.peopleIds.filter((uid) => uid !== p.authorId).map((uid) => ({ userId: uid, type: "post_about_you" as const, postId: p.id, actorId: p.authorId })),
        // «vote_needed» = «nuovo post su un tuo amico: dai la tua aura»
        ...p.friendIds.map((uid) => ({ userId: uid, type: "vote_needed" as const, postId: p.id, actorId: p.authorId })),
      ],
      now,
    ),
  );
  return stmts;
}

/** Le richieste di consenso di un post appena creato (vanno nello stesso batch dell'inserimento). */
export function consentRequestStmts(db: D1Database, postId: string, authorId: string, userIds: string[], now: number) {
  return userIds.map((uid) =>
    db
      .prepare("INSERT INTO post_media_consents (id, post_id, user_id, actor_id, status, created_at) VALUES (?, ?, ?, ?, 'pending', ?)")
      .bind(crypto.randomUUID(), postId, uid, authorId, now),
  );
}

/**
 * Toglie foto e video da un post: dal post, dal registro dei caricamenti e da R2. Con `keep` restano solo quelli
 * (nell'ordine di prima: il primo rimasto diventa `image_key`); senza, vanno via tutti. Restituisce quanti ne ha tolti.
 */
export async function stripMedia(env: Env, postId: string, waitUntil: (p: Promise<unknown>) => void = () => {}, keep?: ReadonlySet<string>): Promise<number> {
  const db = env.DB;
  const row = await db.prepare("SELECT image_key FROM feed_posts WHERE id = ?").bind(postId).first<{ image_key: string | null }>();
  if (!row) return 0;
  const keys = await postMediaKeys(db, postId, row.image_key);
  const kept = keep ? keys.filter((k) => keep.has(k)) : [];
  const removed = keys.filter((k) => !kept.includes(k));
  if (removed.length === 0) return 0;
  await db.batch([
    db.prepare("DELETE FROM feed_post_media WHERE post_id = ?").bind(postId),
    db.prepare("UPDATE feed_posts SET image_key = ? WHERE id = ?").bind(kept[0] ?? null, postId),
    ...kept.slice(1).map((k, i) => db.prepare("INSERT INTO feed_post_media (post_id, position, media_key) VALUES (?, ?, ?)").bind(postId, i + 1, k)),
    ...removed.map((k) => db.prepare("DELETE FROM uploads WHERE key = ?").bind(k)),
  ]);
  waitUntil(env.BUCKET.delete(removed));
  return removed.length;
}

/** Le chiavi dei media alle posizioni scelte (da 0), senza doppioni e ignorando quelle che non esistono. */
export function keysAt(keys: string[], positions: number[]): string[] {
  const wanted = new Set(positions);
  return keys.filter((_, i) => wanted.has(i));
}

/**
 * Pubblica un post in attesa: chi arriva primo lo reclama (`awaiting_at` torna NULL una volta sola), poi aura e
 * notifiche come per un post nuovo. La data diventa quella di uscita, così il post va in cima al feed.
 */
async function publish(env: Env, postId: string, now: number): Promise<boolean> {
  const db = env.DB;
  const claimed = await db
    .prepare("UPDATE feed_posts SET awaiting_at = NULL, created_at = ?1, closes_at = ?1 WHERE id = ?2 AND awaiting_at IS NOT NULL RETURNING author_id, target_user_id, proposed_value")
    .bind(now, postId)
    .first<{ author_id: string; target_user_id: string; proposed_value: string }>();
  if (!claimed) return false;
  const peopleIds = await postPeopleIds(db, postId, claimed.target_user_id);
  const value = peopleIds.includes(claimed.author_id) || claimed.proposed_value === "0" ? null : claimed.proposed_value;
  const friendIds = await friendsToNotify(db, peopleIds, claimed.author_id);
  await db.batch(goLiveStmts(db, { id: postId, authorId: claimed.author_id, peopleIds, value, friendIds }, now));
  if (value) await applyContribution(db, postId, claimed.author_id, now);
  return true;
}

/**
 * Dopo ogni decisione: se qualcuno deve ancora rispondere il post aspetta; altrimenti esce con le foto che tengono
 * tutte (nessuna se c'è un no o una richiesta scaduta). Restituisce lo stato.
 */
export async function settleAwaitingPost(env: Env, postId: string, now = Date.now(), waitUntil?: (p: Promise<unknown>) => void) {
  const db = env.DB;
  const post = await db.prepare("SELECT awaiting_at FROM feed_posts WHERE id = ?").bind(postId).first<{ awaiting_at: number | null }>();
  if (!post || post.awaiting_at === null) return "published" as const;
  const { results } = await db
    .prepare("SELECT status, kept_keys FROM post_media_consents WHERE post_id = ?")
    .bind(postId)
    .all<{ status: string; kept_keys: string | null }>();
  if (results.some((r) => r.status === "pending")) return "waiting" as const;
  // Esce solo quello che tengono tutte: un no (o una richiesta scaduta) toglie tutto, un sì «a metà» toglie il resto.
  let keep: Set<string> | null = null; // null = tutti
  if (results.some((r) => r.status !== "approved")) keep = new Set();
  else
    for (const r of results) {
      if (r.kept_keys === null) continue;
      const mine = new Set(JSON.parse(r.kept_keys) as string[]);
      keep = new Set([...(keep ?? mine)].filter((k) => mine.has(k)));
    }
  const removed = keep ? await stripMedia(env, postId, waitUntil, keep) : 0;
  await publish(env, postId, now);
  if (removed === 0) return "published" as const;
  return keep!.size === 0 ? ("published_without_media" as const) : ("published_with_some_media" as const);
}

/** Dal cron: chi non ha risposto entro 7 giorni conta come un no, e il post esce senza foto. */
export async function expireAwaitingPosts(env: Env, now = Date.now(), waitUntil?: (p: Promise<unknown>) => void, limit = 20): Promise<number> {
  const db = env.DB;
  const { results } = await db
    .prepare("SELECT id FROM feed_posts WHERE awaiting_at IS NOT NULL AND awaiting_at <= ? ORDER BY awaiting_at LIMIT ?")
    .bind(now - CONSENT_WINDOW_MS, limit)
    .all<{ id: string }>();
  let n = 0;
  for (const { id } of results) {
    try {
      await db.prepare("UPDATE post_media_consents SET status = 'expired', decided_at = ? WHERE post_id = ? AND status = 'pending'").bind(now, id).run();
      if ((await settleAwaitingPost(env, id, now, waitUntil)) !== "waiting") n++;
    } catch (err) {
      console.error("Post in attesa non pubblicato", id, err);
    }
  }
  return n;
}
