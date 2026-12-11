-- Migrazione 0021 (solo additiva): «mi piace» ai commenti (dalla 2.21.0).
-- Le reazioni con un'emoji a scelta non cambiano il database: feed_reactions.emoji è già un testo libero.

CREATE TABLE feed_comment_likes (
  comment_id TEXT NOT NULL REFERENCES feed_comments (id) ON DELETE CASCADE,
  user_id    TEXT NOT NULL REFERENCES users (id) ON DELETE CASCADE,
  created_at INTEGER NOT NULL,
  PRIMARY KEY (comment_id, user_id)
);
CREATE INDEX idx_feed_comment_likes_user ON feed_comment_likes (user_id);
