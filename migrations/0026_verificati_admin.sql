-- Migrazione 0026 (dalla 2.29.0, solo additiva): badge «verificato» e admin aggiunti dalla dashboard.
-- verified_at: quando un admin ha dato il badge (NULL = non verificato). Il badge compare accanto al nome ovunque.
-- admin_at:    quando un admin ha dato l'accesso alla dashboard (NULL = no). Si somma agli username in
--              ADMIN_USERNAMES (wrangler.jsonc), che restano admin fissi e dalla dashboard non si tolgono.
-- *_by:        id di chi l'ha fatto, solo per ricordo (nessun vincolo: l'admin può cancellare l'account).
ALTER TABLE users ADD COLUMN verified_at INTEGER;
ALTER TABLE users ADD COLUMN verified_by TEXT;
ALTER TABLE users ADD COLUMN admin_at INTEGER;
ALTER TABLE users ADD COLUMN admin_by TEXT;
