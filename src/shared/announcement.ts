/**
 * L'annuncio delle novità importanti in cima alla Home: lo stesso testo per la webapp (`Announcement.tsx`) e per
 * l'app (`mobile/src/components/announcement.tsx`, dalla 2.28.0 e dall'app 0.24.0). Resta finché non lo chiudi con
 * la croce; il «già visto» sta sul dispositivo e si lega a `key`: per un annuncio nuovo cambia `key` (la versione
 * della webapp che lo porta) e il testo, e lo rivedono tutti.
 */
export const ANNOUNCEMENT = {
  key: "2.31.1",
  title: "Scrivi chi sei nel tuo profilo",
  items: [
    "✍️ Al posto delle frasi automatiche sull'aura ora c'è la tua descrizione, scritta da te (fino a 150 caratteri).",
    "⚙️ Impostazioni riordinate in un solo elenco, e «Modifica profilo» sta nel riquadro del tuo profilo.",
    "✅ Nelle notifiche c'è «Da fare»: richieste d'amicizia, foto da approvare e post che aspettano la tua aura.",
    "❤️ Ai commenti si mette il cuore: tienilo premuto per vedere a chi piace.",
  ],
  /** Il collegamento in fondo: una pagina che esiste sia nella webapp sia nell'app. */
  link: { to: "/profilo", label: "Scrivi la tua descrizione →" },
} as const;

/** «2.27» da «2.27.0», per l'intestazione della webapp. */
export const ANNOUNCEMENT_VERSION = ANNOUNCEMENT.key.split(".").slice(0, 2).join(".");
