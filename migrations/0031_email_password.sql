-- Migrazione 0031 (dalla 2.35.0, solo additiva): email facoltativa e recupero della password.

-- L'indirizzo c'è solo dopo la conferma dal link (in minuscolo); NULL = nessuna email. Un indirizzo vale per un account solo.
ALTER TABLE users ADD COLUMN email TEXT;
CREATE UNIQUE INDEX IF NOT EXISTS users_email_uq ON users (email) WHERE email IS NOT NULL;

-- Link mandati per email, validi una volta sola. id = SHA-256 del token: quello vero sta solo nell'email.
-- verify_email: `email` è l'indirizzo da confermare; reset_password: quello a cui è partito il link.
CREATE TABLE IF NOT EXISTS account_tokens (
  id         TEXT PRIMARY KEY,
  user_id    TEXT NOT NULL REFERENCES users (id) ON DELETE CASCADE,
  kind       TEXT NOT NULL CHECK (kind IN ('verify_email', 'reset_password')),
  email      TEXT NOT NULL,
  created_at INTEGER NOT NULL,
  expires_at INTEGER NOT NULL
);
CREATE INDEX IF NOT EXISTS account_tokens_user_idx ON account_tokens (user_id, kind);
CREATE INDEX IF NOT EXISTS account_tokens_expires_idx ON account_tokens (expires_at);
