-- Migrazione 0029 (dalla 2.32.1, solo additiva): l'ultimo accesso vero di ogni utente.
-- Prima la dashboard admin prendeva la creazione dell'ultima sessione, che nasce al login e non cambia più
-- (si rinnova solo la scadenza): per chi non si era mai disconnesso coincideva con l'iscrizione.
-- Ora lo aggiorna loadSession (src/worker/lib/session.ts) al massimo ogni 5 minuti. NULL = mai visto.
ALTER TABLE users ADD COLUMN last_seen_at INTEGER;

-- Per gli utenti di prima: l'ultima traccia lasciata (login, post, aura data, commento, reazione).
-- MAX(a, b, …) di SQLite dà NULL se un argomento è NULL: per questo i COALESCE a 0 e il NULLIF finale.
UPDATE users SET last_seen_at = NULLIF(MAX(
  COALESCE((SELECT MAX(created_at) FROM sessions WHERE user_id = users.id), 0),
  COALESCE((SELECT MAX(created_at) FROM feed_posts WHERE author_id = users.id), 0),
  COALESCE((SELECT MAX(updated_at) FROM feed_votes WHERE user_id = users.id), 0),
  COALESCE((SELECT MAX(created_at) FROM feed_comments WHERE author_id = users.id), 0),
  COALESCE((SELECT MAX(created_at) FROM feed_reactions WHERE user_id = users.id), 0)
), 0)
WHERE last_seen_at IS NULL;

CREATE INDEX IF NOT EXISTS users_last_seen_idx ON users (last_seen_at);
