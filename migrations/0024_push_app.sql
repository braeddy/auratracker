-- Migrazione 0024 (solo additiva, dalla 2.26.0): notifiche push native dell'app mobile.
-- Un token per dispositivo: APNs (iOS) o FCM (Android). È legato alla sessione con cui l'app l'ha registrato,
-- così uscendo dall'account, con la sessione scaduta o con l'account eliminato il token se ne va da solo.
CREATE TABLE device_push_tokens (
  token       TEXT PRIMARY KEY,
  user_id     TEXT NOT NULL REFERENCES users (id) ON DELETE CASCADE,
  session_id  TEXT REFERENCES sessions (id) ON DELETE CASCADE,
  platform    TEXT NOT NULL CHECK (platform IN ('ios', 'android')),
  -- 1 = token dell'ambiente di prova di APNs (build di sviluppo da Xcode), 0 = produzione.
  sandbox     INTEGER NOT NULL DEFAULT 0,
  created_at  INTEGER NOT NULL,
  updated_at  INTEGER NOT NULL
);
CREATE INDEX idx_device_push_user ON device_push_tokens (user_id);
CREATE INDEX idx_device_push_session ON device_push_tokens (session_id);
