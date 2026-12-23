import appJson from "../../app.json";

/** La versione dell'app (`version` di app.json, letta dal bundle: quella del binario nel simulatore può essere vecchia). */
export const APP_VERSION: string = appJson.expo.version;

/**
 * Le novità dell'app (Impostazioni → Info), come `src/client/changelog.ts` della webapp ma con i numeri dell'app,
 * che ha versioni sue (0.x). La prima voce è la versione attuale: va aggiunta a ogni rilascio.
 */
export const APP_CHANGELOG: Array<{ version: string; date: string; items: string[] }> = [
  {
    version: "0.33.0",
    date: "2026-12-23",
    items: [
      "📸 Un post su di te può diventare un'immagine per le storie: aprilo e tocca «Condividi». Vedi l'anteprima e scegli tu se mostrare la foto, il tuo nome e il QR.",
      "🔗 Il QR nell'immagine porta al tuo invito. Con «Copia link» puoi anche incollarlo nell'adesivo «Link» di Instagram.",
      "🔒 Puoi condividere solo i post in cui ci sei tu. Chi lo ha scritto non viene nominato e, se nel post ci sono altri, le foto e i loro nomi restano fuori.",
    ],
  },
  {
    version: "0.32.0",
    date: "2026-12-22",
    items: [
      "📍 I video perdono i metadati nascosti quando li pubblichi: nel file non restano la posizione GPS né il modello del telefono. Ripuliamo un po' alla volta anche quelli già pubblicati.",
      "🛡️ Le foto passano da un controllo automatico prima di uscire: quelle chiaramente esplicite (nudità o violenza) non si caricano, quelle dubbie le guarda il team.",
      "🚩 Dashboard admin: nelle segnalazioni ora si vedono le foto del post e si può togliere la foto profilo segnalata dal controllo automatico.",
      "🔗 In Amici «Invita un amico» manda il tuo link personale: chi lo apre ti trova subito e ti aggiunge con un tocco.",
      "🧯 Se qualcosa si rompe vedi una schermata per riprovare, e il team riceve l'errore da solo, senza sapere a chi è successo.",
      "⬆️ Quando una versione è troppo vecchia per funzionare, l'app ti chiede di aggiornarla.",
    ],
  },
  {
    version: "0.31.0",
    date: "2026-12-22",
    items: [
      "🔑 Password dimenticata? Se hai aggiunto un'email ti arriva un link per sceglierne una nuova.",
      "✉️ In Impostazioni → Email aggiungi il tuo indirizzo (facoltativo): serve solo per rientrare e non lo vede nessun altro utente.",
      "🔒 In Impostazioni c'è «Cambia password»: gli altri dispositivi escono dall'account.",
    ],
  },
  {
    version: "0.30.0",
    date: "2026-12-21",
    items: [
      "📈 Dashboard admin: nello «Stato» la nuova sezione «Crescita» con chi apre l'app (oggi, 7 e 30 giorni, grafico di un mese), il ritorno dopo l'iscrizione, il percorso del nuovo iscritto e il diario del team.",
      "🔎 Dashboard admin: in «Utenti» l'elenco «Tutti», da ordinare per iscrizione, ultimo accesso, aura o amici e da filtrare per verificati, admin o sospesi.",
      "🛡️ Dashboard admin: nella scheda di una persona segnalazioni ricevute e fatte, blocchi, azioni del team, e i pulsanti per sospendere, riattivare o eliminare l'account.",
    ],
  },
  {
    version: "0.29.0",
    date: "2026-12-21",
    items: [
      "👆 Il grafico «Aura nel tempo» ora si tocca: trascina il dito e vedi l'aura esatta di ogni momento, con data, ora e quanto è cambiata.",
      "📅 Scegli il periodo del grafico: ultimi 7 giorni, 30 giorni o tutta la stagione, con la variazione del periodo in alto.",
      "🎭 Nuova sezione «Carattere»: un'etichetta per la tua aura (Al top, Rimonta epica, Aura angelica, Lato oscuro, Montagne russe…), il bilancio delle buone vibes, picco, punto più basso, discesa e rimonta più grandi.",
      "💜 Nuova sezione «Persone»: il fan numero uno (chi ti ha dato più aura), quante persone ti hanno dato aura e, solo sul tuo profilo, la tua nemesi.",
    ],
  },
  {
    version: "0.28.0",
    date: "2026-12-20",
    items: [
      "⚡ Sotto il cofano la webapp e l'app ora usano lo stesso codice per parlare col server: le novità arrivano insieme sui due lati e ci sono meno differenze tra l'una e l'altra.",
      "🏆 Quando accetti o togli un amico, o pubblichi un post, la classifica e il profilo si aggiornano subito, senza ricaricare.",
      "🚀 La Home e i profili leggono molti meno dati dal server: il feed parte dai post dei tuoi amici invece di scorrere quelli di tutti, così resta veloce anche quando gli iscritti crescono.",
      "🧹 Tolto il codice che non serviva più: l'app è un po' più leggera.",
    ],
  },
  {
    version: "0.27.1",
    date: "2026-12-20",
    items: [
      "📣 In cima alla Home torna il riquadro delle novità, con quelle delle ultime versioni: descrizione del profilo, Impostazioni nuove, «Da fare» nelle notifiche e cuori ai commenti.",
      "🖼️ Il logo in «Versione e novità» si vede di nuovo.",
    ],
  },
  {
    version: "0.27.0",
    date: "2026-12-20",
    items: [
      "✍️ Nel tuo profilo ora c'è la tua descrizione, scritta da te, al posto delle frasi automatiche sull'aura: fino a 150 caratteri e 4 righe. La scrivi in «Modifica profilo», sotto il nome.",
      "👀 La descrizione la vede chiunque apra il tuo profilo, anche chi non è ancora tuo amico.",
      "⚙️ Impostazioni riordinate: l'ingranaggio nel profilo apre un solo elenco diviso in Preferenze, Privacy e sicurezza, Aiuto e Info, con Esci ed Elimina account in fondo. Niente più schede in alto.",
      "✏️ «Modifica profilo» ora sta nel riquadro del tuo profilo (e in cima alle Impostazioni) e contiene solo foto, nome, descrizione e username.",
    ],
  },
  {
    version: "0.26.0",
    date: "2026-12-15",
    items: [
      "✅ Notifiche più ordinate: in cima c'è «Da fare», con le richieste d'amicizia (accetti o rifiuti senza cambiare pagina), le foto da approvare e i post che aspettano la tua aura. Quando hai fatto, la voce sparisce.",
      "🗓️ Sotto, il resto è diviso in Oggi, Ieri, Questa settimana e Prima, con frasi più corte. Quello che hai già fatto resta come promemoria: «Hai dato +25 al post su Sara».",
      "❤️ Tieni premuto il cuore di un commento per vedere a chi piace.",
      "🔔 Ti avvisiamo quando a qualcuno piace un tuo commento (si può spegnere nelle impostazioni delle notifiche).",
      "📐 Notifiche, Profilo e Post hanno il titolo grande accanto alla freccia, come le altre pagine.",
      "🚩 In «Chi ha dato aura» i numeri sono in colonna: per segnalare l'aura di qualcuno tieni premuta la riga o tocca «…» accanto al titolo.",
    ],
  },
  {
    version: "0.25.1",
    date: "2026-12-14",
    items: ["🎯 La spunta «verificato» resta centrata sul nome anche con il testo più grande (di iPhone o dell'app)."],
  },
  {
    version: "0.25.0",
    date: "2026-12-14",
    items: [
      "✅ Arriva il badge «verificato»: una spunta viola accanto al nome, ovunque nell'app (post, commenti, classifica, amici, profilo).",
      "🛡️ Chi fa parte del team di AuraTracker ha il badge «Team AuraTracker» nel suo profilo.",
      "🧑‍💼 Nella dashboard admin, dalla scheda di una persona: dai o togli la spunta e l'accesso da admin.",
    ],
  },
  {
    version: "0.24.0",
    date: "2026-12-14",
    items: [
      "✨ Le novità importanti compaiono in cima alla Home, come nel sito: le chiudi con la croce e non tornano più.",
      "👇 Una foto aperta a tutto schermo si chiude trascinandola verso il basso.",
      "🔠 La scritta auratracker in cima alla Home è grande come i titoli di Amici e Classifica.",
      "🏆 Le fasce di fine stagione vanno per posizione tra chi ha giocato: 💎 primo 5%, 🥇 primo 15%, 🥈 primo 30%, 🥉 prima metà, 💀 ultimo 5% sotto zero.",
    ],
  },
  {
    version: "0.23.0",
    date: "2026-12-14",
    items: [
      "🍂 Arrivano le stagioni: ogni 3 mesi (a mezzanotte del 1° gennaio, aprile, luglio e ottobre) l'aura di tutti riparte da zero.",
      "🏆 A fine stagione si vince una fascia, da 🥉 Bronzo a 💎 Diamante (o 💀 Maledetto): trofeo nel profilo e cornice intorno alla foto.",
      "🎁 Il bilancio della stagione a schermate, come le storie: si apre dalla Home o dalla notifica. Tocca a destra per andare avanti, a sinistra per tornare indietro.",
      "📖 Anche il tutorial «Come funziona» ora è a schermate come le storie.",
      "🔢 Per scrivere a mano quanta aura dare si apre il tastierino numerico, come per un numero di telefono.",
      "⬆️ Toccando Amici, Classifica o Profilo quando ci sei già, la pagina torna in cima e si aggiorna, come la Home.",
      "🔥 In Classifica vedi quanto manca alla fine della stagione.",
    ],
  },
  {
    version: "0.22.0",
    date: "2026-12-13",
    items: [
      "🔔 Notifiche anche ad app chiusa: le attivi in Impostazioni → Notifiche (o dalla campanella) e ti avvisiamo quando si parla della tua aura.",
      "👉 Toccando una notifica si apre subito il post, la richiesta d'amicizia o la pagina giusta.",
    ],
  },
  {
    version: "0.21.0",
    date: "2026-12-13",
    items: [
      "☑️ Per registrarsi si spunta una casella: «Ho almeno 14 anni e accetto i Termini d'uso e l'informativa privacy».",
      "🛟 Nuova voce Supporto in Modifica profilo, con contatti e risposte alle domande più comuni.",
      "🔒 Pronta per lo store: l'app parla solo in https con il server.",
    ],
  },
  {
    version: "0.20.0",
    date: "2026-12-13",
    items: [
      "🛡️ Un filtro automatico controlla post, commenti, nomi e username prima che escano: insulti razzisti, omofobi o sulle disabilità, insulti sessuali, minacce e bestemmie non passano. L'avviso compare mentre scrivi.",
      "🤬 Le parolacce tra amici restano libere: il filtro ferma solo quello che ferisce.",
    ],
  },
  {
    version: "0.19.0",
    date: "2026-12-13",
    items: [
      "📸 Se pubblichi un post su un amico con foto o video, prima deve approvarli: riceve una notifica e sceglie «Approva» o «Rifiuta». In un carosello sceglie foto per foto: tutte, nessuna o solo alcune. Finché non decide il post lo vedete solo voi e nessuno può dare aura.",
      "✍️ Se rifiuta, o non risponde entro 7 giorni, il post esce solo con il testo: per questo, con le foto di altri, serve scrivere cosa è successo.",
      "🗑️ Chi è in un post può togliere foto e video quando vuole: apri il post e tocca «Togli foto e video» (in un carosello scegli quali).",
    ],
  },
  {
    version: "0.18.0",
    date: "2026-12-12",
    items: [
      "🔋 Quando l'app è in background non aggiorna più feed e notifiche a vuoto: si aggiorna appena la riapri.",
      "⚡ Notifiche e classifica si aggiornano da sole ogni minuto, consumando meno.",
    ],
  },
  {
    version: "0.17.0",
    date: "2026-12-11",
    items: [
      "❤️ Puoi mettere «mi piace» ai commenti: tocca il cuore accanto al commento.",
      "😍 Puoi reagire con qualunque emoji: tocca la faccina con il «+» in fondo alle reazioni e scegli dal pannello delle emoji (con le usate di recente).",
      "👀 Nell'elenco di chi ha dato aura vedi anche le reazioni che ha messo ciascuno.",
    ],
  },
  {
    version: "0.16.1",
    date: "2026-12-11",
    items: [
      "🕒 Tirando giù per aggiornare il feed, l'ora dei post («5 minuti fa») si aggiorna anche sui post che avevi già davanti, e si rimette giusta quando torni sull'app.",
      "💬 Toccando il campo per scrivere un commento, la pagina non scappa più in fondo: il campo resta subito sopra la tastiera.",
    ],
  },
  {
    version: "0.16.0",
    date: "2026-12-11",
    items: ["🎨 Accesso e registrazione hanno una grafica nuova: sfondo viola con le onde e una scheda arrotondata che sale dal basso."],
  },
  {
    version: "0.15.0",
    date: "2026-12-11",
    items: ["✏️ Puoi modificare la descrizione dei tuoi post: apri il post e tocca «Modifica descrizione». Chi lo vede trova «modificato» accanto all'ora."],
  },
  {
    version: "0.14.0",
    date: "2026-12-09",
    items: [
      "🗂️ I tuoi post si possono archiviare invece di eliminarli: spariscono per gli altri, l'aura che hanno portato resta. Li ritrovi nel profilo sotto «Archiviati» e puoi rimetterli quando vuoi.",
      "🚩 Se qualcuno dà un'aura che non ti torna (un dispetto, un accordo tra amici, una quantità esagerata) puoi segnalarla con la bandierina accanto al suo nome in «Chi ha dato aura».",
      "✍️ Nel tuo profilo la scheda «Scritti» ora si chiama «Fatti da te».",
    ],
  },
  {
    version: "0.13.5",
    date: "2026-12-09",
    items: [
      "🖼️ Su Android foto e video si scelgono con la galleria del telefono, senza dare all'app l'accesso a tutto il rullino.",
      "🔒 L'app chiede solo i permessi che usa davvero e dichiara ad Apple quali dati raccoglie.",
    ],
  },
  {
    version: "0.13.4",
    date: "2026-12-09",
    items: [
      "🖼️ Nei profili i riquadri dei video mostrano un'anteprima del video invece di un quadrato nero.",
      "🎞️ Nel feed i video si caricano solo quando ci arrivi vicino: non restano più neri con il ▶ sbarrato, e se uno non si apre si riprova da solo (o con «Tocca per riprovare»).",
      "💬 L'icona dei commenti nel feed apre il post direttamente sui commenti, non più in cima.",
    ],
  },
  {
    version: "0.13.3",
    date: "2026-12-08",
    items: ["↕️ Classifica: i tre peggiori sono nell'ordine di tutta la classifica, con l'ultimo 💀 in fondo."],
  },
  {
    version: "0.13.2",
    date: "2026-12-08",
    items: [
      "▶️ I video partono da soli, senza audio, quando li vedi sullo schermo, e si fermano quando li passi.",
      "🔊 Il pulsante in basso a destra del video mette o toglie l'audio (vale per tutti i video); un tocco sul video lo mette in pausa invece di aprire il post.",
    ],
  },
  {
    version: "0.13.1",
    date: "2026-12-08",
    items: ["🎬 I video girati in verticale riempiono la scheda come le foto, senza le bande nere ai lati."],
  },
  {
    version: "0.13.0",
    date: "2026-12-08",
    items: [
      "🖼️ Fino a 10 foto e video per post: si scorrono col dito nel feed e nel post, e a tutto schermo si passa dall'una all'altra.",
      "📸 Nel nuovo post se ne aggiungono più insieme, anche dalla galleria; la × sulla miniatura le toglie.",
      "💬 Scrivi @ in un commento per citare un amico: il suo nome diventa un link al profilo e gli arriva la notifica.",
      "📝 Il nuovo post si salva come bozza su questo telefono: lo ritrovi la volta dopo, con «Scarta» per ricominciare.",
      "✨ Nel profilo la pillola di «Su di te», «Scritti» e «Aura» scivola da una scheda all'altra, come la barra in basso.",
    ],
  },
  {
    version: "0.12.2",
    date: "2026-12-08",
    items: ["🚪 Nella prima schermata tolti per ora «Continua con Apple» e «Continua con Google», che non funzionavano ancora: si entra con «Accedi» o ci si registra."],
  },
  {
    version: "0.12.1",
    date: "2026-12-08",
    items: ["↕️ Classifica: sotto l'aura restano solo le frecce di chi è salito o sceso rispetto a 7 giorni fa."],
  },
  {
    version: "0.12.0",
    date: "2026-12-08",
    items: ["🏆 Classifica rifatta, più ordinata: il podio con la tua posizione, chi sta in mezzo e in fondo i tre peggiori."],
  },
  {
    version: "0.11.0",
    date: "2026-12-08",
    items: [
      "🚩 Segnala un post, un commento o una persona: il team lo controlla entro 24 ore.",
      "🚫 Blocca una persona dal suo profilo; le persone bloccate sono in Modifica profilo → Account.",
      "📜 Termini d'uso in Modifica profilo e nella registrazione.",
      "🛡️ Per chi amministra: le segnalazioni nella dashboard (🚩), con «Togli», «Elimina l'account» e «Va bene così».",
    ],
  },
  {
    version: "0.10.0",
    date: "2026-12-08",
    items: [
      "🗑️ Elimina account: in Modifica profilo → Account, con la password per conferma.",
      "🔒 Informativa privacy in Modifica profilo e nella registrazione.",
    ],
  },
  {
    version: "0.9.0",
    date: "2026-12-08",
    items: [
      "⚙️ Dall'ingranaggio del profilo si apre «Modifica profilo»: foto (scattata o dalla galleria), nome, username e «Esci».",
      "🎨 Impostazioni: tema chiaro o scuro, grandezza del testo, effetto vetro, numeri per esteso e animazioni ridotte.",
      "🔔 Scegli quali notifiche ricevere: valgono su tutti i tuoi dispositivi.",
      "🪪 Cambia username: controlla subito se è libero e chiede la password per confermare.",
      "📖 Rivedi il tutorial da «Come funziona»; dopo la registrazione si apre da solo.",
      "🛠️ Per chi amministra: la dashboard admin anche nell'app, più ordinata (una cosa alla volta, i dettagli si aprono a parte).",
    ],
  },
  {
    version: "0.8.0",
    date: "2026-12-08",
    items: ["🔔 Pagina Notifiche dalla campanella: un tocco porta al post nella Home o alla persona.", "👆 Per aggiornare basta tirare giù un po' meno."],
  },
  {
    version: "0.7.0",
    date: "2026-12-08",
    items: ["🏆 Classifica tra amici col podio e l'andamento rispetto a 7 giorni fa.", "🔄 Tira giù per aggiornare in tutte le schermate."],
  },
  { version: "0.6.0", date: "2026-12-07", items: ["👤 Profili degli altri, privati per chi non è amico.", "📈 Grafico «Aura nel tempo» e record."] },
  { version: "0.5.0", date: "2026-12-07", items: ["👥 Amici: ricerca, richieste, persone che potresti conoscere e condivisione dell'app."] },
  { version: "0.4.2", date: "2026-12-07", items: ["👋 Nuova pagina di benvenuto, con i pulsanti per Apple e Google (in arrivo)."] },
  { version: "0.4.1", date: "2026-12-07", items: ["🖼️ Galleria dell'app per scegliere foto e video.", "🔢 L'ultima cifra pronta dell'aura si legge «1k»."] },
  { version: "0.4.0", date: "2026-12-07", items: ["✍️ Nuovo post con persone, aura, testo, foto e video, e la fotocamera dell'app."] },
  { version: "0.3.0", date: "2026-12-07", items: ["📸 Pagina del post con foto a tutto schermo, video, reazioni, commenti ed eliminazione."] },
  { version: "0.2.0", date: "2026-12-07", items: ["✨ Dai, cambia o togli la tua aura direttamente dal feed."] },
  { version: "0.1.0", date: "2026-12-07", items: ["🎉 Prima versione dell'app, con la grafica della webapp."] },
];
