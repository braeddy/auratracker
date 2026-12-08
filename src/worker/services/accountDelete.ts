import { ApiError } from "../lib/errors";
import { applyContribution } from "./contributions";
import { deletePost } from "./postDelete";

/**
 * Elimina un account e tutto quello che è suo (dalla 2.15.0, richiesta dell'utente; serve anche per l'App Store):
 * - i post che ha scritto e quelli su di lui (anche con altre persone), con `deletePost`: l'aura che avevano portato
 *   alle persone viene tolta e lo storico ricalcolato;
 * - l'aura che ha dato sui post degli altri: tolta a chi l'aveva ricevuta, come se la togliesse lui;
 * - foto profilo e file caricati (R2), e le righe delle tabelle vecchie che non si cancellano in cascata;
 * - infine la riga in `users`: sessioni, amicizie, richieste, commenti, reazioni, notifiche, abbonamenti push
 *   se ne vanno in cascata; nello storico degli altri i suoi movimenti restano senza nome (`actor_id` NULL).
 * Si può richiamare: se a metà qualcosa va storto, la volta dopo riparte da quello che resta.
 */
export async function deleteAccount(env: Env, userId: string, waitUntil: (p: Promise<unknown>) => void = () => {}) {
  const db = env.DB;

  // 1. I post in cui c'è (autore o persona), anche quelli archiviati.
  const { results: posts } = await db
    .prepare(
      `SELECT id FROM feed_posts WHERE author_id = ?1 OR target_user_id = ?1
       UNION SELECT post_id FROM feed_post_people WHERE user_id = ?1`,
    )
    .bind(userId)
    .all<{ id: string }>();
  for (const { id } of posts) await deletePost(env, id, waitUntil);

  // 2. L'aura che ha dato sugli altri post: si porta a 0 e si toglie dall'aura di chi la riceveva.
  const { results: given } = await db
    .prepare(
      `SELECT post_id, EXISTS (SELECT 1 FROM feed_post_people pp WHERE pp.post_id = v.post_id) AS multi
         FROM (SELECT post_id FROM feed_votes WHERE user_id = ?1 UNION SELECT post_id FROM feed_vote_shares WHERE voter_id = ?1) v`,
    )
    .bind(userId)
    .all<{ post_id: string; multi: number }>();
  const now = Date.now();
  for (const { post_id: postId, multi } of given) {
    if (multi) {
      // Con più persone feed_votes.applied è sempre uguale a value: conta solo feed_vote_shares.
      await db.batch([
        db.prepare("DELETE FROM feed_votes WHERE post_id = ? AND user_id = ?").bind(postId, userId),
        db.prepare("UPDATE feed_vote_shares SET value = '0', updated_at = ? WHERE post_id = ? AND voter_id = ?").bind(now, postId, userId),
      ]);
    } else {
      await db.prepare("UPDATE feed_votes SET value = '0', updated_at = ? WHERE post_id = ? AND user_id = ?").bind(now, postId, userId).run();
    }
    // Se non riesce (troppe modifiche insieme) ci si ferma: con la riga in users cancellata il cron non la sommerebbe più.
    if (!(await applyContribution(db, postId, userId, now))) {
      throw new ApiError("CONFLICT", "Qualcosa è cambiato proprio adesso. Riprova tra un attimo.");
    }
  }

  // 3. File su R2: foto profilo e caricamenti (anche quelli mai usati).
  const user = await db.prepare("SELECT avatar_key FROM users WHERE id = ?").bind(userId).first<{ avatar_key: string | null }>();
  if (!user) return;
  const { results: uploads } = await db.prepare("SELECT key FROM uploads WHERE user_id = ?").bind(userId).all<{ key: string }>();
  const keys = [...new Set([...(user.avatar_key ? [user.avatar_key] : []), ...uploads.map((u) => u.key)])];

  // 4. Tabelle vecchie senza cascata, poi l'utente (il resto va in cascata).
  await db.batch([
    db.prepare("DELETE FROM comments WHERE author_id = ?").bind(userId),
    db.prepare("DELETE FROM posts WHERE author_id = ?1 OR target_user_id = ?1").bind(userId),
    db.prepare("UPDATE notifications SET actor_id = NULL WHERE actor_id = ?").bind(userId),
    // I gruppi che aveva creato passano al membro più vecchio; quelli senza altri membri spariscono.
    db
      .prepare(
        `UPDATE groups SET created_by = (SELECT m.user_id FROM group_members m WHERE m.group_id = groups.id AND m.user_id <> ?1 ORDER BY m.joined_at LIMIT 1)
          WHERE created_by = ?1 AND EXISTS (SELECT 1 FROM group_members m WHERE m.group_id = groups.id AND m.user_id <> ?1)`,
      )
      .bind(userId),
    db.prepare("DELETE FROM groups WHERE created_by = ?").bind(userId),
    db.prepare("DELETE FROM users WHERE id = ?").bind(userId),
  ]);
  if (keys.length > 0) waitUntil(env.BUCKET.delete(keys));
}
