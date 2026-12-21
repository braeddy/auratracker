/**
 * L'annuncio delle novità importanti in cima alla Home: lo stesso testo per la webapp (`Announcement.tsx`) e per
 * l'app (`mobile/src/components/announcement.tsx`, dalla 2.28.0 e dall'app 0.24.0). Resta finché non lo chiudi con
 * la croce; il «già visto» sta sul dispositivo e si lega a `key`: per un annuncio nuovo cambia `key` (la versione
 * della webapp che lo porta) e il testo, e lo rivedono tutti.
 */
export const ANNOUNCEMENT = {
  key: "2.34.0",
  title: "La tua aura, più da vicino",
  items: [
    "👆 Trascina il dito sul grafico del profilo per vedere l'aura di ogni momento.",
    "📅 Grafico degli ultimi 7 giorni, 30 giorni o di tutta la stagione.",
    "🎭 Il «Carattere» della tua aura: etichetta, buone vibes, picco e rimonte.",
    "💜 Il tuo fan numero uno e, solo per te, la tua nemesi.",
  ],
  /** Il collegamento in fondo: una pagina che esiste sia nella webapp sia nell'app. */
  link: { to: "/profilo", label: "Guarda il tuo profilo →" },
} as const;

/** «2.27» da «2.27.0», per l'intestazione della webapp. */
export const ANNOUNCEMENT_VERSION = ANNOUNCEMENT.key.split(".").slice(0, 2).join(".");
