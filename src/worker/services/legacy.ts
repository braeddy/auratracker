/**
 * Ricopia dalle vecchie tabelle dei gruppi i post (con voti, commenti, reazioni) nati nel breve
 * intervallo del deploy: la migrazione 0007 gira qualche secondo prima che il nuovo Worker sia online,
 * e un post creato lì finirebbe solo nelle tabelle vecchie. Ripetibile (INSERT OR IGNORE), la esegue il cron.
 * Guarda solo gli ultimi 2 giorni, così resta leggera. Gli aventi diritto seguono la regola nuova
 * (amici della persona + chi ha già votato) e si calcolano solo per i post non ancora copiati.
 */
const WINDOW_MS = 2 * 24 * 60 * 60 * 1000;

export async function catchUpLegacyPosts(db: D1Database, now = Date.now()) {
  const since = now - WINDOW_MS;
  const res = await db.batch([
    db
      .prepare(
        `INSERT OR IGNORE INTO feed_posts (id, author_id, target_user_id, body, image_key, proposed_value, status, created_at, closes_at, closed_at,
                                           eligible_count, result_avg, result_voters, result_min, result_max, vote_rev, legacy_group_id)
         SELECT p.id, p.author_id, p.target_user_id, p.body, p.image_key, p.proposed_value, p.status, p.created_at, p.closes_at, p.closed_at,
                -- -1 = appena copiato, aventi diritto ancora da calcolare (vedi sotto)
                CASE WHEN p.status = 'open' THEN -1 ELSE COALESCE(p.eligible_count, 0) END,
                p.result_avg, p.result_voters, p.result_min, p.result_max, p.vote_rev, p.group_id
           FROM posts p WHERE p.created_at > ?`,
      )
      .bind(since),
    // Aventi diritto, solo per i post appena copiati: amici della persona + chi ha già votato.
    // I post copiati prima (anche quelli ricalcolati dalla 0008) non vengono toccati.
    db
      .prepare(
        `INSERT OR IGNORE INTO feed_post_voters (post_id, user_id)
         SELECT p.id, CASE WHEN f.user_a = p.target_user_id THEN f.user_b ELSE f.user_a END
           FROM feed_posts p JOIN friendships f ON f.status = 'accepted' AND (f.user_a = p.target_user_id OR f.user_b = p.target_user_id)
          WHERE p.eligible_count = -1`,
      ),
    db
      .prepare(
        `INSERT OR IGNORE INTO feed_post_voters (post_id, user_id)
         SELECT v.post_id, v.user_id FROM votes v JOIN feed_posts p ON p.id = v.post_id
          WHERE p.eligible_count = -1 AND v.user_id <> p.target_user_id`,
      ),
    db.prepare(
      "UPDATE feed_posts SET eligible_count = (SELECT COUNT(*) FROM feed_post_voters v WHERE v.post_id = feed_posts.id) WHERE eligible_count = -1",
    ),
    db
      .prepare(
        `INSERT OR IGNORE INTO feed_votes (post_id, user_id, value, created_at, updated_at)
         SELECT v.post_id, v.user_id, v.value, v.created_at, v.updated_at FROM votes v JOIN feed_posts f ON f.id = v.post_id
          WHERE v.updated_at > ? AND f.status = 'open'
            AND EXISTS (SELECT 1 FROM feed_post_voters fv WHERE fv.post_id = v.post_id AND fv.user_id = v.user_id)`,
      )
      .bind(since),
    db
      .prepare(
        `INSERT OR IGNORE INTO feed_comments (id, post_id, author_id, body, created_at)
         SELECT c.id, c.post_id, c.author_id, c.body, c.created_at FROM comments c JOIN feed_posts f ON f.id = c.post_id WHERE c.created_at > ?`,
      )
      .bind(since),
  ]);
  return res[0]?.meta.changes ?? 0;
}
