-- Migrazione 0025 (dalla 2.27.0, solo additiva): stagioni dell'aura di 3 mesi.
-- L'anno è diviso in 4; ogni stagione finisce a mezzanotte italiana del 1° gennaio, aprile, luglio e ottobre.
-- Alla fine il cron (services/season.ts) salva i risultati di tutti, chiude i post della stagione (si vedono
-- ancora, ma l'aura non si dà più), apre la stagione nuova e rimette l'aura a 0.

-- Stagioni: trimestre («2026-4»), fine prevista e quando è stata chiusa davvero.
ALTER TABLE aura_seasons ADD COLUMN quarter TEXT;
ALTER TABLE aura_seasons ADD COLUMN ends_at INTEGER;
ALTER TABLE aura_seasons ADD COLUMN closed_at INTEGER;

-- La stagione in corso (iniziata con l'azzeramento della 0010) diventa l'Autunno 2026:
-- finisce il 1° gennaio 2027 a mezzanotte italiana (31 dicembre, 23:00 UTC).
UPDATE aura_seasons SET quarter = '2026-4', ends_at = 1798758000000
 WHERE id = (SELECT MAX(id) FROM aura_seasons) AND quarter IS NULL;

-- Post di una stagione finita: restano visibili (a differenza di archived_at), ma l'aura non si dà più.
ALTER TABLE feed_posts ADD COLUMN season_closed_at INTEGER;

-- Risultati di fine stagione: una riga per persona, scritta alla chiusura e poi mai più cambiata
-- (tranne seen_at e notified_at). recap = bilancio in JSON (SeasonRecapData in services/season.ts),
-- NULL finché il cron non l'ha calcolato.
CREATE TABLE season_results (
  season_id     INTEGER NOT NULL REFERENCES aura_seasons (id),
  user_id       TEXT NOT NULL REFERENCES users (id) ON DELETE CASCADE,
  aura          TEXT NOT NULL,
  aura_sort     REAL NOT NULL,
  tier          TEXT,
  friends_rank  INTEGER,
  friends_count INTEGER,
  recap         TEXT,
  seen_at       INTEGER,
  notified_at   INTEGER,
  created_at    INTEGER NOT NULL,
  PRIMARY KEY (season_id, user_id)
);
CREATE INDEX idx_season_results_user ON season_results (user_id, season_id DESC);
CREATE INDEX idx_season_results_todo ON season_results (season_id) WHERE recap IS NULL OR notified_at IS NULL;
