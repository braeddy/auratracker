-- Migrazione 0006 (solo additiva): notifiche di amicizia.
-- Tabella a parte perché quella delle notifiche ammette solo i tipi dei post (vincolo CHECK)
-- e modificarla richiederebbe di ricostruirla. L'app unisce le due tabelle in un solo elenco.
CREATE TABLE friend_notifications (
  id         TEXT PRIMARY KEY,
  user_id    TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  type       TEXT NOT NULL CHECK (type IN ('friend_request', 'friend_accepted')),
  actor_id   TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  read_at    INTEGER,
  pushed_at  INTEGER,
  created_at INTEGER NOT NULL
);
CREATE INDEX idx_friend_notif_user ON friend_notifications (user_id, created_at);
CREATE INDEX idx_friend_notif_unpushed ON friend_notifications (created_at) WHERE pushed_at IS NULL;
