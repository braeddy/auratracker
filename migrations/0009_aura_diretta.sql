-- Migrazione 0009 (solo additiva): niente più votazioni, gli amici danno aura direttamente.
--
-- Ogni amico della persona interessata ha una sola «aggiunta» per post (riga in feed_votes, il nome resta),
-- che può cambiare o togliere: ogni modifica sposta subito l'aura della persona della differenza.
-- applied = quanto di quell'aggiunta è già stato sommato all'aura (NULL = niente). Il Worker riallinea
-- applied a value con una transazione per volta; così i voti dei post vecchi ancora aperti vengono
-- sommati dal cron subito dopo il deploy, con i numeri esatti (BigInt) e senza doppioni.
ALTER TABLE feed_votes ADD COLUMN applied TEXT;

-- Storico dell'aura con più movimenti per post (aura_ledger ne ammette uno solo per post).
CREATE TABLE aura_events (
  id               TEXT PRIMARY KEY,
  user_id          TEXT NOT NULL REFERENCES users (id) ON DELETE CASCADE,
  post_id          TEXT NOT NULL REFERENCES feed_posts (id) ON DELETE CASCADE,
  -- chi ha dato (NULL per i risultati delle vecchie votazioni)
  actor_id         TEXT REFERENCES users (id) ON DELETE SET NULL,
  delta            TEXT NOT NULL,
  total_after      TEXT NOT NULL,
  total_after_sort REAL NOT NULL,
  created_at       INTEGER NOT NULL
);
CREATE INDEX idx_aura_events_user ON aura_events (user_id, created_at, id);
CREATE INDEX idx_aura_events_post ON aura_events (post_id);

-- Lo storico delle votazioni chiuse diventa il punto di partenza (stessi id, stessi totali).
INSERT INTO aura_events (id, user_id, post_id, actor_id, delta, total_after, total_after_sort, created_at)
SELECT id, user_id, post_id, NULL, delta, total_after, total_after_sort, created_at FROM aura_ledger;

