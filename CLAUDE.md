# AuraTracker: contesto per lavorare al progetto

Istruzioni per Claude Code (e per chi riprende il progetto su un altro computer).
Il README spiega installazione, deploy e regole del gioco nel dettaglio; qui c'è quello che serve per lavorarci senza rompere niente.

## Come lavorare

- **Rispondi sempre in italiano.** Anche l'interfaccia dell'app è tutta in italiano.
- **Design:** segui [STILE-AURA.md](STILE-AURA.md) (stile «Liquid Glass»: token in `src/client/styles/index.css`, classi `glass`, `glass-strong`, `glass-tint`, `hero-surface`). Viola del marchio `#6b4fd8`; aura positiva in verde, negativa in rosso.
- **Prove nel browser:** usa il plugin Chrome DevTools MCP, con telefono emulato (390×844×3, user agent iPhone). Server di sviluppo: `npx vite --port 5173 --strictPort --host 127.0.0.1`.
- **Prima di iniziare:** `git pull` (si lavora da più PC: senza, il push viene rifiutato). Mai `git reset --hard` o force push per risolvere: si fa `git pull --rebase` e si sistemano i conflitti (di solito `package.json` e `changelog.ts`: tieni le voci di tutti e dai alla tua la versione successiva).
- **A ogni rilascio aggiorna anche questo file** (vedi «Versioni»): la versione nel titolo «Le regole del gioco oggi» e le novità che chi riprende il lavoro deve conoscere.
- **Prima di dire che è finito:** `npm run build` (typecheck + lint + test + build) deve passare.
- **Prima di ogni commit chiedi sempre all'utente** se può procedere (regola dalla 1.7.1, su richiesta dell'utente): mostra cosa cambia e aspetta il sì, anche per i rilasci piccoli.
- **Alla fine di ogni cambiamento mostra uno screenshot** di quello che è cambiato (Chrome DevTools, telefono emulato; per le modifiche all'interfaccia anche in tema scuro se serve), insieme alla domanda sul commit. Se il cambiamento non si vede nel browser (worker, test, documentazione) dillo e spiega perché non c'è lo screenshot.
- **Pubblicare:** commit e push su `main`. Il deploy è automatico (Cloudflare Workers Builds): applica le migrazioni remote e poi pubblica il Worker. Non serve `npm run deploy`.
- **Mai** force push, mai creare un nuovo repository. Se il push fallisce per l'autenticazione GitHub, fermati e chiedi.
- Se serve un'azione dell'utente (login a Cloudflare, risorse nuove, segreti), fermati e scrivi il comando esatto da lanciare.

## Regole che non si toccano

- **Nessun segreto nel repository.** La chiave privata VAPID per le push sta nel secret del Worker `VAPID_PRIVATE_KEY` e, in locale, in `.dev.vars` (ignorato da git: va copiato a mano su ogni PC). `prompt-auratracker.md` resta fuori da git.
- **Migrazioni solo additive e retrocompatibili:** tabelle, colonne e indici nuovi, mai `DROP` o rinomine. Vengono applicate da sole a ogni deploy. Per cambiare il significato dei dati si aggiungono tabelle o colonne e si copia (vedi 0007, 0009, 0010).
- **Aura sempre esatta:** si scambia come stringa decimale (JSON e database) e i calcoli si fanno con `BigInt` (`src/shared/aura.ts`). `aura_sort REAL` serve solo agli indici; l'ordinamento vero si fa con `compareAura`.
- **Mai `dangerouslySetInnerHTML`.**

## Le regole del gioco oggi (versione 2.7.0)

- Social tra amici: amicizie con richiesta e accettazione. **Ricerca** (`GET /api/users/search`, in `routes/friends.ts`): dalla 2.5.0 per nome o username (richiesta dell'utente: «la ricerca per nome non funziona»; prima solo username). Trova chi ha lo username che inizia con il testo o una parola del nome che inizia così (`display_name LIKE 'q%'` o `'% q%'`); con la @ davanti solo lo username. Ordine: username esatto, username che inizia così, amici, poi gli altri. Al massimo 20.
- **Amici suggeriti** (dalla 1.8.0): `GET /api/friends/suggestions` (in `routes/friends.ts`, prima delle rotte con `:userId`) restituisce al massimo 10 `FriendSuggestion`.
  - Candidati: amici dei tuoi amici (dalla 2.0.0 non più chi è nei tuoi gruppi). Ordine: amici in comune (`mutualCount`), poi nome. Esclusi te e chiunque abbia una riga in `friendships` con te (amici e richieste in sospeso, che hanno già i loro elenchi).
  - Ognuno ha fino a 3 `mutualFriends`: «In comune: Luca, Anna e altri 2». (`groupName` c'era nella 1.8.x ed è stato tolto.)
  - Nel client: sezione «Persone che potresti conoscere» in `FriendsPage` (`Suggestions`), tra le richieste ricevute e «I tuoi amici», quando non si cerca; 5 e poi «Mostra altri». «Aggiungi» manda la richiesta (la persona sparisce perché `friendKeys.suggestions` sta sotto `friendKeys.all`). La × nasconde il suggerimento solo su quel dispositivo (localStorage `aura:suggerimenti-nascosti`, al massimo 200 id): niente migrazione. Nessuna migrazione nuova in questa versione.
- **Home:** solo il feed dei post su un amico, su di te o scritti da te, dal più recente (dalla 2.1.0 non più quelli scritti da un amico su chi non conosci). Dalla 1.4.7 niente riquadro scuro in alto (aura, «post che aspettano la tua aura», scorciatoie): ripeteva il profilo e la barra in basso. `GET /api/me/summary` e `useMeSummary` restano, ma la Home non li usa più.
- **Post** (`+` → `/nuovo`): scegli uno o più amici e/o «Io», scrivi cosa è successo, foto o video facoltativi, scegli l'aura. I post non appartengono ai gruppi.
  - `NewPostPage` (dalla 1.7.1; la 1.6.9 con questa impaginazione non è mai uscita): in alto la scheda «Chi e quanta aura» con le foto grandi degli amici (56px dalla 1.7.2, prima 68px; si accendono e spengono a ogni tocco, `role="checkbox"`, più persone dalla 1.7.0; quelle scelte con l'anello viola e la spunta; ricerca sopra con più di 6 persone) e sotto la scelta dell'aura (`AuraPicker`, vedi sotto); poi una scheda unica «Cosa è successo?», nello stile del tutorial (`card`: `rounded-3xl`, ombra leggera), con prima la riga «Aggiungi una foto o un video» e sotto il racconto in un riquadro grigio (contatore dentro, testo di esempio «Cosa ha fatto <nome>?» o «Cosa hanno fatto …?»). I titoli («Su chi?» e «Quanta aura?») stanno dentro la prima scheda, piccoli e grigi, come nel tutorial; dalla 1.7.2 niente nome nel titolo dell'aura e niente titolo «Cosa è successo?» sulla seconda scheda (basta il testo di esempio del racconto). «Pubblica» è in basso, largo quanto la pagina e attaccato al fondo dello schermo (`sticky bottom-0`, sopra una sfumatura del colore di fondo), non più in alto a destra. Su Android la riga ha tre riquadri (fotocamera, videocamera, galleria). Nella 1.6.8 c'erano le pastiglie piccole del tutorial al posto delle foto grandi: non sono piaciute.
  - **Scelta dell'aura** (`src/client/components/AuraPicker.tsx`, dalla 1.7.2, al posto di `VoteInput big`, che non era intuitivo): due pulsanti con le parole «Dai aura» (verde) e «Togli aura» (rossa), sotto il numero grande, che è un campo (toccandolo si scrive a mano, anche `1k`; un «-» all'inizio sceglie «Togli»), sotto solo l'eventuale errore (niente «Dai a <nome>») e sei cifre pronte 10, 50, 100, 250, 500, 1.000. Il calcolo è `evaluate`, nello stesso file. Dalla 1.8.2 `AuraPicker` (con `initial` = l'aggiunta già data) è usato anche per dare o cambiare l'aura nel feed e nella pagina del post (`GiveForm` in `PostCard.tsx`; dalla 2.4.1 il pulsante di invio dice sempre «Conferma», prima «Dai aura» anche togliendo, o «Aggiorna»); `VoteInput.tsx`, il vecchio selettore con +/− e otto cifre, è stato cancellato.
  - **Tutto in una schermata** (dalla 1.7.2): su un telefono da 390×844 il contenuto occupa circa 720px, senza scorrere (margine per `--top-clear` e la zona sicura dell'iPhone). Dalla 1.7.3 la pagina riempie lo schermo: `Page`, il `form`, la seconda scheda e il riquadro del racconto sono `flex flex-1 flex-col` (il genitore in `Layout` è già `flex min-h-dvh flex-col`), così il racconto si allunga e «Pubblica» sta in fondo allo schermo; nella 1.7.2 stava subito sotto le schede e sembrava troppo in alto. Per questo non c'è più la frase di spiegazione sotto la prima scheda, il racconto parte da 2 righe e `Page` ha `pb-0!` (il fondo lo fa «Pubblica»). Se aggiungi qualcosa, ricontrolla che stia ancora tutto.
- **Post su più persone** (dalla 1.7.0, migrazione 0011): fino a 10 (`LIMITS.postPeopleMax`); `POST /api/posts` accetta `targetUserIds` (e ancora `targetUserId` per le app vecchie).
  - La prima persona resta in `feed_posts.target_user_id`; le altre in `feed_post_people` (posizione 1, 2…). I post con una persona sola non hanno righe lì e seguono esattamente il percorso di prima.
  - Chi è nel post non dà aura (nemmeno alle altre persone; se c'è l'autore, l'autore non ne dà). Dà aura chi è amico di almeno una persona; la sua aggiunta (una sola, `feed_votes`) arriva a ciascuna persona di cui è amico **al momento in cui la dà o la cambia**. Toglierla la toglie a tutti.
  - Quanto deve arrivare e quanto è arrivato a ciascuna: `feed_vote_shares` (`value`/`applied` per persona). In questi post `feed_votes.applied` è sempre uguale a `value`, così il vecchio percorso non somma nulla.
  - Nel `Post` ci sono `people` (tutte, la prima uguale a `target`) e `recipientIds` (a chi va la tua aura). `auraTotal` è la somma delle aggiunte sul post: una persona di cui non tutti sono amici può averne ricevuta meno.
  - SQL: `personSql(param)` («è una delle persone») e `FRIEND_OF_A_PERSON_SQL` in `services/posts.ts`; li usano visibilità, feed `?user=`/`?author=`, numeri del profilo, «post che aspettano la tua aura» e Telegram. Eliminare il post ricalcola l'aura e lo storico di ogni persona.
  - Notifiche: `post_about_you` a ogni persona, `vote_needed` agli amici di almeno una; `othersCount` (e `others` nelle push) per scrivere «Marco e altre 2 persone» (`src/shared/people.ts`).
- **Aura diretta, niente votazioni:**
  - danno aura gli amici di adesso della persona, mai la persona stessa (con più persone vedi sopra);
  - una sola aggiunta a testa per post (riga in `feed_votes`), che si può cambiare o togliere;
  - ogni modifica sposta subito `users.aura` della differenza;
  - l'aura scelta dall'autore è la sua aggiunta; sui post su di sé l'autore non ne dà;
  - limite: da −1.000 a +1.000 (`VOTE_LIMIT`, dalla 1.4.0; prima ±10.000). Le aggiunte già salvate oltre il limite restano valide; chi le cambia deve stare nel limite nuovo;
  - tutto è visibile (`GET /api/posts/:id/aura`), i post restano aperti per sempre.
- **Stagioni:** con la migrazione 0010 tutti sono ripartiti da 0. I post precedenti hanno `archived_at` e non contano più. **Dalla 2.2.0 non si vedono più** (richiesta dell'utente: «rimuovi i post precedenti al limite di −1k 1k»): `VISIBLE_SQL` comincia con `p.archived_at IS NULL`, quindi spariscono da feed, profili, pagina del post (404), foto, numeri; le loro notifiche non si elencano né contano. Non sono cancellati dal database (migrazioni solo additive, rollback). Il codice del client per i post archiviati (`post.archived`) resta ma non serve più. Storico, record e andamento delle classifiche considerano solo i movimenti da `MAX(aura_seasons.started_at)` (`services/season.ts`).
- **Post di prima della 1.0** con `status = 'closed'` o `'invalid'`: vecchie votazioni a media; sono tutti archiviati dalla 0010, quindi dalla 2.2.0 non si vedono più.
- **Profilo social** (dalla 1.4.0): `/profilo` è il tuo profilo, `/u/:id` quello degli altri (il tuo id rimanda a `/profilo`).
  - Nel riquadro scuro: foto, nome, @username, aura e i numeri: post su di lui, amici e, solo nel tuo profilo, post scritti su altri. Toccare «post» o «scritti» apre la scheda corrispondente; «amici» sul tuo profilo porta ad `/amici`.
  - Sotto, tre schede (`?vista=` nell'indirizzo, così indietro le ritrova): «Su …» (`/api/feed?user=`), «Scritti» (`/api/feed?author=`, esclusi i post su di sé) e «Aura» (grafico e record).
  - **«Scritti» solo nel proprio profilo** (dalla 2.1.0): nei profili degli altri niente scheda né numero (riquadro a due colonne; `?vista=scritti` mostra «Su …»). Il worker risponde con un elenco vuoto a `?author=` di un altro e `postsWrittenCount` vale 0 per gli altri.
  - I post delle schede «Su …» e «Scritti» sono una griglia come su Instagram (`PostGrid`, dalla 1.4.6): tre riquadri quadrati per riga, separati (`gap-1.5`, angoli `rounded-xl` e bordo `ring-line` sopra la foto, dalla 1.4.8: attaccati sembravano una foto sola). Foto e video riempiono il riquadro con `object-cover` (solo qui: nel feed e nel post tengono le proporzioni); i post senza media mostrano «da …»/«su …» e l'inizio del testo. In basso a sinistra la pastiglia verde/rossa con l'aura del post (`formatCompact`, testo semplice: `AuraNumber` è un pulsante e non può stare dentro il link). Un tocco apre `/p/:id`.
  - **Foto profilo grande** (dalla 2.4.0): nel riquadro scuro, se la persona ha una foto, toccarla la apre in `MediaViewer` (come le foto dei post). Senza foto l'iniziale non è un pulsante.
  - **Grafico «Aura nel tempo»** (`AuraChart`, dalla 2.4.0, richiesta dell'utente: il grafico a gradini «esteticamente brutto»): linea morbida (spline monotona, `smoothPath`), un punto per movimento a distanza uguale (in base al tempo i movimenti vicini facevano gradini minuscoli), area sfumata fino allo zero, riga tratteggiata sullo zero, pallino sul valore di adesso. Larghezza misurata con `ResizeObserver`, così cerchi e testo non si deformano. Sotto: «N movimenti» e max/min.
  - Foto, nome, impostazioni e «Esci» stanno in `/profilo/modifica` (`ProfileSettingsPage`), che si apre dall'ingranaggio in alto. Dalla 1.8.1 nel riquadro scuro non c'è più il pulsante «Modifica profilo» (portava nello stesso posto).
  - **Frase sotto l'aura** (dalla 1.8.1, `src/shared/auraPhrases.ts`): sette fasce (≥10.000, ≥1.000, ≥1, 0, fino a −999, fino a −9.999, sotto), 6–8 frasi ciascuna, scritte senza «tu» né «lui/lei» perché compaiono anche sul profilo degli altri. Ne esce una a caso a ogni apertura del profilo (`useMemo` su `p.aura` in `ProfileHero`). Test in `test/aura-phrases.test.ts`.
  - Conteggi (`friendsCount`, `postsAboutCount`, `postsWrittenCount` in `GET /api/users/:id/profile`): i post contano solo quelli che chi guarda può vedere (`VISIBLE_SQL`), come gli elenchi.
- **Classifica tra amici** (dalla 2.0.0, al posto dei gruppi): `/classifica` (`LeaderboardPage`, voce «Classifica» con il trofeo nella barra in basso) mostra te e tutti i tuoi amici per aura totale, con il podio e l'andamento rispetto a 7 giorni fa. API `GET /api/leaderboard` (`friendsLeaderboard` in `routes/stats.ts`; ordinamento e posizioni di 7 giorni fa in `rank()`, condiviso con la vecchia classifica dei gruppi). Per «7 giorni fa» contano solo gli amici di allora (`friendships.accepted_at`, per te `users.created_at`): gli altri sono «Nuovo».
- **Gruppi tolti dall'app** (dalla 2.0.0): niente più pagine, voce nella barra né `api/groups.ts` nel client. I vecchi indirizzi (`/gruppi/*`, `/g/*`, `/unisciti`, `/join/:code`) portano a `/classifica`; quelli di post e membri (`/g/:id/p/:postId`, `/g/:id/m/:userId`) restano rimandi a post e profili. Nel worker le rotte `/api/groups` e `/api/invites` restano (app vecchie ancora aperte, rollback) e le tabelle `groups`/`group_members` restano intatte, come tutte le tabelle vecchie. Il comando `/gruppi` del bot Telegram resta per chi amministra.
- **Notifiche lette vedendo il post** (dalla 2.1.0): un post rimasto sullo schermo nel feed per 1 s (metà della scheda, o metà dello schermo se è più alta; `usePostSeenOnScreen` in `PostCard`) o aperto (`PostPage`) segna lette le sue notifiche: `POST /api/notifications/read` con `postIds` (in `api/notifications.ts`, `useMarkPostSeen` li raccoglie e li manda insieme, una volta per visita). Chiude anche le notifiche di sistema di quel post (`getNotifications({ tag: postId })`: le push hanno come tag l'id del post). Le richieste di amicizia restano da aprire.
- **Notifiche di un post nuovo aprono la Home** (dalla 2.7.0, richiesta dell'utente: «mi porti sulla home, non nella scheda dettaglio»): sia nella pagina Notifiche sia nelle push (`pushContent` in `services/push.ts`) l'indirizzo è `/?post=<id>`. La Home (`HomePage`), quando il feed è caricato, scorre fino alla scheda (`id="post-<id>"`, `scrollIntoView` al centro), la evidenzia per 1,6 s con un anello viola e toglie il parametro. Se il post non è tra quelli caricati resta in cima. Le amicizie aprono ancora Amici o il profilo.
- **Landing per gli ospiti** (dalla 1.3.0): chi apre `/` senza sessione vede `LandingPage` invece del rimando a `/login`. L'indirizzo resta `/`; chi ha la sessione vede la Home come prima.

## Architettura

Un solo Cloudflare Worker serve sia l'API (Hono, `basePath /api`) sia la SPA React.

| Parte | Dove |
|---|---|
| Worker, rotte | `src/worker/index.ts`, `src/worker/routes/*` (feed e post in `posts.ts`, commenti e reazioni in `social.ts`, classifiche e profili in `stats.ts`) |
| Servizi | `src/worker/services/*`: `contributions.ts` (aggiunte di aura), `posts.ts` (visibilità, serializzazione), `friends.ts`, `notifications.ts`, `push.ts`, `season.ts`, `uploads.ts` |
| Condiviso client/server | `src/shared/` (aura BigInt, schemi Zod, tipi) |
| Client | `src/client/` (React, React Router, TanStack Query, Tailwind); API in `src/client/api/`, pagine in `src/client/pages/` |
| Database | D1 `auratracker-db`, migrazioni in `migrations/` (0001…0014) |
| File | R2 `auratracker-media` (foto, video, avatar), serviti da `/api/files/*` con controllo di visibilità |
| Cron | ogni 5 minuti: somma le aggiunte rimaste indietro, pulisce sessioni e upload orfani, invia le push; alle 7:00 UTC il riepilogo del bot Telegram |

### Tabelle principali (modello attuale)

- `users` (con `aura` e `aura_sort`) e `friendships` (coppia con `user_a < user_b`).
- `feed_posts`, `feed_votes` (le aggiunte; `applied` = quanto è già sommato all'aura), `feed_comments`, `feed_reactions`.
- `feed_post_people` (le persone oltre la prima) e `feed_vote_shares` (le aggiunte divise per persona), dalla 1.7.0.
- `aura_events`: storico con più movimenti per post. `aura_ledger` è il vecchio storico, non più usato.
- `user_notifications` (tipi: `post_about_you`, `vote_needed` = «dai la tua aura», `vote_closed` = vecchio, `friend_request`, `friend_accepted`).
- `groups` e `group_members`: non più usati dall'app dalla 2.0.0 (restano per il rollback e per le rotte `/api/groups`).
- Tabelle vecchie del modello a gruppi (`posts`, `votes`, `aura_history`, `notifications`…): restano intatte per il rollback, il codice non le usa.

### Meccanismi da conoscere

- **Guardie nei batch:** `INSERT INTO batch_guard (ok) SELECT NULL WHERE NOT (cond)` viola il NOT NULL e annulla l'intero `db.batch()` (che è una transazione). Si usa per il compare-and-set dell'aura e delle aggiunte; in caso di guardia fallita si rilegge e si riprova.
- **`applyContribution`:** somma `value − applied` all'aura e scrive l'evento, una volta sola anche con richieste in parallelo. Un'aggiunta portata a "0" viene cancellata. Fa lo stesso per le righe di `feed_vote_shares` (post con più persone), tutte in un batch con una guardia per riga; il cron riprende anche quelle rimaste indietro.
- **Landing e accesso** (`RequireAuth` in `src/client/components/Layout.tsx`):
  - senza sessione su `/` mostra `src/client/pages/LandingPage.tsx`;
  - dall'app installata (`display-mode: standalone`) va invece dritta a `/login`;
  - sulle altre rotte resta il rimando a `/login?next=…`.

  La landing usa solo dati finti scritti nel file (persone, post e classifica di esempio, con aggiunte entro ±1.000), non chiama l'API e ha un solo `hero-surface` e un solo `glass-tint` («Crea il tuo account»). Se cambiano le regole del gioco (limite, stagioni…), aggiorna anche i suoi testi.
- **Tutorial** (dalla 1.5.0): `src/client/components/Tutorial.tsx` (schede e illustrazioni) e `src/client/lib/tutorial.ts` (flag ed evento).
  - Si apre da solo dopo la registrazione: `useRegister` chiama `markTutorialPending(user.id)` (localStorage `aura:tutorial:da-vedere:<id>`, quindi solo sul dispositivo dove ci si è registrati) e segna come già visto l'annuncio della Home (`markAnnouncementSeen`). Il flag si cancella alla chiusura (×, «Salta», «Inizia» o Esc).
  - `TutorialHost` è montato una volta in `RequireAuth` (`Layout.tsx`); `openTutorial()` lo riapre con l'evento `aura:tutorial`: lo usano «Modifica profilo» → «Come funziona» e il pulsante dell'annuncio 1.5.
  - Sette schede; avanti/indietro con i pulsanti, i pallini, le frecce o scorrendo col dito.
  - Le «immagini» sono piccole schermate finte disegnate con i componenti dell'app (persone di esempio come nella landing): niente file da scaricare, giuste col tema scuro. Come per la landing, se cambiano le regole del gioco (limite, schede, nomi delle sezioni) aggiorna anche i testi del tutorial.
- **Bot Telegram di monitoraggio** (dalla 1.6.0): `src/worker/services/telegram.ts`, istruzioni nel README («Bot Telegram di monitoraggio»).
  - Segreti facoltativi `TELEGRAM_BOT_TOKEN`, `TELEGRAM_CHAT_ID`, `TELEGRAM_WEBHOOK_SECRET`: senza token e chat il bot è spento (nei test non c'è il token, quindi niente chiamate a Telegram).
  - Webhook `POST /api/telegram/webhook`, prima di `requireAuth`: senza l'header `x-telegram-bot-api-secret-token` giusto risponde 404.
  - Quali chat (dalla 2.4.2, richiesta dell'utente: «lascia solo l'ultima aggiunta»): `adminChatIds()` usa `TELEGRAM_CHAT_IDS` in `vars` di `wrangler.jsonc` (oggi solo il gruppo `-5507165025`) e, se è vuota, il segreto `TELEGRAM_CHAT_ID` (anche con più id separati da virgola). Il segreto è ancora salvato su Cloudflare ma non conta: l'utente non usa il terminale, quindi le chat si cambiano con un commit. Gli id non sono segreti. Gli avvisi vanno a tutte, i comandi funzionano da tutte; da una chat non autorizzata il bot dice di aggiungere il numero a `TELEGRAM_CHAT_IDS`. Nella 2.1.1–2.4.1 c'era `TELEGRAM_EXTRA_CHAT_IDS`, che si sommava al segreto. Nei test `vitest.config.ts` azzera `TELEGRAM_CHAT_IDS`.
  - **Bacheca del team** (dalla 2.3.0, migrazione 0013, `src/worker/services/kanban.ts`, test in `test/kanban.test.ts`): tabella `kanban_tasks` con `status` `todo`/`doing`/`done`, `assignee_name` (nome Telegram, oppure il testo di `/assegna`), `done_at` e `deleted_at` (`/elimina` non cancella la riga). Una bacheca sola per tutte le chat autorizzate; il team non deve essere iscritto all'app.
    - Comandi `/bacheca` (anche `/kanban`), `/nuovo testo` (max 200 caratteri), `/prendo n`, `/fatto n`, `/lascio n`, `/assegna n nome`, `/elimina n`; `/a<n>` (le righe della bacheca sono toccabili) mostra la scheda. Le finite restano sulla bacheca 7 giorni (`DONE_VISIBLE_FOR`). «Fatto» su un'attività senza nome le dà il nome di chi la chiude.
    - Pulsanti sotto ogni scheda (`callback_data` `k:<take|done|drop|reopen>:<id>`): `handleBotUpdate` restituisce un `BotAction`; per i pulsanti il webhook aggiorna la scheda con `editMessageText` e risponde con `answerCallbackQuery`. `handleUpdate` resta e restituisce solo il testo (lo usano i test vecchi).
    - Il webhook deve ricevere anche `callback_query`: `ensureBotSetup` (in `waitUntil` a ogni chiamata del webhook; `ensureWebhook` nella 2.3.0) rifà `setWebhook` con `WEBHOOK_UPDATES` una volta sola, ricordandolo in `monitor_state` (`webhook_updates`). Dalla 2.4.2 fa lo stesso con l'elenco del «/» (`setMyCommands` quando cambia `BOT_COMMANDS`, chiave `bot_commands`): nella 2.3.0 l'elenco si aggiornava solo con `/aiuto` e col riepilogo, e i comandi della bacheca non comparivano. Se cambi `WEBHOOK_UPDATES` o `BOT_COMMANDS` basta il deploy e un messaggio qualsiasi al bot; anche `scripts/telegram-webhook.mjs` va tenuto allineato. Telegram tiene in memoria l'elenco: a volte bisogna chiudere e riaprire la chat.
    - **Priorità ed etichette** (dalla 2.6.0, migrazione 0014): `kanban_tasks.priority` 0 urgente, 1 alta, 2 normale (predefinita), 3 bassa (`PRIORITIES`, `parsePriority`); `kanban_labels` (nome di una parola, minuscolo, unico tra le non eliminate; quattro pronte: bug, funzione, design, idea; massimo 30) e `kanban_task_labels`. Eliminare un'etichetta scrive `deleted_at`.
      - `/nuovo testo #etichetta !priorità` (le etichette che non esistono non si creano: il bot lo dice), `/priorita n livello` (anche `/priorità`; senza livello i pulsanti), `/etichetta n nome…` (accende/spegne), `/etichette` (elenco), `/etichette nuova nome [emoji]`, `/etichette elimina nome`. `/bacheca #bug` o `/bacheca urgente` filtrano.
      - Sulla scheda una riga in più: ⚡ Priorità (`k:prio:<id>`, poi `k:p<0-3>:<id>`) e 🏷 Etichette (`k:lab:<id>`, poi `k:l<labelId>:<id>`, che resta nel menu per sceglierne più di una), `k:back:<id>` torna alla scheda. Le schede si costruiscono con `cardFor` (legge le etichette).
      - Sulla bacheca ogni colonna è ordinata per priorità; la normale non mostra il pallino.
    - Il riepilogo del mattino aggiunge «Bacheca: n da fare, n in corso» (`boardSummaryLine`), dalla 2.6.0 con le urgenti. Nell'aiuto i comandi della bacheca stanno in una sezione loro (`KANBAN_COMMANDS`).
  - Comandi solo dalle chat autorizzate; dalle altre `/id` e, per ogni altro comando, «chat non autorizzata» con il numero da salvare (dalla 1.6.1: prima taceva e non si capiva il problema). Con il token la risposta parte con `sendMessage` (errori nei log), altrimenti nel corpo della risposta. L'elenco sta solo in `BOT_COMMANDS`: `scripts/telegram-webhook.mjs` (che imposta il webhook) lo legge dal file, e dalla 1.9.0 il bot lo manda a Telegram da solo (`syncCommands`, a ogni `/aiuto` e riepilogo). Per un comando nuovo basta aggiungerlo lì e allo `switch` di `handleUpdate` (un test controlla che ogni comando dell'elenco abbia risposta).
  - Avvisi: nuova registrazione (`notifyNewUser` in `waitUntil` da `/auth/register`) e riepilogo del mattino dal secondo cron `0 7 * * *` (`DAILY_SUMMARY_CRON`; `scheduled` lo distingue con `controller.cron`). I testi scritti dagli utenti passano da `escapeHtml` (`parse_mode: HTML`).
  - Dalla 1.9.0 (migrazione 0012): `monitor_errors` (errori non gestiti, tenuti 30 giorni) e `monitor_state` (`cron_last_run`, `error_alert_at`).
    - `handleError` (500) e i due cron chiamano `recordError`: salva l'errore e avvisa, al massimo una volta ogni 10 minuti (compare-and-set su `error_alert_at`). Non lancia mai.
    - Il cron delle 5 scrive `cron_last_run` alla fine (`markCronRun`): `/salute` e il riepilogo segnalano un cron fermo da più di 15 minuti, aggiunte non sommate, push ferme, foto orfane ed errori.
    - Comandi nuovi: `/settimana` (giorni a mezzanotte di Roma, `romeMidnight`), `/salute`, `/errori`, `/cerca`, `/attivi`, `/soli` (iscritti senza amici), `/gruppi`. Traguardi di iscritti (`isMilestone`) nell'avviso del nuovo utente.
- **Titolo di Amici e Classifica nella barra** (dalla 1.6.7; «Classifica» al posto di «Gruppi» dalla 2.0.0): con `TopBar large` senza `left`, `back` né `subtitle` il titolo grande sta nella riga della barra, a sinistra, accanto alla campanella (`titleInBar` in `ui.tsx`), e resta fisso scorrendo. Prima stava in una riga sua sotto una barra vuota con la sola campanella, e la pagina partiva troppo in basso. La Home (con `Wordmark` a sinistra) tiene il titolo grande sotto la barra.
- **Nome dell'app nella Home:** `Wordmark` nello slot `left` della `TopBar`, solo sul telefono (`lg:hidden`). Sul computer il nome sta già nella barra laterale, e la guida vuole ogni informazione in un posto solo. Sul telefono la Home nasconde il titolo piccolo della barra (`smallTitleClassName="max-lg:invisible max-lg:w-0"`), che altrimenti finirebbe attaccato al nome.
- **Correzione per iOS 26** (`src/client/lib/viewport.ts`, dalla 1.3.1): nelle app installate con la status bar `default`, iOS 26 calcola la pagina più alta della parte visibile (bug WebKit 316008), e la capsula in basso finiva tagliata quando si era in cima alla pagina.
  - `startViewportFix()` (in `main.tsx`) scrive in `--vv-fix` su `<html>` di quanto `visualViewport` finisce sopra `innerHeight`; `--tabbar-bottom` lo aggiunge.
  - Con la tastiera aperta (differenza oltre 150px) non corregge. Dove non c'è il bug vale 0.
  - Durante un rimbalzo (`visualViewport.offsetTop < 0` o `scrollY < 0`) tiene il valore di prima: altrimenti la barra saliva mentre si tirava giù per aggiornare (1.3.3). Per lo stesso motivo `html` ha `overscroll-behavior-y: none`.
  - In Impostazioni → Info, «Misure dello schermo» mostra i valori dal vivo: è la prima cosa da chiedere se la barra è ancora fuori posto. Non è verificata su un iPhone vero.
  - Non passare a `black-translucent` per risolvere: le scritte della status bar diventerebbero sempre bianche, e varrebbe solo per chi reinstalla l'app.
- **Foto a tutto schermo** (`MediaViewer`): si chiude con la X, toccando lo sfondo, con Esc o trascinandola verso il basso (dalla 1.7.1, oltre 90px, `CLOSE_DRAG`; sotto torna al suo posto con la molla). Con due dita o con la pagina ingrandita il trascinamento non conta. I video non passano da qui: usano lo schermo intero del sistema (su iPhone si chiude già trascinando in basso).
- **Foto e video dei post** (`PostMedia`, dalla 1.3.2): niente riquadro fisso né `object-cover`. Tengono le loro proporzioni: larghi al massimo quanto la scheda, alti al massimo `min(75dvh, 40rem)`, centrati se stretti. Vale per il feed e per la pagina del post.
- **Scheda del post nel feed** (`PostCard`): un tocco in qualsiasi punto apre il post (`onClick` sull'`article`). Non lo aprono i tocchi su link, pulsanti, campi, video e moduli (`KEEPS_TAP`): quindi la foto (apre `MediaViewer`), la foto profilo, le reazioni e «Dai aura» funzionano come prima. Non lo apre nemmeno un tocco che finisce di selezionare del testo. Nella scheda i nomi non sono link (`PostHeader linkNames={false}`): toccarli apre il post.
- **Scroll tra le pagine:** `ScrollRestoration` di React Router nella radice del router (`Root` in `src/client/router.tsx`). Ogni pagina nuova si apre in cima; con indietro/avanti si torna al punto di prima (il feed non perde il segno).
- **Tira giù per aggiornare** (`src/client/lib/usePullToRefresh.ts`, solo nella Home):
  - l'indicatore segue il dito a 0,75 e aggiorna da 56px (`PULL_THRESHOLD`), quindi bastano circa 75px di trascinamento;
  - il contenuto della Home scende con `transform: translateY` (mai cambiando un'altezza, che ricalcolerebbe la pagina a ogni fotogramma), aggiornato al massimo una volta per fotogramma (`requestAnimationFrame`);
  - mentre il dito tira niente transizione; al rilascio la molla (`ease-spring`) e, se aggiorna, il contenuto resta a 48px con la rotellina, visibile almeno 0,6 s;
  - `refresh()` fa la stessa animazione senza trascinare: il tocco su «Home» quando sei già nella Home manda l'evento `HOME_REFRESH_EVENT`, che la Home ascolta (da un'altra pagina invece porta alla Home e invalida il feed).
- **Barra in alto** (`TopBar`, `.edge-top` in `index.css`): quando si scorre (`data-scrolled`) dietro compare una tinta piena (`--edge-tint` = `--wall-base`) per tutta l'altezza della barra, che sfuma solo nei 1,5rem sotto (`calc(100% - 1.5rem)`). **Niente `backdrop-filter` in alto** (dalla 1.5.2; nell'app installata la barra è anche sempre piena, vedi sotto): su iPhone la sfocatura veniva disegnata anche a opacità 0 e lasciava un alone sfocato su logo, titolo e pulsanti. Da ferma è `visibility: hidden`, non solo trasparente. Non tornare alle percentuali (1.5.1): con la status bar alta le scritte si sovrapponevano. La barra in basso (`.edge-bottom`) la sfocatura ce l'ha ancora.
- **Sfocatura di iOS 26 in alto nell'app installata** (dalla 1.6.3): nelle app sulla schermata Home iOS 26 disegna da solo una sfocatura «Liquid Glass» sopra la striscia dell'ora e per circa 40pt sotto, anche da fermi: sfocava logo, titoli e pulsanti. Non è nostra e nessun CSS la spegne.
  - WebKit la salta se, sondando il centro del bordo alto (4–8px dentro), risale a un contenitore `fixed`/`sticky` largo almeno il 90% con un `background-color` pieno, senza `backdrop-filter` né maschere: allora estende quel colore sotto la striscia.
  - Per questo in `display-mode: standalone` la `TopBar` (`.edge-top`) ha sempre `background-color: var(--wall-base)`, niente `::before`; scorrendo compare solo una riga sottile (`box-shadow`). Non rimettere sfocature, maschere o trasparenze sulla barra in alto nell'app installata.
  - Pagine senza `TopBar` (accesso, errori): `.ios-top-edge` in `index.html`, striscia fissa piena da 12px, mostrata solo con `body:not(:has(header.edge-top))`. Dove c'è la barra resta nascosta: `#root` è `isolate`, quindi un fixed nel body con z-index starebbe sopra tutta l'app e coprirebbe la campanella.
  - Chrome non disegna questa sfocatura: si verifica solo su un iPhone vero, con l'app chiusa del tutto e riaperta (a volte va rimessa sulla Home). In Chrome si controlla che `document.elementFromPoint(innerWidth/2, 6)` risalga a `HEADER` sticky con sfondo pieno.
- **Spazio vuoto in alto su iPhone** (`--top-clear`, dalla 1.6.4): la 1.6.3 non è bastata, la sfocatura di iOS 26 restava su logo e pulsanti. Nell'app installata su iOS (`display-mode: standalone` + `@supports (-webkit-touch-callout: none)`) `:root` ha `--top-clear: 20px` (48px nella 1.6.4 e 32px nella 1.6.5 erano troppo spazio vuoto; 16px nella 1.6.6 lasciava la sfocatura sulla campanella; dalla 1.6.7 20px) e `pt-safe` vale `env(safe-area-inset-top) + var(--top-clear, 0px)`: la fascia sfocata copre solo sfondo pieno e uniforme, dove la sfocatura non si vede. Ne tengono conto anche `UpdateBanner` e la × di `MediaViewer`; la `TopBar` misura la sua altezza vera per il titolo piccolo. Se iOS smette di sfocare, basta togliere `--top-clear`.
- **Sfondo nell'app installata** (`@media (display-mode: standalone)` su `body::before`, dalla 1.6.2): in alto è uniforme (`--wall-base`, come la striscia dell'ora), senza le macchie viola e blu; resta solo la tinta calda in basso. Prima una fascia piena sfumava in 9rem e il suo bordo passava dietro logo e titolo (iPhone 17, app sulla Home): sembrava una sfumatura sovrapposta alle scritte. Nel browser normale le macchie restano. Per provarlo in Chrome bisogna simulare lo standalone a mano (aggiungere la regola senza media query).
- **Rotellina** (`Spinner` in `ui.tsx`): gira lo `span` che contiene l'SVG, con `will-change: transform`, così l'animazione la fa la GPU anche su iPhone. Non mettere `animate-spin` direttamente su un SVG.
- **Colori dell'aura** (dalla 1.4.2): sempre verde/rossa con `AuraNumber colored`, anche nel riquadro scuro (profilo, post, classifiche): `.hero-surface` ridefinisce `--color-up-ink`/`--color-down-ink` più chiari. Una regola `.hero-surface .text-up-ink` non basterebbe, perché le classi di Tailwind stanno in un layer più alto. Il carattere resta quello dell'app (Bangers e Unbounded provati e scartati).
- **Condividere l'app** (`src/client/components/ShareApp.tsx`, dalla 1.4.1): `ShareAppRow` in Amici (sotto la ricerca, quando non si cerca) e in «Modifica profilo» → App. Usa `shareOrCopy` (`lib/share.ts`) con l'indirizzo base, dove gli ospiti trovano la landing; senza foglio di condivisione copia il link.
- **Foto e video nel nuovo post su Android** (`NewPostPage`, dalla 1.4.5): un campo unico con `image/*` e tipi video apriva Google Foto. Su Android ci sono tre pulsanti: «Foto» e «Video» (`capture="environment"`, aprono la fotocamera) e «Galleria». Su iPhone e computer resta il campo unico.
- **Visibilità dei post** (`VISIBLE_SQL`): solo i post della stagione corrente (dalla 2.2.0), e di quelli l'autore, le persone del post, gli amici delle persone e chi era tra gli aventi diritto delle vecchie votazioni. Dalla 2.1.0 non più gli amici dell'autore (richiesta dell'utente: «devono poterlo vedere gli amici della persona postata»).
- **PWA:**
  - `vite-plugin-pwa` con `skipWaiting` e `clientsClaim`; `/api` sempre dalla rete.
  - Il banner di aggiornamento usa `/api/version` e l'id di build `AURA_BUILD_TIME`, condiviso tra client e worker.
  - Gli asset hanno `html_handling: "none"`: Safari rifiuta le risposte con redirect servite dal service worker.
  - Nome sulla schermata Home: «AuraTracker» sia in `name`/`short_name` del manifest (`vite.config.ts`) sia in `apple-mobile-web-app-title` (`index.html`), dalla 1.3.5. Chi ha già installato l'app deve rimetterla sulla Home per vedere un nome nuovo.

## Comandi

```bash
npm ci                       # dipendenze
npm run db:migrate:local     # migrazioni sul database locale (.wrangler/)
npm run dev                  # sviluppo (Vite + Worker)
npm test                     # test Vitest dentro workerd (database isolato per file)
npm run build                # typecheck + lint + test + build: deve passare prima di ogni push
npx wrangler d1 migrations list auratracker-db --remote   # stato delle migrazioni in produzione
```

Produzione: `https://auratracker.fredduzinthahouse.workers.dev`. Si controlla con `curl …/api/version`.

## Versioni

A ogni rilascio:

- aggiorna `version` in `package.json`: scegli il numero **dopo** l'ultimo `git pull`, guardando la versione che c'è in quel momento (l'altro PC pubblica spesso: la 1.8.1 era uscita come «1.7.4» dopo la 1.8.0 di un altro, e va ricontrollato anche prima del commit);
- aggiungi la voce in cima a `src/client/changelog.ts` (Impostazioni → Versione e novità);
- per le novità importanti, aggiorna l'annuncio nella Home (`src/client/components/Announcement.tsx`). Cambia la chiave `aura:annuncio:<versione>` così ricompare una volta a tutti;
- **aggiorna questo CLAUDE.md**: la versione nel titolo «Le regole del gioco oggi» e, se serve, regole, meccanismi e file nuovi (con «dalla x.y.z»). Va fatto sempre, anche per i rilasci piccoli, nello stesso commit;
- tieni il README allineato quando cambiano regole o migrazioni.

## Test

- Gli helper sono in `test/helpers.ts`:
  - `newUser()`: utente registrato con il suo client;
  - `circle(n)`: n utenti già amici fra loro;
  - `befriend(...)`, `createPost(autore, targetId, valore)`, `auraOf(userId)`.
- `test/migration.test.ts` simula dati vecchi e riesegue le query delle migrazioni 0007–0010.
- Niente `test.only` o `test.skip` nei commit.
