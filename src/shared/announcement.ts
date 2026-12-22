/**
 * L'annuncio delle novità importanti in cima alla Home: lo stesso testo per la webapp (`Announcement.tsx`) e per
 * l'app (`mobile/src/components/announcement.tsx`, dalla 2.28.0 e dall'app 0.24.0). Resta finché non lo chiudi con
 * la croce; il «già visto» sta sul dispositivo e si lega a `key`: per un annuncio nuovo cambia `key` (la versione
 * della webapp che lo porta) e il testo, e lo rivedono tutti.
 */
export const ANNOUNCEMENT = {
  key: "2.35.0",
  title: "Non restare fuori dal tuo account",
  items: [
    "✉️ Aggiungi un'email: è facoltativa e non la vede nessun altro utente.",
    "🔑 Se dimentichi la password ti arriva un link per sceglierne una nuova.",
    "🔒 Nelle Impostazioni ora c'è anche «Cambia password».",
  ],
  /** Il collegamento in fondo: una pagina che esiste sia nella webapp sia nell'app. */
  link: { to: "/impostazioni/email", label: "Aggiungi la tua email →" },
} as const;

/** «2.27» da «2.27.0», per l'intestazione della webapp. */
export const ANNOUNCEMENT_VERSION = ANNOUNCEMENT.key.split(".").slice(0, 2).join(".");
