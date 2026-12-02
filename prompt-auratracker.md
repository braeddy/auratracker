# Prompt per Claude Code — AuraTracker

Voglio che tu crei da zero una web app chiamata **AuraTracker**. Leggi tutto il documento, poi **prima di scrivere codice proponimi un piano** (struttura delle cartelle, schema del database, elenco delle API, schermate) e aspetta la mia conferma. Dopo la conferma procedi per fasi, verificando che ogni fase funzioni in locale prima di passare alla successiva.

---

## 1. Cos'è l'app

AuraTracker è un gioco tra amici. Gli utenti si iscrivono, creano o si uniscono a **gruppi** e dentro ogni gruppo si assegnano o si tolgono **punti aura** a vicenda in base a quello che fanno nella vita reale ("Luca ha offerto da bere a tutti" → +aura; "Marco è caduto dalle scale davanti alla sua crush" → −aura).

La pagina di ogni gruppo funziona come un **social network**: un feed di post, e ogni post è una proposta di guadagno o perdita d'aura per un partecipante. **L'aura effettivamente assegnata è la media dei voti di tutti i partecipanti che votano.**

Tutta l'interfaccia deve essere **in italiano**.

---

## 2. Stack tecnico (obbligatorio)

Tutto deve girare su **Cloudflare**, senza servizi esterni:

- **Frontend:** React + TypeScript + Vite, servito come asset statici dal Worker.
- **Backend:** un unico **Cloudflare Worker** con **Hono** per le API REST sotto `/api/*`. Usa `@cloudflare/vite-plugin` per avere frontend e Worker nello stesso progetto e lo stesso `npm run dev`.
- **Database:** **Cloudflare D1** (SQLite), con migrazioni SQL versionate in `/migrations` gestite con `wrangler d1 migrations`.
- **Immagini (opzionale, fase finale):** **Cloudflare R2** per foto allegate ai post e avatar.
- **Job pianificati:** **Cron Triggers** del Worker per chiudere le votazioni scadute.
- **Configurazione:** `wrangler.jsonc` con i binding (`DB`, eventualmente `BUCKET`), compatibility date recente.
- **Validazione:** Zod sia lato client che lato server per gli input.
- **Stile:** Tailwind CSS, design mobile-first.
- **Data fetching:** TanStack Query; routing con React Router.

Niente Firebase, Supabase, Vercel o simili.

---

## 3. PWA (installabile sulla home del telefono)

L'app deve poter essere aggiunta alla schermata Home su iPhone e Android:

- `vite-plugin-pwa` con `manifest.webmanifest` (nome "AuraTracker", short_name, `display: "standalone"`, `theme_color`, `background_color`, `start_url: "/"`).
- Icone 192×192, 512×512 e versione *maskable*; `apple-touch-icon` 180×180 e meta tag iOS (`apple-mobile-web-app-capable`, `apple-mobile-web-app-status-bar-style`). Genera icone segnaposto semplici (puoi crearle in SVG e convertirle).
- Service worker con cache dell'app shell; le chiamate `/api/*` vanno sempre in rete (network-first, niente dati stantii).
- Rispetta le *safe area* (`env(safe-area-inset-*)`) per notch e barra home.
- Navigazione con **tab bar in basso** su mobile.
- Un piccolo banner/istruzione "Aggiungi alla Home" (su iOS spiega il tasto Condividi → "Aggiungi alla schermata Home").

---

## 4. Autenticazione

Cloudflare non ha un servizio di login gestito, quindi implementala tu in modo sicuro:

- Registrazione con **username** (unico), **nome visualizzato** e **password**.
- Hash delle password con **PBKDF2-SHA256 tramite Web Crypto** (almeno 100.000 iterazioni, salt casuale per utente). Niente librerie che richiedono Node nativo.
- Sessioni salvate in D1 (tabella `sessions` con token casuale, scadenza 30 giorni), cookie `HttpOnly`, `Secure`, `SameSite=Lax`.
- Middleware Hono che carica l'utente corrente; tutte le API tranne login/registrazione richiedono sessione.
- Rate limiting semplice sui tentativi di login (contatore in D1 per IP/username).
- Logout e possibilità di cambiare nome visualizzato e avatar.

---

## 5. Gruppi

- Un utente può **creare un gruppo** (nome, descrizione, emoji/immagine). Chi lo crea è **admin**.
- Ogni gruppo ha un **codice invito** (es. 6 caratteri) e un **link invito** `/join/:codice`. Aprendo il link da loggato si entra nel gruppo; da non loggato si passa prima da login/registrazione e poi si entra.
- L'admin può rigenerare il codice, rimuovere membri e promuovere altri admin.
- Un utente può far parte di più gruppi e può uscire da un gruppo.
- L'aura è **per gruppo**: ogni membro parte da 0 in ogni gruppo.

---

## 6. Meccanica dell'aura (la parte più importante)

### Creazione di un post
Qualsiasi membro può creare un post nel gruppo indicando:
- il **membro interessato** (può essere anche sé stesso);
- un **testo** che descrive cosa è successo;
- facoltativamente una foto (fase R2);
- un **voto proposto** dall'autore.

### Votazione
- Ogni membro del gruppo **tranne il membro interessato** può votare **una sola volta** per post, con un valore intero compreso tra **−1.000.000.000.000 e +1.000.000.000.000** (mille miliardi in positivo o in negativo). Il voto dell'autore conta come il suo voto. Vedi la sezione 6-bis per come gestire numeri così grandi.
- Il voto si può modificare finché la votazione è aperta.
- Durante la votazione si vede **quante persone hanno votato** su quante possibili, ma **non i singoli valori né la media**, per non influenzare gli altri.
- La votazione si chiude quando:
  - **tutti gli aventi diritto hanno votato**, oppure
  - sono passate **24 ore** dalla creazione (gestito dal Cron Trigger ogni 5–10 minuti e anche in modo "pigro" quando qualcuno apre il post).
- **Quorum:** se alla chiusura hanno votato meno di 2 persone, il post viene chiuso come "non valido" e non assegna aura.

### Calcolo
- Aura assegnata = **media aritmetica dei voti**, arrotondata all'intero più vicino.
- Il risultato viene sommato all'aura del membro interessato in quel gruppo.
- Il calcolo e l'aggiornamento devono essere **atomici** (usa `db.batch()` di D1) e **idempotenti**: un post chiuso non può essere ricalcolato due volte, anche se il cron e una richiesta utente arrivano insieme.
- Salva su ogni post chiuso: media, numero di votanti, voto minimo e massimo.
- A votazione chiusa si mostrano i voti di tutti (chi ha votato cosa).

---

## 6-bis. Numeri molto grandi (miliardi e oltre)

L'aura deve poter arrivare a miliardi e oltre senza perdere precisione. Attenzione a due limiti tecnici:
- in JavaScript un `number` è preciso solo fino a 2^53 (circa 9 milioni di miliardi);
- D1 restituisce le colonne `INTEGER` come `number` JS, quindi oltre quel limite i valori si corrompono.

Regole obbligatorie:
- **Tutti i calcoli sull'aura nel Worker usano `BigInt`**: somma dei voti, media, aggiornamento dell'aura totale, storico.
- **Nel database** i valori dell'aura (voti, risultato dei post, aura totale dei membri, storico) si salvano come **`TEXT` con la stringa decimale esatta** (es. `"-2500000000"`). Per ordinare la classifica aggiungi una colonna `aura_sort REAL` con il valore approssimato, aggiornata insieme a quella esatta nello stesso `db.batch()`.
- **Nelle API** i valori dell'aura viaggiano nel JSON **sempre come stringhe**, mai come numeri. Il client li converte in `BigInt` solo quando deve fare calcoli o confronti.
- **Media con BigInt:** somma / numero di votanti, arrotondata all'intero più vicino (gestisci correttamente l'arrotondamento anche per i valori negativi, perché la divisione tra `BigInt` tronca verso zero).
- **Validazione (Zod + server):** accetta solo stringhe di cifre con segno opzionale, entro ±1.000.000.000.000 per singolo voto; rifiuta decimali, notazione scientifica e valori fuori intervallo. L'aura totale di un membro non ha un tetto.

Interfaccia per inserire il voto (lo slider non va bene per numeri così grandi):
- campo numerico con **pulsanti +/−** per il segno;
- **pulsanti rapidi**: 100, 1K, 10K, 100K, 1M, 10M, 100M, 1 Mld, 10 Mld, 100 Mld;
- **scorciatoie digitabili**: `5k` = 5.000, `2,5M` = 2.500.000, `3mld` o `3B` = 3.000.000.000;
- anteprima del valore per esteso sotto il campo mentre si scrive ("+2.500.000.000 aura").

Visualizzazione:
- formato compatto in italiano nelle card e in classifica (`Intl.NumberFormat('it-IT', { notation: 'compact' })` usando i `BigInt`, es. "2,5 Mld", "−340 Mln");
- valore completo con separatori delle migliaia toccando il numero o nel profilo ("2.500.000.000");
- assicurati che i numeri lunghi non rompano il layout su mobile (ridimensiona il testo o vai a capo).

---

## 7. Pagina del gruppo (stile social)

- **Feed** dei post in ordine cronologico inverso, con scroll infinito (paginazione a cursore).
- Ogni card del post mostra: avatar e nome dell'autore, membro interessato, testo, eventuale foto, tempo trascorso, stato della votazione (aperta con conto alla rovescia / chiusa con il risultato grande e colorato, verde per +aura e rosso per −aura).
- Sui post aperti: controllo di voto direttamente nella card; badge "Devi ancora votare" se l'utente non ha votato.
- **Commenti** sotto ogni post.
- **Reazioni** emoji rapide (es. 🔥 💀 😂 👑 🤡).
- **Classifica** del gruppo: membri ordinati per aura totale, con podio per i primi tre e andamento (freccia su/giù) rispetto alla settimana precedente.
- **Profilo del membro nel gruppo:** aura totale, grafico dell'aura nel tempo, elenco dei post che lo riguardano, miglior guadagno e peggior perdita.
- Aggiornamento del feed con polling leggero (es. ogni 20–30 secondi quando la pagina è visibile) o al pull-to-refresh. Niente WebSocket per ora.

---

## 8. Altre schermate

- **Home:** elenco dei gruppi dell'utente con la sua aura in ciascuno e il numero di votazioni in attesa del suo voto.
- **Crea gruppo / Unisciti con codice.**
- **Notifiche in-app** (tabella `notifications`): nuovo post che ti riguarda, votazione chiusa su un post che ti riguarda, nuovo post da votare. Badge con conteggio non letti.
- **Profilo utente:** nome, avatar, logout.

---

## 9. Database (proposta da rifinire nel piano)

Tabelle indicative: `users`, `sessions`, `groups`, `group_members` (con `role` e `aura`), `posts` (con `target_user_id`, `status` aperto/chiuso/non_valido, `closes_at`, campi del risultato), `votes` (chiave unica `post_id + user_id`), `comments`, `reactions`, `notifications`, `aura_history` (una riga per ogni variazione, per grafico e classifica settimanale), `login_attempts`.

Tutti i campi dell'aura (`votes.value`, risultati dei post, `group_members.aura`, `aura_history`) sono `TEXT` con il valore esatto, più `aura_sort REAL` dove serve ordinare (vedi 6-bis). Usa ID testuali (es. `crypto.randomUUID()`), timestamp in millisecondi UTC, chiavi esterne e indici sulle colonne usate nelle query del feed e della classifica.

---

## 10. Sicurezza e regole lato server

- Ogni API verifica che l'utente sia **membro del gruppo** a cui accede.
- Il server impedisce: voto del membro interessato, doppio voto, voto su post chiusi, valori fuori intervallo.
- La media e i voti individuali non vengono **mai** inviati al client finché la votazione è aperta.
- Limita la lunghezza di testi e commenti; escapa sempre il contenuto (niente `dangerouslySetInnerHTML`).
- Gestione errori uniforme con messaggi in italiano.

---

## 11. Design

Look giovane e "da meme" ma pulito: tema scuro di default, accento viola/oro per l'aura, numeri dell'aura grandi e animati quando cambiano, micro-animazioni sulle reazioni. Deve sembrare un'app nativa sul telefono, non un sito.

---

## 12. Fasi di sviluppo

1. Setup progetto (Vite + React + Worker + Hono + D1 + Tailwind), `npm run dev` funzionante in locale con D1 locale. Inizializza git, crea il `.gitignore` e prepara il collegamento al repository GitHub (vedi sezione 14).
2. Schema D1 e migrazioni.
3. Autenticazione.
4. Gruppi e inviti.
5. Post, votazioni, chiusura (cron + lazy) e calcolo dell'aura, **con test** (Vitest + `@cloudflare/vitest-pool-workers`) sulla logica di media, quorum e idempotenza, inclusi casi con numeri enormi (voti da ±1.000 miliardi, totali oltre 2^53, medie negative con arrotondamento) per verificare che non si perda precisione.
6. Feed, commenti, reazioni.
7. Classifica, profilo membro, storico aura.
8. Notifiche in-app.
9. PWA (manifest, icone, service worker, safe area) e rifinitura mobile.
10. (Opzionale) foto con R2.
11. Deploy automatico da GitHub (sezione 14) e verifica che un push su `main` aggiorni il sito.

Alla fine di ogni fase dimmi in breve cosa hai fatto e come provarlo.

---

## 13. Deploy e documentazione

Crea un `README.md` in italiano con, passo per passo:
- prerequisiti (Node, account Cloudflare gratuito, `npx wrangler login`, e come cambiare account con `npx wrangler logout` / `login` / `whoami`);
- creazione del database: `npx wrangler d1 create auratracker-db` e dove incollare l'ID in `wrangler.jsonc`;
- applicazione delle migrazioni in locale e in remoto;
- avvio in locale;
- deploy con `npm run deploy` e indirizzo `*.workers.dev`;
- (opzionale) collegamento di un dominio personalizzato;
- come installare l'app sulla home di iPhone e Android.

Se qualcosa richiede un'azione mia (login a Cloudflare, creazione risorse, segreti), fermati e dimmi esattamente quale comando lanciare.

---

## 14. Repository GitHub e deploy automatico

Il progetto deve stare su un **repository GitHub**. Cloudflare deve **rilevare ogni push e pubblicare da solo la nuova versione**, senza che io lanci comandi di deploy a mano.

### Git e GitHub
- Inizializza il repository git fin dalla fase 1, con commit piccoli e messaggi chiari alla fine di ogni fase.
- `.gitignore` che escluda almeno: `node_modules`, `dist`, `.wrangler`, `.dev.vars`, `.env*`, file del database locale.
- **Nessun segreto nel repository.** I segreti vanno nelle variabili/segreti del Worker su Cloudflare; in locale in `.dev.vars` (ignorato da git), con un `.dev.vars.example` di riferimento.
- **Il repository GitHub esiste già:** `https://github.com/braeddy/auratracker.git`. Non crearne uno nuovo. Collega il progetto locale a questo repository (`git remote add origin https://github.com/braeddy/auratracker.git`, o `git remote set-url` se `origin` esiste già). Prima del primo push controlla se il repository remoto contiene già dei file (README, licenza, `.gitignore`): in quel caso integrali con un pull/rebase, non sovrascriverli con un force push.
- Se il push fallisce per un problema di autenticazione GitHub, fermati e dimmi cosa fare (es. `gh auth login` o configurazione del token).
- Branch principale: `main`.

### Account Cloudflare
- Sul mio computer potrebbe esserci già un account Cloudflare collegato a Wrangler, ma **voglio usarne un altro**. Prima di creare risorse su Cloudflare (database D1, bucket R2, Worker), quindi già nella fase 1 o al più tardi nella fase 2:
  1. lancia `npx wrangler whoami` e dimmi con quale account risulta collegato;
  2. **fermati e chiedimi di fare l'accesso con l'account giusto.** Se ce n'è già uno collegato, dimmi di lanciare `npx wrangler logout` e poi `npx wrangler login`, ed effettuare nel browser l'accesso all'account che voglio usare;
  3. aspetta la mia conferma, poi rilancia `npx wrangler whoami` e mostrami nome e ID dell'account per verifica.
- Se l'utente ha accesso a più account, scrivi l'`account_id` corretto in `wrangler.jsonc`, così comandi e deploy non finiscono per sbaglio sull'account sbagliato.
- Non creare nessuna risorsa su Cloudflare finché non ti ho confermato che l'account è quello giusto.
- Anche il collegamento di Workers Builds al repository GitHub va fatto dal pannello di **questo stesso account**.

### Deploy automatico con Cloudflare Workers Builds
Usa l'integrazione Git nativa di Cloudflare (**Workers Builds**), non GitHub Actions:
- Collegamento dal pannello Cloudflare: Workers & Pages → il Worker → Settings → Builds → Connect a repository GitHub. Questo passaggio lo faccio io: scrivimi le istruzioni passo per passo nel README.
- **Branch di produzione:** `main`. Ogni push su `main` fa build e deploy in produzione.
- **Altri branch:** devono generare un'anteprima (preview URL) senza toccare la produzione.
- **Comando di build:** `npm ci && npm run build`.
- **Comando di deploy:** applica prima le migrazioni D1 remote e poi pubblica, es. `npx wrangler d1 migrations apply auratracker-db --remote && npx wrangler deploy`. Se le migrazioni falliscono, il deploy deve fermarsi.
- Il nome del Worker in `wrangler.jsonc` deve corrispondere a quello collegato su Cloudflare, e il file deve contenere tutti i binding (D1, R2, cron), così la configurazione vive nel repository.
- Le migrazioni devono essere **solo additive e retrocompatibili** (niente `DROP` o rinomine distruttive senza un piano), perché vengono applicate automaticamente a ogni deploy.

### Controlli prima del deploy
- Aggiungi gli script `npm run typecheck`, `npm run lint` e `npm test`, e fai in modo che il comando di build li esegua: se falliscono, la build fallisce e la versione in produzione resta quella precedente.

### Nel README
Aggiungi una sezione "Deploy automatico" che spieghi:
- come collegare il repository GitHub al Worker su Cloudflare;
- dove vedere i log delle build e lo stato dei deploy;
- come tornare a una versione precedente (rollback dal pannello Cloudflare);
- il flusso di lavoro quotidiano: modifico → commit → `git push` → Cloudflare pubblica da solo.
