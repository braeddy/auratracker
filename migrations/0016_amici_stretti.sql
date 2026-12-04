-- Migrazione 0016 (solo additiva): amici stretti (dalla 2.10.0).
--
-- Ognuno tiene la sua lista di amici stretti (privata: owner_id è chi la tiene, friend_id chi ci sta dentro).
-- Un post con audience = 'close' lo vedono solo l'autore, le persone del post e gli amici stretti dell'autore
-- che sono anche amici di almeno una persona del post. I post di prima restano 'friends': visibili come prima.
CREATE TABLE close_friends (
  owner_id   TEXT NOT NULL REFERENCES users (id) ON DELETE CASCADE,
  friend_id  TEXT NOT NULL REFERENCES users (id) ON DELETE CASCADE,
  created_at INTEGER NOT NULL,
  PRIMARY KEY (owner_id, friend_id)
);
CREATE INDEX idx_close_friends_friend ON close_friends (friend_id);

ALTER TABLE feed_posts ADD COLUMN audience TEXT NOT NULL DEFAULT 'friends';
