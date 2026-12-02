/** Novità dell'app, dalla più recente. Aggiornare insieme alla "version" in package.json. */
export const CHANGELOG: Array<{ version: string; date: string; items: string[] }> = [
  {
    version: "0.2.0",
    date: "2026-12-02",
    items: [
      "🎬 Nei post puoi allegare anche un video (fino a 50 MB).",
      "🖼️ Le foto si aprono a tutto schermo con un tocco.",
      "⏳ Nelle votazioni aperte puoi vedere chi deve ancora votare.",
      "🔢 Il voto si scrive con la tastiera numerica, con i tasti rapidi mila / Mln / Mld.",
      "🔔 Notifiche push: ti avvisiamo anche ad app chiusa (su iPhone serve l'app sulla schermata Home).",
      "⚙️ Nuove impostazioni: numeri per esteso, meno animazioni, quali notifiche ricevere, versione e novità.",
      "🔒 Più protezioni contro gli abusi (codici invito più lunghi, limiti ai tentativi).",
    ],
  },
  {
    version: "0.1.0",
    date: "2026-12-02",
    items: [
      "✨ Prima versione: gruppi e inviti, post con votazione segreta dell'aura, classifica con podio, profili con grafico.",
      "💬 Commenti e reazioni, notifiche nell'app, foto e avatar, installabile sul telefono.",
    ],
  },
];
