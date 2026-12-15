-- Migrazione 0027 (solo additiva): notifiche dei «mi piace» ai commenti (dalla 2.30.0).

-- «Marco ha messo mi piace al tuo commento». In una tabella a parte, come mention_notifications (0018), perché il
-- CHECK sui tipi di user_notifications non si può cambiare senza rifare la tabella. Una riga per commento e per
-- persona (indice unico): togliere e rimettere il «mi piace» non manda un'altra notifica. Se il «mi piace» non c'è
-- più la riga resta, ma l'elenco e il conteggio non la mostrano (EXISTS su feed_comment_likes).
-- Sparisce con il commento, con il post o con una delle due persone.
CREATE TABLE comment_like_notifications (
  id         TEXT PRIMARY KEY,
  user_id    TEXT NOT NULL REFERENCES users (id) ON DELETE CASCADE,
  post_id    TEXT NOT NULL REFERENCES feed_posts (id) ON DELETE CASCADE,
  comment_id TEXT NOT NULL REFERENCES feed_comments (id) ON DELETE CASCADE,
  actor_id   TEXT NOT NULL REFERENCES users (id) ON DELETE CASCADE,
  read_at    INTEGER,
  pushed_at  INTEGER,
  created_at INTEGER NOT NULL
);
CREATE UNIQUE INDEX idx_comment_like_notifications_pair ON comment_like_notifications (comment_id, actor_id);
CREATE INDEX idx_comment_like_notifications_user ON comment_like_notifications (user_id, created_at DESC);
CREATE INDEX idx_comment_like_notifications_unread ON comment_like_notifications (user_id) WHERE read_at IS NULL;
CREATE INDEX idx_comment_like_notifications_unpushed ON comment_like_notifications (created_at) WHERE pushed_at IS NULL;
