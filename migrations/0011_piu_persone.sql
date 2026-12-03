-- Migrazione 0011 (solo additiva): un post può riguardare più persone.
--
-- feed_posts.target_user_id resta la prima persona. Le altre stanno in feed_post_people (posizione 1, 2…):
-- i post con una persona sola non hanno righe qui e funzionano esattamente come prima.
CREATE TABLE feed_post_people (
  post_id  TEXT NOT NULL REFERENCES feed_posts (id) ON DELETE CASCADE,
  user_id  TEXT NOT NULL REFERENCES users (id) ON DELETE CASCADE,
  position INTEGER NOT NULL,
  PRIMARY KEY (post_id, user_id)
);
CREATE INDEX idx_feed_post_people_user ON feed_post_people (user_id);

-- Nei post con più persone ogni aggiunta (feed_votes, una a testa) arriva a ogni persona di cui chi la dà è amico.
-- Qui c'è quanto ne deve arrivare a ciascuna (value) e quanto è già sommato alla sua aura (applied), come
-- feed_votes.value/applied per i post con una persona sola (che qui non hanno righe).
CREATE TABLE feed_vote_shares (
  post_id    TEXT NOT NULL REFERENCES feed_posts (id) ON DELETE CASCADE,
  voter_id   TEXT NOT NULL REFERENCES users (id) ON DELETE CASCADE,
  user_id    TEXT NOT NULL REFERENCES users (id) ON DELETE CASCADE,
  value      TEXT NOT NULL,
  applied    TEXT,
  updated_at INTEGER NOT NULL,
  PRIMARY KEY (post_id, voter_id, user_id)
);
CREATE INDEX idx_feed_vote_shares_user ON feed_vote_shares (user_id);
