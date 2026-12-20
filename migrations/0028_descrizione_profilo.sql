-- Migrazione 0028 (dalla 2.31.0, solo additiva): la descrizione del profilo, scritta dall'utente.
-- Prende il posto delle frasi automatiche sotto l'aura. NULL = nessuna descrizione. Massimo 150 caratteri
-- e 4 righe (src/shared/schemas.ts, bioSchema); la vede chiunque apra il profilo, anche se privato.
ALTER TABLE users ADD COLUMN bio TEXT;
