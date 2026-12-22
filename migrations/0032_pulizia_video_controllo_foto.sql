-- Migrazione 0032 (solo additiva, dalla 2.36.0): pulizia dei video già pubblicati e controllo automatico delle foto.

-- 1 = video da ripulire dai metadati (lo fa il cron, uno alla volta), 0 = a posto, 2 = non riuscito.
-- Il valore predefinito è 1 per non perdere i video caricati tra questa migrazione e il nuovo Worker, che scrive sempre 0.
ALTER TABLE uploads ADD COLUMN to_clean INTEGER NOT NULL DEFAULT 1;
UPDATE uploads SET to_clean = 0 WHERE key NOT LIKE '%.mp4' AND key NOT LIKE '%.mov';
CREATE INDEX idx_uploads_to_clean ON uploads (created_at) WHERE to_clean = 1;

-- Esito del controllo della foto: 'ok', 'doubt' (dubbia), 'explicit' (trovata dopo la pubblicazione), 'retry' (il servizio
-- non rispondeva: riprova il cron) o 'failed' (non ci è riuscito in due giorni). NULL = non controllata (video e foto di
-- prima della 2.36.0). `check_reason` è uno dei motivi delle segnalazioni ('nudita', 'violenza', 'altro').
ALTER TABLE uploads ADD COLUMN check_state TEXT;
ALTER TABLE uploads ADD COLUMN check_reason TEXT;
ALTER TABLE uploads ADD COLUMN check_tries INTEGER NOT NULL DEFAULT 0;
CREATE INDEX idx_uploads_retry ON uploads (check_tries, created_at) WHERE check_state = 'retry';

-- Segnalazione aperta dal controllo automatico, non da una persona: la foto che l'ha fatta partire.
ALTER TABLE reports ADD COLUMN media_key TEXT;
