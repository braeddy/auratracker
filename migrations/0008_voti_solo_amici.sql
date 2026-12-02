-- Migrazione 0008: i post copiati dai gruppi (0007) e ancora aperti seguono la regola nuova.
-- Possono votare gli amici della persona interessata, più chi aveva già votato (quei voti restano validi).
-- Tocca solo i dati dei post vecchi aperti: nessuna modifica allo schema; le tabelle dei gruppi restano intatte.

-- 1. Gli amici della persona entrano tra gli aventi diritto (mai la persona stessa).
INSERT OR IGNORE INTO feed_post_voters (post_id, user_id)
SELECT p.id, CASE WHEN f.user_a = p.target_user_id THEN f.user_b ELSE f.user_a END
  FROM feed_posts p
  JOIN friendships f ON f.status = 'accepted' AND (f.user_a = p.target_user_id OR f.user_b = p.target_user_id)
 WHERE p.status = 'open' AND p.legacy_group_id IS NOT NULL;

-- 2. Escono i membri del vecchio gruppo che non sono amici e non hanno votato (con il loro «manca il tuo voto»).
DELETE FROM user_notifications
 WHERE type = 'vote_needed'
   AND post_id IN (SELECT id FROM feed_posts WHERE status = 'open' AND legacy_group_id IS NOT NULL)
   AND NOT EXISTS (SELECT 1 FROM feed_votes v WHERE v.post_id = user_notifications.post_id AND v.user_id = user_notifications.user_id)
   AND NOT EXISTS (SELECT 1 FROM feed_posts p JOIN friendships f ON f.status = 'accepted'
                    AND f.user_a = min(user_notifications.user_id, p.target_user_id)
                    AND f.user_b = max(user_notifications.user_id, p.target_user_id)
                   WHERE p.id = user_notifications.post_id);

DELETE FROM feed_post_voters
 WHERE post_id IN (SELECT id FROM feed_posts WHERE status = 'open' AND legacy_group_id IS NOT NULL)
   AND NOT EXISTS (SELECT 1 FROM feed_votes v WHERE v.post_id = feed_post_voters.post_id AND v.user_id = feed_post_voters.user_id)
   AND NOT EXISTS (SELECT 1 FROM feed_posts p JOIN friendships f ON f.status = 'accepted'
                    AND f.user_a = min(feed_post_voters.user_id, p.target_user_id)
                    AND f.user_b = max(feed_post_voters.user_id, p.target_user_id)
                   WHERE p.id = feed_post_voters.post_id);

-- 3. Nuovo totale degli aventi diritto; vote_rev cambia così una chiusura in corso con i numeri vecchi si annulla e riprova.
UPDATE feed_posts
   SET eligible_count = (SELECT COUNT(*) FROM feed_post_voters v WHERE v.post_id = feed_posts.id),
       vote_rev = vote_rev + 1
 WHERE status = 'open' AND legacy_group_id IS NOT NULL;
