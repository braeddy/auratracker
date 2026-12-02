/**
 * Ricopia dalle vecchie tabelle dei gruppi i post (con voti, commenti, reazioni) nati nel breve
 * intervallo del deploy: la migrazione 0007 gira qualche secondo prima che il nuovo Worker sia online,
 * e un post creato lì finirebbe solo nelle tabelle vecchie. Ripetibile (INSERT OR IGNORE), la esegue il cron.
 * Guarda solo gli ultimi 2 giorni, così resta leggera.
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
                COALESCE(p.eligible_count, (SELECT COUNT(*) FROM group_members gm
                                             WHERE gm.group_id = p.group_id AND gm.user_id <> p.target_user_id AND gm.joined_at <= p.created_at)),
                p.result_avg, p.result_voters, p.result_min, p.result_max, p.vote_rev, p.group_id
           FROM posts p WHERE p.created_at > ?`,
      )
      .bind(since),
    db
      .prepare(
        `INSERT OR IGNORE INTO feed_post_voters (post_id, user_id)
         SELECT p.id, gm.user_id FROM posts p JOIN group_members gm ON gm.group_id = p.group_id
          WHERE p.created_at > ? AND gm.user_id <> p.target_user_id AND gm.joined_at <= p.created_at`,
      )
      .bind(since),
    db
      .prepare(
        `INSERT OR IGNORE INTO feed_votes (post_id, user_id, value, created_at, updated_at)
         SELECT v.post_id, v.user_id, v.value, v.created_at, v.updated_at FROM votes v JOIN feed_posts f ON f.id = v.post_id
          WHERE v.updated_at > ? AND f.status = 'open'`,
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
