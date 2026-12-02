/** Novità dell'app, dalla più recente. Aggiornare insieme alla "version" in package.json. */
export const CHANGELOG: Array<{ version: string; date: string; items: string[] }> = [
  {
    version: "1.0.0",
    date: "2026-12-02",
    items: [
      "🤝 AuraTracker diventa un social tra amici: nella Home un unico feed con i post scritti dai tuoi amici o su di loro.",
      "➕ Nuovo post: scegli l'amico (o te stesso) dalla fila in alto, anche cercandolo, poi aura, foto e cosa è successo.",
      "🗳️ Votano solo gli amici della persona interessata (quelli che lo erano quando è nato il post).",
      "✨ Un'aura sola per persona, con grafico e record nel profilo. I tuoi vecchi punti dei gruppi sono stati sommati.",
      "🏆 I gruppi ora sono classifiche: podio, andamento della settimana, membri e inviti.",
    ],
  },
  {
    version: "0.7.1",
    date: "2026-12-02",
    items: ["👀 Aprendo le notifiche diventano tutte lette: quelle nuove restano evidenziate finché resti nella pagina."],
  },
  {
    version: "0.7.0",
    date: "2026-12-02",
    items: [
      "🔔 Le notifiche ora stanno nella campanella in alto a destra, con il numero di quelle non lette.",
      "🤝 Richieste di amicizia e amicizie accettate arrivano nelle notifiche e come notifica push (si possono spegnere in Impostazioni → Notifiche).",
      "🔎 La ricerca degli amici cerca solo per @username.",
    ],
  },
  {
    version: "0.6.0",
    date: "2026-12-02",
    items: [
      "🤝 Amici: cerca le persone per nome o @username e manda una richiesta di amicizia.",
      "🏠 Nella Home, «Dagli amici» mostra i post sui tuoi amici, anche dei gruppi di cui non fai parte (lì puoi solo guardare: testo, foto e aura).",
      "🔒 I voti restano segreti anche per gli amici finché la votazione è aperta.",
    ],
  },
  {
    version: "0.5.0",
    date: "2026-12-02",
    items: [
      "🧭 Barra in basso più chiara: fuori dai gruppi Gruppi · Notifiche · Profilo, dentro un gruppo Feed · Classifica · Membri.",
      "↩️ Dal gruppo torni a tutti i gruppi con «‹ Gruppi» in alto (con un pallino se hai notifiche).",
      "👥 La scheda Membri raccoglie membri, inviti e modifica del gruppo.",
    ],
  },
  {
    version: "0.4.2",
    date: "2026-12-02",
    items: ["🛠️ Risolto: dopo «Aggiorna» Safari poteva mostrare l'errore «Response served by service worker has redirections»."],
  },
  {
    version: "0.4.1",
    date: "2026-12-02",
    items: ["🔄 Ricaricando la pagina l'app passa subito all'ultima versione (prima serviva chiudere tutte le schede)."],
  },
  {
    version: "0.4.0",
    date: "2026-12-02",
    items: [
      "🗑️ Puoi eliminare i tuoi post (gli admin possono eliminare tutti i post del gruppo). Se la votazione era chiusa, l'aura assegnata viene tolta.",
      "🔄 Aggiornamenti: quando esce una nuova versione compare l'avviso «Aggiorna», e in Impostazioni → Info c'è «Cerca aggiornamenti».",
      "📱 Risolto: l'app aggiunta alla Home dell'iPhone non si aggiornava da sola.",
    ],
  },
  {
    version: "0.3.0",
    date: "2026-12-02",
    items: [
      "🪟 Nuovo aspetto in stile iOS 26: vetro sulle barre e sui pulsanti, riquadri chiari e calmi, una sola cosa importante per pagina.",
      "🌗 Tema chiaro, scuro o automatico (segue il telefono).",
      "🔠 Grandezza del testo regolabile e «Effetto vetro» che si può spegnere (su Android parte spento).",
      "🟢🔴 Aura guadagnata in verde e aura persa in rosso, sempre con il segno + o −.",
      "✍️ Nuovo post ridisegnato: in alto scegli la persona e quanta aura, poi la foto e cosa è successo.",
      "➕ Il pulsante + in basso apre subito un nuovo post.",
      "↩️ Eliminando un commento compare «Annulla» invece della conferma.",
      "✨ Nuova icona dell'app.",
    ],
  },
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
