-- Migrazione 0023 (solo additiva): consenso per le foto e i video degli altri (dalla 2.23.0).
-- Un post con foto o video su altre persone resta «in attesa» (awaiting_at) finché ognuna di loro non decide:
-- lo vedono solo l'autore e le persone del post, e nessuno può dare aura. Se tutte approvano esce con le foto;
-- se qualcuna rifiuta, o non risponde entro 7 giorni, esce senza. Con più foto ognuna sceglie quali tenere (kept_keys):
-- esce solo quello che tengono tutte.

ALTER TABLE feed_posts ADD COLUMN awaiting_at INTEGER;
CREATE INDEX idx_feed_posts_awaiting ON feed_posts (awaiting_at) WHERE awaiting_at IS NOT NULL;

-- Una riga per ogni persona a cui si chiede il consenso. Fa anche da notifica («Marco vuole pubblicare un post su
-- di te con una foto»): read_at e pushed_at come mention_notifications, perché il CHECK sui tipi di
-- user_notifications non si cambia.
CREATE TABLE post_media_consents (
  id         TEXT NOT NULL UNIQUE,
  post_id    TEXT NOT NULL REFERENCES feed_posts (id) ON DELETE CASCADE,
  user_id    TEXT NOT NULL REFERENCES users (id) ON DELETE CASCADE,
  actor_id   TEXT REFERENCES users (id) ON DELETE CASCADE,
  status     TEXT NOT NULL DEFAULT 'pending' CHECK (status IN ('pending', 'approved', 'rejected', 'expired')),
  -- Con 'approved': le chiavi dei media che questa persona tiene (JSON); NULL = tutti.
  kept_keys  TEXT,
  created_at INTEGER NOT NULL,
  decided_at INTEGER,
  read_at    INTEGER,
  pushed_at  INTEGER,
  PRIMARY KEY (post_id, user_id)
);
CREATE INDEX idx_post_media_consents_user ON post_media_consents (user_id, created_at);
CREATE INDEX idx_post_media_consents_unread ON post_media_consents (user_id) WHERE read_at IS NULL;
CREATE INDEX idx_post_media_consents_push ON post_media_consents (created_at) WHERE pushed_at IS NULL;
