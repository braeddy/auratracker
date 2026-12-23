/** Novità dell'app, dalla più recente. Aggiornare insieme alla "version" in package.json. */
export const CHANGELOG: Array<{ version: string; date: string; items: string[] }> = [
  {
    version: "2.37.0",
    date: "2026-12-23",
    items: [
      "📸 Un post su di te può diventare un'immagine per le storie: aprilo e tocca «Condividi». Vedi l'anteprima e scegli tu se mostrare la foto, il tuo nome e il QR.",
      "🔗 Il QR nell'immagine porta al tuo invito. Con «Copia link» puoi anche incollarlo nell'adesivo «Link» di Instagram.",
      "🔒 Puoi condividere solo i post in cui ci sei tu. Chi lo ha scritto non viene nominato e, se nel post ci sono altri, le foto e i loro nomi restano fuori.",
    ],
  },
  {
    version: "2.36.0",
    date: "2026-12-22",
    items: [
      "📍 I video perdono i metadati nascosti quando li pubblichi: nel file non restano la posizione GPS né il modello del telefono. Ripuliamo un po' alla volta anche quelli già pubblicati.",
      "🛡️ Le foto passano da un controllo automatico prima di uscire: quelle chiaramente esplicite (nudità o violenza) non si caricano, quelle dubbie le guarda il team.",
      "🚩 Dashboard admin: nelle segnalazioni ora si vedono le foto del post e si può togliere la foto profilo segnalata dal controllo automatico.",
      "🔗 In Amici «Invita un amico» manda il tuo link personale: chi lo apre ti trova subito e ti aggiunge con un tocco.",
      "🧯 Se qualcosa si rompe il team riceve l'errore da solo, senza sapere a chi è successo. Nella pagina d'errore c'è «Ricarica».",
    ],
  },
  {
    version: "2.35.0",
    date: "2026-12-22",
    items: [
      "🔑 Password dimenticata? Se hai aggiunto un'email ti arriva un link per sceglierne una nuova.",
      "✉️ In Impostazioni → Email aggiungi il tuo indirizzo (facoltativo): serve solo per rientrare e non lo vede nessun altro utente.",
      "🔒 In Impostazioni c'è «Cambia password»: gli altri dispositivi escono dall'account.",
    ],
  },
  {
    version: "2.34.0",
    date: "2026-12-21",
    items: [
      "👆 Il grafico «Aura nel tempo» ora si tocca: trascina il dito (o passa col mouse) e vedi l'aura esatta di ogni momento, con data, ora e quanto è cambiata.",
      "📅 Scegli il periodo del grafico: ultimi 7 giorni, 30 giorni o tutta la stagione, con la variazione del periodo in alto.",
      "🎭 Nuova sezione «Carattere»: un'etichetta per la tua aura (Al top, Rimonta epica, Aura angelica, Lato oscuro, Montagne russe…), il bilancio delle buone vibes, picco, punto più basso, discesa e rimonta più grandi.",
      "💜 Nuova sezione «Persone»: il fan numero uno (chi ti ha dato più aura), quante persone ti hanno dato aura e, solo sul tuo profilo, la tua nemesi.",
    ],
  },
  {
    version: "2.33.0",
    date: "2026-12-21",
    items: [
      "🛠️ Dashboard admin: l'ultimo accesso di ogni persona ora è davvero l'ultima volta che ha usato l'app (prima era la data del login, quasi sempre uguale all'iscrizione); le date hanno anche l'anno e accanto quanto tempo fa.",
      "📈 Nello «Stato» della dashboard: quante persone aprono l'app ogni giorno, con il grafico degli ultimi 30 giorni, quanti tornano 1, 7 e 30 giorni dopo l'iscrizione e il percorso dei nuovi iscritti (amico, aura data, post, notifiche).",
      "🗂️ Nella scheda Utenti l'elenco di tutti, da ordinare per iscrizione, ultimo accesso, aura o amici e da filtrare per verificati, admin e sospesi.",
      "📓 Il diario del team: chi ha verificato, reso admin, sospeso o eliminato qualcuno e come sono finite le segnalazioni.",
      "🛡️ Nella scheda di una persona: segnalazioni ricevute e fatte, blocchi, e i pulsanti per sospendere l'account (non può più entrare finché non lo riattivi) o eliminarlo.",
    ],
  },
  {
    version: "2.32.0",
    date: "2026-12-20",
    items: [
      "⚡ Sotto il cofano la webapp e l'app ora usano lo stesso codice per parlare col server: le novità arrivano insieme sui due lati e ci sono meno differenze tra l'una e l'altra.",
      "🏆 Quando accetti o togli un amico, o pubblichi un post, la classifica e il profilo si aggiornano subito, senza ricaricare.",
      "🚀 La Home e i profili leggono molti meno dati dal server: il feed parte dai post dei tuoi amici invece di scorrere quelli di tutti, così resta veloce anche quando gli iscritti crescono.",
      "🧹 Tolto il codice che non serviva più: l'app è un po' più leggera.",
    ],
  },
  {
    version: "2.31.1",
    date: "2026-12-20",
    items: ["📣 In cima alla Home torna il riquadro delle novità, con quelle delle ultime versioni: descrizione del profilo, Impostazioni nuove, «Da fare» nelle notifiche e cuori ai commenti."],
  },
  {
    version: "2.31.0",
    date: "2026-12-20",
    items: [
      "✍️ Nel tuo profilo ora c'è la tua descrizione, scritta da te, al posto delle frasi automatiche sull'aura: fino a 150 caratteri e 4 righe. La scrivi in «Modifica profilo», sotto il nome.",
      "👀 La descrizione la vede chiunque apra il tuo profilo, anche chi non è ancora tuo amico.",
      "⚙️ Impostazioni riordinate: l'ingranaggio nel profilo apre un solo elenco diviso in Preferenze, Privacy e sicurezza, Aiuto e Info, con Esci ed Elimina account in fondo. Niente più schede in alto.",
      "✏️ «Modifica profilo» ora sta nel riquadro del tuo profilo (e in cima alle Impostazioni) e contiene solo foto, nome, descrizione e username.",
    ],
  },
  {
    version: "2.30.0",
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
    version: "2.29.0",
    date: "2026-12-14",
    items: [
      "✅ Arriva il badge «verificato»: una spunta viola accanto al nome, ovunque nell'app (post, commenti, classifica, amici, notifiche, profilo).",
      "🛡️ Chi fa parte del team di AuraTracker ha il badge «Team AuraTracker» nel suo profilo.",
      "🧑‍💼 Nella dashboard admin, dalla scheda di una persona: dai o togli la spunta e l'accesso da admin.",
    ],
  },
  {
    version: "2.28.0",
    date: "2026-12-14",
    items: [
      "🏆 Le fasce di fine stagione vanno per posizione, non più a soglie fisse: 💎 Diamante al primo 5% di chi ha giocato, 🥇 Oro al primo 15%, 🥈 Argento al primo 30%, 🥉 Bronzo alla prima metà (sempre con aura sopra zero), 💀 Maledetto all'ultimo 5% sotto zero. Più aura in giro non toglie valore ai premi.",
    ],
  },
  {
    version: "2.27.0",
    date: "2026-12-14",
    items: [
      "🍂 Arrivano le stagioni: l'anno è diviso in 4 e ogni stagione finisce a mezzanotte del 1° gennaio, aprile, luglio e ottobre. Poi l'aura di tutti riparte da zero. La prima, Autunno 2026, finisce a Capodanno.",
      "🏆 A fine stagione si vince una fascia: 🥉 Bronzo da +1K, 🥈 Argento da +5K, 🥇 Oro da +15K, 💎 Diamante da +40K (e 💀 Maledetto sotto −5K). Resta per sempre come trofeo nel profilo, e fino alla stagione dopo come cornice intorno alla foto.",
      "🎁 Il bilancio della stagione, a schermate come le storie: la tua aura, la fascia, il tuo posto tra gli amici (lo vedi solo tu), il momento migliore e quello da dimenticare, chi ti ha dato più aura. Tocca a destra per andare avanti, a sinistra per tornare indietro.",
      "📖 Anche il tutorial «Come funziona» ora è a schermate come le storie.",
      "🔢 Per scrivere a mano quanta aura dare si apre il tastierino numerico, come per un numero di telefono.",
      "⬆️ Toccando Amici, Classifica o Profilo quando ci sei già, la pagina torna in cima e si aggiorna, come la Home.",
      "🔥 In Classifica vedi quanto manca alla fine; nell'ultima settimana te lo ricorda anche la Home.",
      "🏁 I post di una stagione finita restano, ma la loro aura non si cambia più.",
    ],
  },
  {
    version: "2.26.0",
    date: "2026-12-13",
    items: [
      "🔔 Le notifiche arrivano anche sull'app per iPhone e Android, ad app chiusa: le scelte di Impostazioni → Notifiche valgono ovunque.",
    ],
  },
  {
    version: "2.25.0",
    date: "2026-12-13",
    items: [
      "☑️ Per registrarsi si spunta una casella: «Ho almeno 14 anni e accetto i Termini d'uso e l'informativa privacy».",
      "🛟 Nuova pagina Supporto, con contatti e risposte alle domande più comuni: la trovi in Modifica profilo e in fondo alla presentazione.",
      "✉️ Per privacy, termini e supporto c'è un indirizzo solo: support@auratracker.it.",
    ],
  },
  {
    version: "2.24.0",
    date: "2026-12-13",
    items: [
      "🛡️ Un filtro automatico controlla post, commenti, nomi e username prima che escano: insulti razzisti, omofobi o sulle disabilità, insulti sessuali, minacce e bestemmie non passano. L'avviso compare mentre scrivi.",
      "🤬 Le parolacce tra amici restano libere: il filtro ferma solo quello che ferisce.",
    ],
  },
  {
    version: "2.23.0",
    date: "2026-12-13",
    items: [
      "📸 Se pubblichi un post su un amico con foto o video, prima deve approvarli: riceve una notifica e sceglie «Approva» o «Rifiuta». In un carosello sceglie foto per foto: tutte, nessuna o solo alcune. Finché non decide il post lo vedete solo voi e nessuno può dare aura.",
      "✍️ Se rifiuta, o non risponde entro 7 giorni, il post esce solo con il testo: per questo, con le foto di altri, serve scrivere cosa è successo.",
      "🗑️ Chi è in un post può togliere foto e video quando vuole: apri il post e tocca «Togli foto e video» (in un carosello scegli quali).",
    ],
  },
  {
    version: "2.22.1",
    date: "2026-12-12",
    items: ["⚡ Il feed e la classifica consumano ancora meno: l'aura dei post si conta in un passaggio solo e l'andamento della settimana va dritto all'ultimo valore."],
  },
  {
    version: "2.22.0",
    date: "2026-12-12",
    items: [
      "⚡ Feed, notifiche e classifica consumano molto meno: il server legge solo i post che ti riguardano invece di scorrerli tutti, e gli aggiornamenti automatici arrivano ogni minuto (subito quando torni sull'app).",
      "🎬 I video si caricano con meno controlli ripetuti mentre li guardi.",
    ],
  },
  {
    version: "2.21.0",
    date: "2026-12-11",
    items: [
      "❤️ Puoi mettere «mi piace» ai commenti: tocca il cuore accanto al commento.",
      "😍 Puoi reagire con qualunque emoji: tocca la faccina con il «+» in fondo alle reazioni e scegli dal pannello delle emoji (con le usate di recente).",
      "👀 Nell'elenco di chi ha dato aura vedi anche le reazioni che ha messo ciascuno.",
    ],
  },
  {
    version: "2.20.1",
    date: "2026-12-11",
    items: ["🕒 Tirando giù per aggiornare il feed, l'ora dei post («5 minuti fa») si aggiorna anche sui post che avevi già davanti, e si rimette giusta quando torni sull'app."],
  },
  {
    version: "2.20.0",
    date: "2026-12-11",
    items: ["✏️ Puoi modificare la descrizione dei tuoi post: apri il post e tocca «Modifica descrizione». Chi lo vede trova «modificato» accanto all'ora."],
  },
  {
    version: "2.19.0",
    date: "2026-12-09",
    items: [
      "🗂️ Puoi archiviare un post invece di eliminarlo: sparisce per gli altri ma lo vedi tu, l'aura resta, e lo rimetti nel profilo quando vuoi (Profilo → Post archiviati).",
      "🚩 Puoi segnalare l'aura data da qualcuno quando sembra strana (per dispetto, gonfiata o esagerata): la bandierina è accanto al suo nome nell'elenco di chi ha dato aura.",
      "✍️ Nel profilo la scheda «Scritti» ora si chiama «Fatti da te».",
    ],
  },
  {
    version: "2.18.1",
    date: "2026-12-08",
    items: ["↕️ Classifica: i tre peggiori sono nell'ordine di tutta la classifica, con l'ultimo 💀 in fondo."],
  },
  {
    version: "2.18.0",
    date: "2026-12-08",
    items: [
      "🖼️ Più foto e video in un post, fino a 10: nel feed si scorrono col dito, e a tutto schermo si passa dall'una all'altra.",
      "💬 Nei commenti puoi citare qualcuno con @: scrivendo la @ compaiono i suggerimenti, e chi citi riceve una notifica (si può spegnere in Impostazioni → Notifiche).",
      "📝 Il nuovo post si salva da solo come bozza: se esci senza pubblicare, lo ritrovi com'era la prossima volta (con «Scarta» per ricominciare).",
    ],
  },
  {
    version: "2.17.1",
    date: "2026-12-08",
    items: ["↕️ Classifica: sotto l'aura restano solo le frecce di chi è salito o sceso rispetto a 7 giorni fa."],
  },
  {
    version: "2.17.0",
    date: "2026-12-08",
    items: [
      "🏆 Classifica rifatta, più ordinata: il podio in alto con la tua posizione, poi chi sta in mezzo e in fondo i tre peggiori 💀🤡😬. Ognuno compare una volta sola.",
    ],
  },
  {
    version: "2.16.0",
    date: "2026-12-08",
    items: [
      "🚩 Puoi segnalare un post, un commento o una persona: il team lo controlla entro 24 ore e toglie quello che va contro le regole. Chi è segnalato non sa chi è stato.",
      "🚫 Puoi bloccare una persona dal suo profilo: non sarete più amici, non vedrà i tuoi post né il tuo profilo e non potrà commentare né chiederti l'amicizia. Le trovi in Modifica profilo → Persone bloccate.",
      "📜 Nuova pagina «Termini d'uso» con le regole del gioco: tolleranza zero per bullismo, insulti e contenuti offensivi.",
    ],
  },
  {
    version: "2.15.0",
    date: "2026-12-08",
    items: [
      "🗑️ Ora puoi eliminare il tuo account: Modifica profilo → Account → Elimina account, con la password per conferma. Spariscono subito il profilo, i tuoi post e quelli su di te, l'aura che hai dato e le amicizie.",
      "🔒 Nuova pagina «Privacy» con quali dati usiamo e perché: la trovi in Modifica profilo, in fondo alla pagina iniziale e nella registrazione.",
    ],
  },
  {
    version: "2.14.0",
    date: "2026-12-07",
    items: ["🔒 I profili ora sono privati per chi non è amico: vede foto, nome, aura e numeri, ma non i post né l'andamento dell'aura. Basta diventare amici per vedere tutto."],
  },
  {
    version: "2.13.0",
    date: "2026-12-07",
    items: ["📱 Lavori in corso per l'app di AuraTracker per iPhone e Android: il server ora accetta anche l'accesso dall'app. Sul sito non cambia niente."],
  },
  {
    version: "2.12.1",
    date: "2026-12-06",
    items: ["🔔 Notifiche più affidabili, soprattutto su Android: a ogni apertura l'app ricontrolla che il telefono sia ancora iscritto e, se il server l'aveva perso, lo riscrive da sola."],
  },
  {
    version: "2.12.0",
    date: "2026-12-06",
    items: ["⭐ Gli amici stretti non ci sono più: i post si pubblicano sempre per tutti gli amici delle persone del post. I post pubblicati come «amici stretti» sono stati eliminati, insieme all'aura che avevano portato."],
  },
  {
    version: "2.11.0",
    date: "2026-12-05",
    items: ["🪪 Ora puoi cambiare il tuo username: Modifica profilo → Account → Username. L'app controlla subito se è libero e per confermare chiede la password. Amici, post e aura restano tutti."],
  },
  {
    version: "2.10.6",
    date: "2026-12-05",
    items: ["🔑 Sull'iPhone i campi di testo (racconto, commenti, ricerche, bacheca…) non dovrebbero più proporre di inserire una password. Al login le password salvate funzionano come prima."],
  },
  {
    version: "2.10.5",
    date: "2026-12-04",
    items: [
      "🔗 «Condividi il link dell'app» manda sempre auratracker.it. Ora sta solo in Amici.",
      "⚙️ In «Modifica profilo», «Versione e novità» è l'ultima voce, subito prima di «Esci».",
    ],
  },
  {
    version: "2.10.4",
    date: "2026-12-04",
    items: ["🌐 Per Google e per i link condivisi l'indirizzo di AuraTracker è auratracker.it."],
  },
  {
    version: "2.10.3",
    date: "2026-12-04",
    items: ["🔎 AuraTracker si prepara a comparire su Google, e i link all'app condivisi su WhatsApp e Telegram hanno titolo, descrizione e icona."],
  },
  {
    version: "2.10.2",
    date: "2026-12-04",
    items: ["↩️ Tornando indietro da un post riparti dal punto del feed dove eri, anche se nel frattempo sono arrivati post nuovi o le foto si stanno ancora caricando."],
  },
  {
    version: "2.10.1",
    date: "2026-12-04",
    items: ["⭐ Nel profilo, le anteprime dei post «solo amici stretti» hanno un tondino con la stella in alto a destra."],
  },
  {
    version: "2.10.0",
    date: "2026-12-04",
    items: [
      "⭐ Amici stretti: in Amici → «Amici stretti» scegli le persone di cui ti fidi di più. La lista la vedi solo tu.",
      "🤫 Nel nuovo post tocca «Amici stretti» accanto a «Pubblica»: le persone del post lo vedono sempre, ma tra i loro amici solo i tuoi amici stretti possono vederlo e dare aura.",
    ],
  },
  {
    version: "2.9.0",
    date: "2026-12-04",
    items: ["📸 Ora puoi pubblicare anche solo una foto o un video, senza scrivere niente. Senza foto né video il racconto resta obbligatorio."],
  },
  {
    version: "2.8.1",
    date: "2026-12-04",
    items: ["🔔 Toccando la notifica di un post ora arrivi sempre al post giusto, al centro dello schermo: anche se è appena uscito o sta più in basso nel feed, e resta al suo posto mentre si caricano le foto."],
  },
  {
    version: "2.8.0",
    date: "2026-12-04",
    items: ["🛠️ Dietro le quinte: chi gestisce l'app ha una dashboard con statistiche, salute del sistema e la bacheca del team. Per tutti gli altri non cambia niente."],
  },
  {
    version: "2.7.0",
    date: "2026-12-04",
    items: ["🏠 Toccando la notifica di un post nuovo (anche quella sul telefono) ora arrivi nella Home, sul post, invece che nella sua pagina."],
  },
  {
    version: "2.6.0",
    date: "2026-12-04",
    items: ["🏷 Dietro le quinte: nella bacheca del team le attività hanno una priorità ed etichette, anche personalizzate, così chi lavora all'app sa cosa fare prima."],
  },
  {
    version: "2.5.0",
    date: "2026-12-04",
    items: ["🔎 In «Amici» ora trovi le persone anche per nome, non solo per @username. Con la @ davanti cerchi solo lo username."],
  },
  {
    version: "2.4.2",
    date: "2026-12-04",
    items: ["🤖 Dietro le quinte: i comandi nuovi del bot Telegram compaiono subito nell'elenco del «/», e il bot scrive solo nel gruppo del team."],
  },
  {
    version: "2.4.1",
    date: "2026-12-04",
    items: ["✅ Il pulsante per dare o togliere l'aura nel feed e nel post ora dice «Conferma»: prima diceva «Dai aura» anche quando la stavi togliendo."],
  },
  {
    version: "2.4.0",
    date: "2026-12-04",
    items: [
      "📈 Nuovo grafico «Aura nel tempo» nel profilo: una linea morbida invece dei gradini, un passo per ogni volta che l'aura cambia.",
      "🔍 Tocca la foto profilo di qualcuno per vederla grande.",
    ],
  },
  {
    version: "2.3.0",
    date: "2026-12-04",
    items: ["🗂 Dietro le quinte: il bot Telegram ha una bacheca per dividersi il lavoro nel team di sviluppo, con le attività da fare, in corso e fatte."],
  },
  {
    version: "2.2.0",
    date: "2026-12-04",
    items: ["🧹 Spariti i post di prima dell'azzeramento, quelli con l'aura senza il limite di ±1.000: non contavano più per l'aura di nessuno. Restano solo i post di questa stagione."],
  },
  {
    version: "2.1.1",
    date: "2026-12-04",
    items: ["🤖 Dietro le quinte: il bot di monitoraggio ora può scrivere in più chat Telegram insieme."],
  },
  {
    version: "2.1.0",
    date: "2026-12-03",
    items: [
      "👀 Un post ora lo vedono gli amici della persona di cui parla, non più gli amici di chi l'ha scritto. Se scrivi su Marco, lo vedono gli amici di Marco.",
      "✍️ La scheda «Scritti» c'è solo nel tuo profilo: nei profili degli altri vedi i post su di loro e la loro aura.",
      "🔕 Le notifiche di un post spariscono appena lo vedi scorrendo la Home (resta sullo schermo un secondo) o lo apri: non serve più aprirle dalla campanella. Sparisce anche la notifica sul telefono.",
    ],
  },
  {
    version: "2.0.0",
    date: "2026-12-03",
    items: [
      "🏆 Al posto dei gruppi c'è «Classifica»: tu e tutti i tuoi amici in ordine di aura, con il podio e l'andamento rispetto a 7 giorni fa. Non serve più creare un gruppo né invitare nessuno.",
      "🔗 I vecchi link dei gruppi e degli inviti portano alla nuova classifica. L'aura di nessuno cambia.",
      "🤝 «Persone che potresti conoscere» ora suggerisce solo gli amici dei tuoi amici.",
    ],
  },
  {
    version: "1.9.0",
    date: "2026-12-03",
    items: ["🩺 Dietro le quinte: il bot di monitoraggio avvisa subito se l'app ha un problema e controlla che tutto giri, così gli errori si sistemano prima che ve ne accorgiate."],
  },
  {
    version: "1.8.2",
    date: "2026-12-03",
    items: ["🎚️ Anche nel feed e nella pagina del post l'aura si dà come nel nuovo post: «Dai aura» o «Togli aura», poi una cifra pronta o scritta a mano."],
  },
  {
    version: "1.8.1",
    date: "2026-12-03",
    items: [
      "💬 Nel profilo, sotto l'aura, compare una frase che cambia a ogni visita: dalle leggende con più di 10.000 a chi è finito sottoterra sotto −10.000.",
      "⚙️ Niente più pulsante «Modifica profilo»: foto, nome e impostazioni restano dietro l'ingranaggio in alto.",
    ],
  },
  {
    version: "1.8.0",
    date: "2026-12-03",
    items: [
      "🤝 In Amici c'è «Persone che potresti conoscere»: gli amici dei tuoi amici, prima chi ne ha di più in comune, e chi è nei tuoi gruppi.",
      "👀 Per ognuno vedi perché te lo suggeriamo («In comune: Luca e Anna» o il gruppo). Con «Aggiungi» mandi la richiesta, con la × non te lo suggeriamo più su questo telefono.",
    ],
  },
  {
    version: "1.7.3",
    date: "2026-12-03",
    items: ["✍️ Nuovo post: la pagina riempie tutto lo schermo, il riquadro del racconto è più grande e «Pubblica» sta in fondo, sotto il pollice."],
  },
  {
    version: "1.7.2",
    date: "2026-12-03",
    items: [
      "🎚️ Nuovo post: scegliere l'aura è più semplice. Prima tocchi «Dai aura» o «Togli aura», poi una cifra pronta (10, 50, 100, 250, 500, 1.000); toccando il numero grande la scrivi a mano.",
      "📱 La pagina del nuovo post ora sta tutta in una schermata, senza scorrere.",
    ],
  },
  {
    version: "1.7.1",
    date: "2026-12-03",
    items: [
      "✍️ Nuovo post: tornano le foto grandi degli amici con l'aura sotto, e la foto o il video con il racconto stanno insieme in un'unica scheda. I titoli sono dentro le schede.",
      "👍 «Pubblica» ora è in basso, a portata di pollice.",
      "🖼️ La foto aperta a tutto schermo si chiude trascinandola verso il basso.",
    ],
  },
  {
    version: "1.7.0",
    date: "2026-12-03",
    items: [
      "👥 Un post può riguardare più persone: nel nuovo post tocca tutti gli amici che c'entrano (fino a 10), anche insieme a «Io».",
      "✨ L'aura che scegli va a ciascuno di loro. Gli altri danno aura solo a chi del post è loro amico; chi è nel post non ne dà.",
      "🖼️ Il post compare nel profilo di tutte le persone, e lo vedono gli amici di ognuna.",
    ],
  },
  {
    version: "1.6.8",
    date: "2026-12-03",
    items: ["✍️ Nuova pagina per creare i post, come nel tutorial: scegli su chi con le pastiglie, racconta cosa è successo, aggiungi una foto e poi decidi quanta aura dare."],
  },
  {
    version: "1.6.7",
    date: "2026-12-03",
    items: [
      "📐 Amici e Gruppi partono più in alto: il titolo sta nella barra accanto alla campanella, invece che in una riga sua sotto.",
      "📱 iPhone, app sulla schermata Home: un filo di spazio in più in alto, così la campanella resta nitida.",
    ],
  },
  {
    version: "1.6.6",
    date: "2026-12-03",
    items: ["📱 iPhone, app sulla schermata Home: logo e pulsanti in alto risalgono ancora un po', quasi dove stavano prima."],
  },
  {
    version: "1.6.5",
    date: "2026-12-03",
    items: ["📱 iPhone, app sulla schermata Home: in alto un po' meno spazio vuoto, logo e pulsanti risalgono leggermente e restano nitidi."],
  },
  {
    version: "1.6.4",
    date: "2026-12-03",
    items: ["📱 iPhone, app sulla schermata Home: logo, titoli e pulsanti partono un po' più in basso, fuori dalla fascia che iOS 26 sfoca sotto l'ora. Così restano sempre nitidi."],
  },
  {
    version: "1.6.3",
    date: "2026-12-03",
    items: ["📱 iPhone con iOS 26, app sulla schermata Home: il sistema non sfoca più il logo, i titoli e i pulsanti in alto. Se lo vedi ancora, chiudi l'app del tutto e riaprila."],
  },
  {
    version: "1.6.2",
    date: "2026-12-03",
    items: ["📱 Nell'app installata sulla schermata Home lo sfondo in alto è uniforme: niente più sfumatura che passa dietro il logo e i titoli."],
  },
  {
    version: "1.6.1",
    date: "2026-12-03",
    items: ["🤖 Il bot di monitoraggio ora dice chiaramente quando una chat non è autorizzata, invece di restare in silenzio."],
  },
  {
    version: "1.6.0",
    date: "2026-12-03",
    items: ["🤖 Dietro le quinte: un bot Telegram avvisa chi gestisce l'app dei nuovi iscritti e manda ogni mattina un riepilogo, così ci si accorge subito se qualcosa non va."],
  },
  {
    version: "1.5.2",
    date: "2026-12-03",
    items: ["✨ In alto su ogni pagina niente più alone sfocato su logo, titolo e pulsanti: la barra ora è nitida e copre bene quello che scorre sotto."],
  },
  {
    version: "1.5.1",
    date: "2026-12-03",
    items: ["🪟 La barra in alto copre bene quello che scorre sotto: su alcuni telefoni le scritte della pagina si sovrapponevano al titolo."],
  },
  {
    version: "1.5.0",
    date: "2026-12-03",
    items: [
      "🧭 Nuovo tutorial: in pochi passi spiega amici, post, aura, profilo, gruppi e notifiche, con esempi disegnati.",
      "👋 Si apre da solo la prima volta che entri dopo esserti registrato.",
      "⚙️ Puoi rivederlo quando vuoi da «Modifica profilo» → «Come funziona».",
    ],
  },
  {
    version: "1.4.8",
    date: "2026-12-03",
    items: ["🖼️ Nel profilo i post della griglia sono riquadri ben separati, con angoli e bordo: le foto vicine non sembrano più un'unica immagine."],
  },
  {
    version: "1.4.7",
    date: "2026-12-03",
    items: ["🧹 La Home ora è solo il feed: niente più riquadro scuro in alto. La tua aura la trovi nel profilo, il «+» e gli amici nella barra in basso."],
  },
  {
    version: "1.4.6",
    date: "2026-12-03",
    items: ["🖼️ Nel profilo i post sono in una griglia come su Instagram: tre riquadri per riga con la foto o l'inizio del testo e l'aura guadagnata o persa. Tocca un riquadro per aprire il post."],
  },
  {
    version: "1.4.5",
    date: "2026-12-03",
    items: ["📸 Su Android, nel nuovo post, scegli tu: «Foto» e «Video» aprono la fotocamera, «Galleria» le tue foto e i tuoi video (prima si apriva Google Foto)."],
  },
  {
    version: "1.4.4",
    date: "2026-12-03",
    items: ["🔤 I numeri dell'aura tornano al carattere di sempre, ma restano verdi o rossi anche nel profilo e nella Home."],
  },
  {
    version: "1.4.3",
    date: "2026-12-03",
    items: ["✨ Nuovo carattere per i numeri dell'aura: più pulito e moderno, al posto di quello da fumetto."],
  },
  {
    version: "1.4.2",
    date: "2026-12-03",
    items: [
      "💥 I numeri dell'aura hanno un nuovo carattere da fumetto.",
      "🟢🔴 Anche nel profilo e nella Home l'aura è verde se è positiva e rossa se è negativa (prima era bianca).",
    ],
  },
  {
    version: "1.4.1",
    date: "2026-12-03",
    items: ["📣 In Amici e in «Modifica profilo» puoi condividere il link dell'app con chi non è ancora su AuraTracker."],
  },
  {
    version: "1.4.0",
    date: "2026-12-03",
    items: [
      "🎯 Su ogni post ora puoi dare da −1.000 a +1.000 aura (prima ±10.000): ogni punto conta di più. L'aura già data resta com'era.",
      "👤 Profilo tutto nuovo, come in un social: foto, nome, aura e quanti post, amici e post scritti hai.",
      "🗂️ Nel profilo trovi i post su di te, quelli che hai scritto e la tua aura nel tempo con i record.",
      "⚙️ Foto, nome, impostazioni e «Esci» sono in «Modifica profilo» (l'ingranaggio in alto).",
    ],
  },
  {
    version: "1.3.5",
    date: "2026-12-03",
    items: ["📱 Aggiungendo l'app alla schermata Home il nome proposto ora è «AuraTracker»."],
  },
  {
    version: "1.3.4",
    date: "2026-12-03",
    items: [
      "🧈 Tirare giù per aggiornare ora è fluido: il feed segue il dito e torna su con un piccolo rimbalzo.",
      "🏠 Tocca «Home» quando sei già nella Home: torni in cima e vedi la rotellina mentre il feed si aggiorna.",
      "🌀 Le rotelline di caricamento girano più fluide.",
    ],
  },
  {
    version: "1.3.3",
    date: "2026-12-03",
    items: [
      "🔄 Per aggiornare il feed basta tirare giù di poco dalla cima.",
      "📌 La barra in basso resta ferma mentre tiri giù per aggiornare.",
    ],
  },
  {
    version: "1.3.2",
    date: "2026-12-03",
    items: [
      "🖼️ Foto e video si vedono interi, con le loro proporzioni: niente più riquadro che li taglia.",
      "👆 Nel feed tocca un punto qualsiasi del post per aprirlo (la foto si apre a tutto schermo, la foto profilo porta al profilo).",
      "⬆️ Ogni pagina si apre dall'inizio; tornando indietro ritrovi il feed dove l'avevi lasciato.",
    ],
  },
  {
    version: "1.3.1",
    date: "2026-12-03",
    items: [
      "📱 Su iPhone con iOS 26, la barra in basso non finisce più tagliata sotto il bordo dello schermo quando sei in cima alla pagina.",
      "📏 In Impostazioni → Info c'è «Misure dello schermo»: se qualcosa sembra fuori posto, mandaci quei numeri.",
    ],
  },
  {
    version: "1.3.0",
    date: "2026-12-03",
    items: [
      "👋 Chi apre il sito senza aver fatto l'accesso trova una pagina di benvenuto che spiega il gioco, con esempi di post e di classifica.",
      "✨ Sul telefono, in cima alla Home c'è il nome auratracker.",
    ],
  },
  {
    version: "1.2.1",
    date: "2026-12-03",
    items: ["🛠️ Quando tanti amici danno aura alla stessa persona nello stesso momento, ora il totale è sempre giusto subito (prima a volte serviva qualche minuto)."],
  },
  {
    version: "1.2.0",
    date: "2026-12-02",
    items: [
      "🔄 Nuova stagione: l'aura di tutti riparte da 0. Grafici, record e classifiche contano da qui.",
      "📦 I post di prima restano come ricordo, con il loro totale e chi ha dato quanto, ma non contano più e non si può più dare aura su di loro.",
      "🎯 Su ogni post ognuno può dare al massimo 10.000 aura (da −10.000 a +10.000).",
    ],
  },
  {
    version: "1.1.0",
    date: "2026-12-02",
    items: [
      "✨ Addio votazioni: sui post dei tuoi amici dai aura direttamente, e si somma (o si toglie) subito al loro totale.",
      "✏️ Una sola aggiunta a testa per post, che puoi cambiare o togliere quando vuoi. Il post resta sempre aperto.",
      "👀 Tutto visibile: sotto ogni post c'è chi ha dato quanta aura.",
      "🏠 Nella Home vedi quanti post recenti aspettano ancora la tua aura.",
      "🗂️ I post di prima della 1.0 con la votazione già chiusa restano come erano; i voti di quelli ancora aperti sono diventati aura.",
    ],
  },
  {
    version: "1.0.3",
    date: "2026-12-02",
    items: ["🏁 Quando hanno votato tutti, il risultato compare subito nel feed, senza aspettare qualche minuto."],
  },
  {
    version: "1.0.2",
    date: "2026-12-02",
    items: ["🏠 Tocca «Home» in basso per tornare in cima e ricaricare il feed."],
  },
  {
    version: "1.0.1",
    date: "2026-12-02",
    items: [
      "🗳️ Anche nei post nati nei vecchi gruppi e ancora aperti ora votano solo gli amici della persona (i voti già dati restano validi).",
      "🏁 Se hanno già votato tutti, la votazione si chiude da sola entro pochi minuti.",
    ],
  },
  {
    version: "1.0.0",
    date: "2026-12-02",
    items: [
      "🎉 È arrivata la versione 1.0, il più grande aggiornamento di sempre: AuraTracker diventa il social dell'aura tra amici!",
      "🏠 Nuova Home: un unico feed con tutti i post scritti dai tuoi amici o su di loro, dal più recente. Niente più post sparsi tra i gruppi.",
      "➕ Nuovo post riprogettato: in alto la fila dei tuoi amici (con la ricerca), poi l'aura, la foto o il video e cosa è successo. Puoi scrivere anche su di te.",
      "🗳️ Votano in segreto gli amici della persona interessata: chi lo era quando è nato il post. Media arrotondata, voti nascosti fino alla fine, 24 ore o finché votano tutti.",
      "✨ Un'aura sola per persona, che conta ovunque: i punti che avevi nei gruppi sono stati sommati, e lo storico è tutto lì.",
      "👤 Profilo nuovo per ogni persona: aura totale, grafico nel tempo, miglior guadagno, peggior perdita e i post che la riguardano.",
      "🏆 I gruppi diventano classifiche: podio, andamento della settimana, membri e inviti. Esci da un gruppo senza perdere l'aura.",
      "🔔 Notifiche più chiare: nuovo post su di te, nuovo post su un amico da votare, votazione chiusa.",
      "🧭 Barra in basso semplificata, uguale ovunque: Home · Amici · Gruppi · Profilo, più il «+».",
      "💾 Tutti i tuoi post, voti, commenti e reazioni sono stati portati nella nuova versione, e le votazioni aperte continuano come prima.",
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
