-- Migrazione 0018 (solo additiva): più foto e video per post e menzioni nei commenti (dalla 2.18.0).

-- Foto e video oltre il primo. Il primo resta in feed_posts.image_key (le app vecchie e tutto il codice di
-- prima lo leggono da lì); gli altri stanno qui in ordine (posizione 1, 2…), come feed_post_people.
-- I post con un solo media (o nessuno) non hanno righe qui.
CREATE TABLE feed_post_media (
  post_id   TEXT NOT NULL REFERENCES feed_posts (id) ON DELETE CASCADE,
  position  INTEGER NOT NULL,
  media_key TEXT NOT NULL,
  PRIMARY KEY (post_id, position)
);
CREATE INDEX idx_feed_post_media_key ON feed_post_media (media_key);

-- «@username» in un commento: avvisa la persona citata. In una tabella a parte (come era friend_notifications,
-- 0006) perché il CHECK sui tipi di user_notifications non si può cambiare senza rifare la tabella.
-- Sparisce con il commento, con il post o con una delle due persone.
CREATE TABLE mention_notifications (
  id         TEXT PRIMARY KEY,
  user_id    TEXT NOT NULL REFERENCES users (id) ON DELETE CASCADE,
  post_id    TEXT NOT NULL REFERENCES feed_posts (id) ON DELETE CASCADE,
  comment_id TEXT NOT NULL REFERENCES feed_comments (id) ON DELETE CASCADE,
  actor_id   TEXT NOT NULL REFERENCES users (id) ON DELETE CASCADE,
  read_at    INTEGER,
  pushed_at  INTEGER,
  created_at INTEGER NOT NULL
);
CREATE INDEX idx_mention_notifications_user ON mention_notifications (user_id, created_at DESC);
CREATE INDEX idx_mention_notifications_unpushed ON mention_notifications (created_at) WHERE pushed_at IS NULL;
CREATE INDEX idx_mention_notifications_comment ON mention_notifications (comment_id);
