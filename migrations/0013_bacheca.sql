-- Migrazione 0013 (solo additiva): bacheca del team di sviluppo nel bot Telegram (dalla 2.3.0).
--
-- Tre colonne: 'todo' (Da fare), 'doing' (In corso), 'done' (Fatto). Chi ci lavora è un nome preso da Telegram
-- (assignee_name, con assignee_tg_id quando l'ha presa da sé): il team non deve essere iscritto all'app.
-- /elimina non cancella la riga: scrive deleted_at, così l'attività resta salvata.
CREATE TABLE kanban_tasks (
  id              INTEGER PRIMARY KEY AUTOINCREMENT,
  title           TEXT NOT NULL,
  status          TEXT NOT NULL DEFAULT 'todo' CHECK (status IN ('todo', 'doing', 'done')),
  assignee_name   TEXT,
  assignee_tg_id  INTEGER,
  created_by_name TEXT NOT NULL,
  created_at      INTEGER NOT NULL,
  updated_at      INTEGER NOT NULL,
  done_at         INTEGER,
  deleted_at      INTEGER
);
CREATE INDEX idx_kanban_tasks_status ON kanban_tasks (status, updated_at);
