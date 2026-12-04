-- Migrazione 0014 (solo additiva): priorità ed etichette nella bacheca del team (dalla 2.6.0).
--
-- Priorità: 0 = urgente, 1 = alta, 2 = normale (predefinita, anche per le attività già salvate), 3 = bassa.
ALTER TABLE kanban_tasks ADD COLUMN priority INTEGER NOT NULL DEFAULT 2;

-- Etichette: alcune pronte, le altre le crea il team con /etichette nuova. Il nome è una parola sola
-- (si scrive #nome in /nuovo), minuscolo e unico. Eliminarla scrive deleted_at: i legami restano salvati.
CREATE TABLE kanban_labels (
  id              INTEGER PRIMARY KEY AUTOINCREMENT,
  name            TEXT NOT NULL,
  emoji           TEXT NOT NULL DEFAULT '🏷',
  created_by_name TEXT NOT NULL,
  created_at      INTEGER NOT NULL,
  deleted_at      INTEGER
);
CREATE UNIQUE INDEX idx_kanban_labels_name ON kanban_labels (name) WHERE deleted_at IS NULL;

CREATE TABLE kanban_task_labels (
  task_id  INTEGER NOT NULL REFERENCES kanban_tasks (id) ON DELETE CASCADE,
  label_id INTEGER NOT NULL REFERENCES kanban_labels (id) ON DELETE CASCADE,
  PRIMARY KEY (task_id, label_id)
);
CREATE INDEX idx_kanban_task_labels_label ON kanban_task_labels (label_id);

INSERT INTO kanban_labels (name, emoji, created_by_name, created_at) VALUES
  ('bug', '🐛', 'AuraTracker', 0),
  ('funzione', '✨', 'AuraTracker', 0),
  ('design', '🎨', 'AuraTracker', 0),
  ('idea', '💡', 'AuraTracker', 0);
