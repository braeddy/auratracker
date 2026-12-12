-- Migrazione 0022 (solo additiva): indici per leggere meno righe (dalla 2.22.0).
-- Il piano gratis di D1 conta le righe lette (5 milioni al giorno): queste query scorrevano tabelle intere.

-- Cron ogni 5 minuti: solo le aggiunte non ancora sommate (applyPendingContributions).
CREATE INDEX idx_feed_votes_pending ON feed_votes (updated_at) WHERE applied IS NOT value;
CREATE INDEX idx_feed_vote_shares_pending ON feed_vote_shares (updated_at) WHERE applied IS NOT value OR value = '0';

-- Statistiche della dashboard admin e del bot (attivi, ultime 24 ore, settimana).
CREATE INDEX idx_feed_votes_updated ON feed_votes (updated_at);
CREATE INDEX idx_feed_comments_time ON feed_comments (created_at);
CREATE INDEX idx_feed_reactions_time ON feed_reactions (created_at);

-- Campanella: solo le notifiche non lette di chi guarda.
CREATE INDEX idx_user_notifications_unread ON user_notifications (user_id) WHERE read_at IS NULL;
CREATE INDEX idx_mention_notifications_unread ON mention_notifications (user_id) WHERE read_at IS NULL;
