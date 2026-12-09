-- Migrazione 0019 (solo additiva): post archiviati dall'autore e segnalazioni dell'aura data (dalla 2.19.0).

-- Quando l'autore ha archiviato il post (NULL = visibile). Diverso da archived_at (azzeramento della 0010):
-- il post archiviato lo vede solo l'autore, l'aura che ha portato resta e si può rimettere com'era.
ALTER TABLE feed_posts ADD COLUMN hidden_at INTEGER;

-- Segnalazione di un'aura data in modo anomalo: kind resta 'user' (il CHECK della 0017 non si cambia),
-- target_id è chi l'ha data e vote_post_id il post su cui l'ha data. NULL per le altre segnalazioni.
ALTER TABLE reports ADD COLUMN vote_post_id TEXT;
