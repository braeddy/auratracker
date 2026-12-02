-- Migrazione 0003 (solo additiva): contatore delle modifiche ai voti di un post.
-- La chiusura verifica che non sia cambiato tra la lettura dei voti e la scrittura del risultato.
ALTER TABLE posts ADD COLUMN vote_rev INTEGER NOT NULL DEFAULT 0;
