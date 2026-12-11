-- Migrazione 0020 (solo additiva): modificare il testo di un post (dalla 2.20.0).

-- Quando l'autore ha cambiato il testo l'ultima volta (NULL = mai). Il post mostra «modificato».
ALTER TABLE feed_posts ADD COLUMN edited_at INTEGER;
