-- Migrazione 0005 (solo additiva): amicizie tra utenti.
-- Una riga per coppia, con user_a < user_b (ordine alfabetico degli id) così la coppia è unica.
CREATE TABLE friendships (
  user_a       TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  user_b       TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  requested_by TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  status       TEXT NOT NULL CHECK (status IN ('pending', 'accepted')),
  created_at   INTEGER NOT NULL,
  accepted_at  INTEGER,
  PRIMARY KEY (user_a, user_b),
  CHECK (user_a < user_b)
);
CREATE INDEX idx_friendships_b ON friendships (user_b, status);
CREATE INDEX idx_friendships_a ON friendships (user_a, status);
-- Feed degli amici: post per persona interessata, dal più recente.
CREATE INDEX idx_posts_target_time ON posts (target_user_id, created_at);
-- Controllo veloce dell'accesso alle foto dei post (amici fuori dal gruppo).
CREATE INDEX idx_posts_image_key ON posts (image_key) WHERE image_key IS NOT NULL;
