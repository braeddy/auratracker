-- Migrazione 0017 (solo additiva): segnalazioni, blocchi e accettazione dei termini (dalla 2.16.0).
-- Servono per gli store (Apple 1.2, Google UGC): chi usa l'app può segnalare contenuti e bloccare persone,
-- e il team modera le segnalazioni dalla dashboard admin.

-- Chi ha bloccato chi. Il blocco toglie l'amicizia e nasconde l'uno all'altro (post, commenti, ricerca, profilo).
CREATE TABLE user_blocks (
  blocker_id TEXT NOT NULL REFERENCES users (id) ON DELETE CASCADE,
  blocked_id TEXT NOT NULL REFERENCES users (id) ON DELETE CASCADE,
  created_at INTEGER NOT NULL,
  PRIMARY KEY (blocker_id, blocked_id)
);
CREATE INDEX idx_user_blocks_blocked ON user_blocks (blocked_id);

-- Segnalazioni di un post, di un commento o di una persona.
-- Nessun vincolo sui contenuti segnalati: la segnalazione resta (con la copia del testo in `snapshot`)
-- anche dopo che il contenuto è stato eliminato. Chi segnala che elimina l'account diventa NULL.
CREATE TABLE reports (
  id             TEXT PRIMARY KEY,
  reporter_id    TEXT REFERENCES users (id) ON DELETE SET NULL,
  kind           TEXT NOT NULL CHECK (kind IN ('post', 'comment', 'user')),
  target_id      TEXT NOT NULL,
  target_user_id TEXT,
  reason         TEXT NOT NULL,
  note           TEXT NOT NULL DEFAULT '',
  snapshot       TEXT NOT NULL DEFAULT '',
  status         TEXT NOT NULL DEFAULT 'open' CHECK (status IN ('open', 'removed', 'dismissed')),
  created_at     INTEGER NOT NULL,
  resolved_at    INTEGER,
  resolved_by    TEXT
);
CREATE INDEX idx_reports_status ON reports (status, created_at);
CREATE INDEX idx_reports_target ON reports (kind, target_id);

-- Quando la persona ha accettato i termini d'uso (NULL per chi si è iscritto prima della 2.16.0).
ALTER TABLE users ADD COLUMN terms_accepted_at INTEGER;
