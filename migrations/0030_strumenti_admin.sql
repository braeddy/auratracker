-- Migrazione 0030 (solo additiva): strumenti della dashboard admin (dalla 2.33.0).

-- I giorni (ora italiana, 'AAAA-MM-GG') in cui ognuno ha aperto l'app o il sito: servono per gli attivi di ogni giorno,
-- il grafico dei 30 giorni e il ritorno dopo l'iscrizione. Si scrive insieme a users.last_seen_at (al massimo ogni 5 minuti).
CREATE TABLE IF NOT EXISTS user_days (
  user_id TEXT NOT NULL REFERENCES users (id) ON DELETE CASCADE,
  day     TEXT NOT NULL,
  PRIMARY KEY (user_id, day)
);
CREATE INDEX IF NOT EXISTS user_days_day_idx ON user_days (day);

-- I giorni passati ricostruiti da quello che resta: iscrizione, login, post, aura, commenti, reazioni.
-- '+1 hours' è l'ora solare italiana: d'estate qualcosa tra mezzanotte e l'una finisce nel giorno prima, va bene così.
-- Una INSERT per tabella: D1 non accetta più di 5 SELECT unite con UNION.
INSERT OR IGNORE INTO user_days (user_id, day)
  SELECT id, date(created_at / 1000, 'unixepoch', '+1 hours') FROM users;
INSERT OR IGNORE INTO user_days (user_id, day)
  SELECT id, date(last_seen_at / 1000, 'unixepoch', '+1 hours') FROM users WHERE last_seen_at IS NOT NULL;
INSERT OR IGNORE INTO user_days (user_id, day)
  SELECT user_id, date(created_at / 1000, 'unixepoch', '+1 hours') FROM sessions WHERE user_id IN (SELECT id FROM users);
INSERT OR IGNORE INTO user_days (user_id, day)
  SELECT author_id, date(created_at / 1000, 'unixepoch', '+1 hours') FROM feed_posts WHERE author_id IN (SELECT id FROM users);
INSERT OR IGNORE INTO user_days (user_id, day)
  SELECT user_id, date(updated_at / 1000, 'unixepoch', '+1 hours') FROM feed_votes WHERE user_id IN (SELECT id FROM users);
INSERT OR IGNORE INTO user_days (user_id, day)
  SELECT author_id, date(created_at / 1000, 'unixepoch', '+1 hours') FROM feed_comments WHERE author_id IN (SELECT id FROM users);
INSERT OR IGNORE INTO user_days (user_id, day)
  SELECT user_id, date(created_at / 1000, 'unixepoch', '+1 hours') FROM feed_reactions WHERE user_id IN (SELECT id FROM users);

-- Diario delle azioni del team: chi ha fatto cosa e quando. Nessun vincolo su chi la riceve:
-- la riga resta (con il nome copiato) anche dopo che l'account è stato eliminato.
CREATE TABLE IF NOT EXISTS admin_actions (
  id           INTEGER PRIMARY KEY AUTOINCREMENT,
  at           INTEGER NOT NULL,
  admin_id     TEXT REFERENCES users (id) ON DELETE SET NULL,
  admin_name   TEXT NOT NULL,
  action       TEXT NOT NULL,
  target_user_id TEXT,
  target_name  TEXT,
  detail       TEXT NOT NULL DEFAULT ''
);
CREATE INDEX IF NOT EXISTS admin_actions_at_idx ON admin_actions (at);
CREATE INDEX IF NOT EXISTS admin_actions_target_idx ON admin_actions (target_user_id, at);

-- Account sospeso: non si entra più (le sessioni vengono cancellate e il login rifiutato) finché un admin non lo riattiva.
ALTER TABLE users ADD COLUMN suspended_at INTEGER;
ALTER TABLE users ADD COLUMN suspended_by TEXT;
ALTER TABLE users ADD COLUMN suspended_reason TEXT;
