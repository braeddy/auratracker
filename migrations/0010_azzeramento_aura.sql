-- Migrazione 0010: tutti ripartono da 0 aura; i post esistenti restano come ricordo in sola lettura.
-- Schema solo additivo (tabella e colonna nuove). I dati vecchi non si cancellano: post, aggiunte e
-- storico restano, ma non contano più (l'app considera solo i movimenti dall'ultimo azzeramento).

-- Gli azzeramenti dell'aura (l'app usa il più recente come inizio della «stagione» corrente).
CREATE TABLE aura_seasons (
  id         INTEGER PRIMARY KEY AUTOINCREMENT,
  started_at INTEGER NOT NULL
);
-- adesso, in millisecondi (come gli altri tempi dell'app)
INSERT INTO aura_seasons (started_at) VALUES (CAST((julianday('now') - 2440587.5) * 86400000 AS INTEGER));

-- Post di prima dell'azzeramento: si vedono con il loro totale e chi ha dato quanto, ma non si dà più aura.
ALTER TABLE feed_posts ADD COLUMN archived_at INTEGER;
UPDATE feed_posts SET archived_at = (SELECT MAX(started_at) FROM aura_seasons) WHERE archived_at IS NULL;

-- Tutti da zero.
UPDATE users SET aura = '0', aura_sort = 0;
