-- Migrazione 0002: registro dei file caricati su R2 (solo additiva).
-- Serve a verificare chi ha caricato cosa e a eliminare i caricamenti mai usati.
CREATE TABLE uploads (
  key         TEXT PRIMARY KEY,
  user_id     TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  group_id    TEXT REFERENCES groups(id) ON DELETE CASCADE,
  kind        TEXT NOT NULL CHECK (kind IN ('post', 'avatar')),
  created_at  INTEGER NOT NULL,
  attached_at INTEGER
);
CREATE INDEX idx_uploads_orphans ON uploads (attached_at, created_at);
