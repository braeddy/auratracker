-- Migrazione 0015 (solo additiva): la bacheca riconosce le persone del team (dalla 2.8.0).
--
-- Chi è nell'elenco degli admin (ADMIN_USERNAMES in wrangler.jsonc) può avere collegato il suo @username di Telegram.
-- Le sue azioni, dall'app o dal gruppo Telegram, salvano lo username dell'app: così è la stessa persona in tutti e due.
-- Le attività di prima e chi non è nel team restano col solo nome (NULL qui).
ALTER TABLE kanban_tasks ADD COLUMN assignee_username TEXT;
ALTER TABLE kanban_tasks ADD COLUMN created_by_username TEXT;
