-- Migrazione 0033 (solo additiva, dalla 2.36.0): versione dell'app in uso e link d'invito personali.

-- Ultima versione dell'app usata, come «iOS 0.32.0» (NULL = mai usata l'app, solo il sito). Si scrive con last_seen_at.
ALTER TABLE users ADD COLUMN app_version TEXT;

-- Codice del link d'invito (auratracker.it/i/<codice>), creato la prima volta che serve. Lo username può cambiare, il codice no.
ALTER TABLE users ADD COLUMN invite_code TEXT;
CREATE UNIQUE INDEX idx_users_invite_code ON users (invite_code) WHERE invite_code IS NOT NULL;
