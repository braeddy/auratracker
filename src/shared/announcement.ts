/**
 * L'annuncio delle novità importanti in cima alla Home: lo stesso testo per la webapp (`Announcement.tsx`) e per
 * l'app (`mobile/src/components/announcement.tsx`, dalla 2.28.0 e dall'app 0.24.0). Resta finché non lo chiudi con
 * la croce; il «già visto» sta sul dispositivo e si lega a `key`: per un annuncio nuovo cambia `key` (la versione
 * della webapp che lo porta) e il testo, e lo rivedono tutti.
 */
export const ANNOUNCEMENT = {
  key: "2.37.0",
  title: "I tuoi post nelle storie",
  items: [
    "📸 Apri un post su di te e tocca «Condividi»: diventa un'immagine per le storie.",
    "🔗 Il QR porta al tuo invito, e puoi toglierlo quando vuoi.",
    "🔒 Solo i post in cui ci sei tu, senza il nome di chi li ha scritti.",
  ],
  /** Il collegamento in fondo: una pagina che esiste sia nella webapp sia nell'app. */
  link: { to: "/profilo", label: "Vai ai tuoi post →" },
} as const;

/** «2.27» da «2.27.0», per l'intestazione della webapp. */
export const ANNOUNCEMENT_VERSION = ANNOUNCEMENT.key.split(".").slice(0, 2).join(".");
