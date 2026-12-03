-- Migrazione 0012 (solo additiva): dati del bot Telegram di monitoraggio (dalla 1.9.0).
--
-- Errori non gestiti del Worker e del cron: li mostra /errori, li conta /salute. Il cron tiene solo gli ultimi 30 giorni.
CREATE TABLE monitor_errors (
  id      INTEGER PRIMARY KEY AUTOINCREMENT,
  at      INTEGER NOT NULL,
  source  TEXT NOT NULL,
  message TEXT NOT NULL
);
CREATE INDEX idx_monitor_errors_at ON monitor_errors (at);

-- Piccoli valori del monitoraggio: ultimo giro del cron (cron_last_run), ultimo avviso di errore (error_alert_at).
CREATE TABLE monitor_state (
  key   TEXT PRIMARY KEY,
  value TEXT NOT NULL
);
