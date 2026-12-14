/**
 * L'annuncio delle novità importanti in cima alla Home: lo stesso testo per la webapp (`Announcement.tsx`) e per
 * l'app (`mobile/src/components/announcement.tsx`, dalla 2.28.0 e dall'app 0.24.0). Resta finché non lo chiudi con
 * la croce; il «già visto» sta sul dispositivo e si lega a `key`: per un annuncio nuovo cambia `key` (la versione
 * della webapp che lo porta) e il testo, e lo rivedono tutti.
 */
export const ANNOUNCEMENT = {
  key: "2.27.0",
  title: "Arrivano le stagioni dell'aura",
  items: [
    "🍂 Ogni 3 mesi l'aura di tutti riparte da zero: Autunno 2026 finisce a Capodanno, a mezzanotte.",
    "🏆 Chi chiude tra i primi vince una fascia (🥉 🥈 🥇 💎): trofeo nel profilo e cornice intorno alla foto.",
    "🎁 A fine stagione arriva il tuo bilancio, a schermate come le storie.",
  ],
  /** Il collegamento in fondo: una pagina che esiste sia nella webapp sia nell'app. */
  link: { to: "/classifica", label: "Vedi quanto manca →" },
} as const;

/** «2.27» da «2.27.0», per l'intestazione della webapp. */
export const ANNOUNCEMENT_VERSION = ANNOUNCEMENT.key.split(".").slice(0, 2).join(".");
