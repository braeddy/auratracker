-- Migrazione 0004 (solo additiva): notifiche push e impostazioni utente.

-- Un abbonamento push per dispositivo/browser.
CREATE TABLE push_subscriptions (
  endpoint    TEXT PRIMARY KEY,
  user_id     TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  p256dh      TEXT NOT NULL,
  auth        TEXT NOT NULL,
  created_at  INTEGER NOT NULL
);
CREATE INDEX idx_push_user ON push_subscriptions (user_id);

-- Preferenze dell'utente (JSON), es. quali notifiche push ricevere. NULL = valori predefiniti.
ALTER TABLE users ADD COLUMN settings TEXT;

-- Quando la notifica è stata inoltrata come push (NULL = ancora da inoltrare).
ALTER TABLE notifications ADD COLUMN pushed_at INTEGER;
UPDATE notifications SET pushed_at = created_at;
CREATE INDEX idx_notifications_unpushed ON notifications (created_at) WHERE pushed_at IS NULL;
