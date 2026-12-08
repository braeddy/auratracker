import { auraSortKey } from "../../shared/aura";
import { ApiError } from "../lib/errors";
import { guard, isGuardFailure } from "./contributions";
import { postMediaKeys, postPeopleIds } from "./posts";
import { seasonStart } from "./season";

/**
 * Elimina un post: l'aura che aveva portato a ogni persona viene tolta e lo storico ricalcolato, tutto in una
 * transazione (guardie, si riprova se nel frattempo qualcosa cambia). Restituisce false se il post non c'è.
 * Chi può farlo lo decide chi chiama (la rotta: solo l'autore; dalla 2.12.0 anche il cron per i vecchi post
 * «amici stretti»).
 */
export async function deletePost(env: Env, postId: string, waitUntil: (p: Promise<unknown>) => void = () => {}): Promise<boolean> {
  const db = env.DB;
  const post = await db.prepare("SELECT target_user_id, image_key FROM feed_posts WHERE id = ?").bind(postId).first<{ target_user_id: string; image_key: string | null }>();
  if (!post) return false;
  // Tutte le foto e i video (dalla 2.18.0 anche più di uno): via da R2 e dal registro dei caricamenti.
  const mediaKeys = await postMediaKeys(db, postId, post.image_key);
  // Tutte le persone del post: a ciascuna si toglie l'aura che le ha portato.
  const people = await postPeopleIds(db, postId, post.target_user_id);
  // Contano solo i movimenti dall'ultimo azzeramento: un post di prima non cambia più l'aura.
  const since = await seasonStart(db);

  for (let attempt = 0; attempt < 6; attempt++) {
    const stmts: D1PreparedStatement[] = [
      // Aggiunte non ancora sommate su questo post: l'aggiornamento è in corso, si riprova.
      guard(db, "NOT EXISTS (SELECT 1 FROM feed_votes WHERE post_id = ? AND applied IS NOT value)", postId),
      guard(db, "NOT EXISTS (SELECT 1 FROM feed_vote_shares WHERE post_id = ? AND (applied IS NOT value OR value = '0'))", postId),
    ];
    for (const userId of people) {
      const user = await db.prepare("SELECT aura FROM users WHERE id = ?").bind(userId).first<{ aura: string }>();
      const { results: events } = await db
        .prepare("SELECT id, post_id, delta, total_after FROM aura_events WHERE user_id = ? AND created_at >= ? ORDER BY rowid")
        .bind(userId, since)
        .all<{ id: string; post_id: string; delta: string; total_after: string }>();
      const removed = events.filter((e) => e.post_id === postId).reduce((s, e) => s + BigInt(e.delta), 0n);
      // Nessun movimento nuovo nel frattempo (altrimenti si riprova con i numeri aggiornati).
      stmts.push(guard(db, "(SELECT COUNT(*) FROM aura_events WHERE user_id = ? AND created_at >= ?) = ?", userId, since, events.length));
      if (!user || removed === 0n) continue;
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
    for (const key of mediaKeys) stmts.push(db.prepare("DELETE FROM uploads WHERE key = ?").bind(key));
    try {
      await db.batch(stmts);
      if (mediaKeys.length > 0) waitUntil(env.BUCKET.delete(mediaKeys));
      return true;
    } catch (err) {
      if (!isGuardFailure(err)) throw err;
    }
  }
  throw new ApiError("CONFLICT", "Il post è cambiato proprio adesso. Riprova.");
}

/**
 * Gli «amici stretti» (2.10.0–2.11.0) sono stati tolti nella 2.12.0, su richiesta dell'utente: i post pubblicati
 * così (`feed_posts.audience = 'close'`) vengono eliminati dal cron, a gruppi, come se li eliminasse l'autore.
 * Intanto non li vede nessuno (`VISIBLE_SQL`). La tabella `close_friends` resta (migrazioni solo additive).
 */
export async function deleteCloseFriendsPosts(env: Env, waitUntil?: (p: Promise<unknown>) => void, limit = 20): Promise<number> {
  const { results } = await env.DB.prepare("SELECT id FROM feed_posts WHERE audience = 'close' LIMIT ?").bind(limit).all<{ id: string }>();
  let n = 0;
  for (const { id } of results) {
    try {
      if (await deletePost(env, id, waitUntil)) n++;
    } catch (err) {
      console.error("Post amici stretti non eliminato", id, err);
    }
  }
  return n;
}
