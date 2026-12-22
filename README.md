# AuraTracker ✨

Il gioco dell'aura tra amici. È un piccolo social: racconti cosa ha fatto un tuo amico e gli dai **aura** (positiva o negativa, fino a ±1.000 per persona e post). Anche gli altri suoi amici possono aggiungerne o toglierne sul post: ogni aggiunta si somma subito alla sua aura (una sola per persona). In **Classifica** ci sei tu con tutti i tuoi amici, in ordine di aura (dalla 2.0.0 i gruppi non ci sono più).

È un'app web installabile (PWA), pensata per il telefono e tutta in italiano. Gira interamente su Cloudflare:

| Parte | Tecnologia |
|---|---|
| Frontend | React + TypeScript + Vite, Tailwind, TanStack Query, React Router |
| Backend | un unico Cloudflare Worker con [Hono](https://hono.dev) su `/api/*` (stesso Worker che serve il frontend) |
| Database | Cloudflare D1 (SQLite) con migrazioni versionate in `migrations/` |
| Foto e avatar | Cloudflare R2 |
| Chiusura votazioni | Cron Trigger ogni 5 minuti, più chiusura "pigra" quando qualcuno apre il feed |
| Validazione | Zod, con gli stessi schemi sul client e sul server (`src/shared/`) |

---

## Regole del gioco

- **Amici.** Ci si cerca per nome o per @username (dalla 2.5.0; con la @ davanti solo lo username) e ci si manda una richiesta di amicizia. Dalla 1.8.0 la pagina Amici suggerisce «Persone che potresti conoscere»: gli amici dei tuoi amici (prima chi ne ha di più in comune), esclusi gli amici e chi ha già una richiesta in sospeso con te. Nella Home c'è un unico feed, dal più recente: i post su un tuo amico, quelli su di te e quelli scritti da te.
- **Post.** Con il «+» scegli uno o più amici (fino a 10, anche insieme a te stesso, «Io»), scrivi cosa è successo, aggiungi se vuoi foto o video (fino a 10 dalla 2.18.0, che nel feed si scorrono col dito; con una foto o un video il testo è facoltativo, dalla 2.9.0) e scegli quanta aura dare. Se esci senza pubblicare, il post resta come bozza su quel dispositivo (dalla 2.18.0). Puoi scrivere solo su di te o sui tuoi amici.
- **Post su più persone** (dalla 1.7.0). L'aura scelta dall'autore va a ciascuna persona del post. Gli altri danno aura se sono amici di almeno una persona, e la loro aggiunta (sempre una sola a testa) va a ciascuna persona di cui sono amici. Chi è nel post non ne dà, nemmeno alle altre persone: se ci sei anche tu, come autore non dai aura. Togliere l'aggiunta la toglie a tutti. Il post compare nel profilo di ogni persona, e lo vedono gli amici di ognuna.
- **Chi dà aura.** Su un post danno aura gli **amici della persona interessata** (quelli di adesso), mai la persona stessa. Ognuno ha **una sola aggiunta** per post, che può cambiare o togliere quando vuole: l'aura della persona si sposta subito della differenza. L'aura scelta dall'autore è la sua aggiunta; sui post su di sé l'autore non ne dà. I post restano aperti per sempre e non c'è un numero minimo di amici.
- **Chi vede.** Un post lo vedono l'autore, le persone interessate e gli amici delle persone interessate (dalla 2.1.0 non più gli amici di chi l'ha scritto: un post su Marco lo vedono gli amici di Marco). La scheda «Scritti» c'è solo nel proprio profilo. Dalla 2.14.0 il profilo di chi non è tuo amico è privato: vedi foto, nome, aura e numeri, non i post né l'andamento dell'aura. Tutto è visibile: il totale e chi ha dato quanto.
- **Amici stretti** (2.10.0–2.11.0, tolti nella 2.12.0). I post pubblicati come «Amici stretti» non si vedono più; il cron li ha eliminati, togliendo l'aura che avevano portato (la pulizia è stata tolta nella 2.32.0, quando non ne restava nessuno). La tabella `close_friends` resta nel database ma non è più usata.
- **Aura.** Ogni persona ha **un'aura sola**, con lo storico (un movimento per ogni aggiunta, cambio o rimozione) per il grafico e i record (il post che ha portato più aura e quello che ne ha tolta di più). La classifica (dalla 2.0.0, al posto delle classifiche dei gruppi) mette in ordine te e tutti i tuoi amici per aura totale: il podio, chi sta in mezzo e (dalla 2.17.0) i tre peggiori, con l'andamento rispetto a 7 giorni fa. I vecchi link dei gruppi e degli inviti portano lì; le tabelle e le rotte API dei gruppi restano nel worker per il rollback, ma l'app non le usa più.
- **Post di prima della 1.1.** Quelli con la vecchia votazione già chiusa restano com'erano (media dei voti, sola lettura). I voti di quelli ancora aperti sono diventati aggiunte e sono stati sommati.
- **Limite.** Ogni aggiunta va da −1.000 a +1.000 (dalla 1.4.0; prima ±10.000). Le aggiunte fatte prima restano com'erano finché qualcuno non le cambia.
- **Stagioni.** Con la `0010` l'aura di tutti è ripartita da 0: i post di prima (`archived_at`) non contano più. Fino alla 2.1.x restavano visibili come ricordo in sola lettura; dalla 2.2.0 l'app non li mostra più a nessuno (feed, profili, pagina del post, foto, notifiche), ma restano nel database per il rollback. Grafici, record e andamento delle classifiche considerano solo i movimenti dall'ultimo azzeramento (tabella `aura_seasons`).
- **Stagioni di 3 mesi** (dalla 2.27.0, migrazione `0025`). Finiscono a mezzanotte italiana del 1° gennaio, aprile, luglio e ottobre: il cron salva i risultati in `season_results`, chiude i post (`season_closed_at`: visibili ma l'aura non si cambia più) e fa ripartire tutti da 0. Premi: fasce a percentili tra chi ha giocato (dalla 2.28.0: 💎 primo 5%, 🥇 15%, 🥈 30%, 🥉 prima metà con aura sopra 0, 💀 ultimo 5% sotto 0) come trofei nel profilo e cornice della foto; posizione tra amici e bilancio a schermate visibili solo a sé.
- **Numeri esatti.** Tutti i calcoli usano interi esatti (BigInt: nessuna perdita di precisione oltre 2⁵³).
- **Eliminare l'account** (dalla 2.15.0). Da Modifica profilo → Account → Elimina account (sito e app), con la password per conferma: spariscono subito il profilo, i post scritti e quelli sulla persona, l'aura che aveva dato (quella degli altri si ricalcola), amicizie, notifiche, commenti, reazioni e file. L'informativa privacy è su `/privacy`, pubblica.
- **Segnalare e bloccare** (dalla 2.16.0). Post, commenti e persone si segnalano (il team riceve un avviso su Telegram e modera dalla dashboard admin, scheda 🚩, entro 24 ore); dal profilo di una persona si può bloccarla: l'amicizia si toglie e non vi vedete più (post, commenti, ricerca, profilo), tranne i post su di te. Le persone bloccate sono in Modifica profilo → Account. I termini d'uso sono su `/termini`, pubblici, e si accettano registrandosi.
- **Registrazione e supporto** (dalla 2.25.0). Per registrarsi si spunta «Ho almeno 14 anni e accetto i Termini d'uso e l'informativa privacy». `/supporto` è la pagina pubblica di aiuto e contatti (l'URL di supporto dell'App Store).
- **Filtro automatico dei testi** (dalla 2.24.0). Post, commenti, nomi, username e gruppi passano da un filtro prima di uscire (`src/shared/moderation.ts`): insulti razzisti, omofobi o sulle disabilità, insulti sessuali, minacce e bestemmie vengono rifiutati con un messaggio, anche scritti con spazi, cifre o lettere ripetute. Le parolacce generiche passano.
- **Menzioni** (dalla 2.18.0). Nei commenti si cita qualcuno con `@username` (scrivendo la @ compaiono i suggerimenti: persone del post, chi ha commentato e i tuoi amici). La persona citata riceve una notifica se può vedere il post e non c'è un blocco tra voi; il nome nel commento apre il suo profilo.
- **Inserimento dell'aura.** Numero intero con il segno + o −, con pulsanti rapidi (10, 25, 50… 1K). Si accetta anche `1k` o `0,5k`. L'app mostra sempre l'anteprima del numero per esteso.

---

## Prerequisiti

- **Node.js 22.12 o superiore** (`node -v`) e npm
- Un account **Cloudflare** (il piano gratuito basta). Per le foto serve R2, che va attivato dalla dashboard: vedi sotto.
- **Git**, e l'accesso al repository GitHub `braeddy/auratracker`

```bash
git clone https://github.com/braeddy/auratracker.git
cd auratracker
npm ci
```

## Accesso a Cloudflare con Wrangler

[Wrangler](https://developers.cloudflare.com/workers/wrangler/) è la riga di comando di Cloudflare ed è già tra le dipendenze del progetto: si usa con `npx`.

```bash
npx wrangler login    # apre il browser per autorizzare l'accesso
npx wrangler whoami   # mostra l'account collegato e il suo Account ID
npx wrangler logout   # scollega questo computer
```

> In `wrangler.jsonc` il campo `account_id` fissa l'account su cui si lavora, così non si rischia di creare risorse o pubblicare sull'account sbagliato. Se usi un altro account, sostituiscilo con l'Account ID che mostra `npx wrangler whoami`.

## Database D1

### Creazione (una sola volta)

```bash
npx wrangler d1 create auratracker-db
```

Il comando stampa un `database_id`. Copialo in `wrangler.jsonc`, dentro `d1_databases`:

```jsonc
"d1_databases": [
  {
    "binding": "DB",
    "database_name": "auratracker-db",
    "database_id": "<incolla-qui-l'id>",
    "migrations_dir": "migrations"
  }
]
```

> Per questo progetto il database esiste già: l'ID è già in `wrangler.jsonc`.

### Migrazioni

Le migrazioni sono file SQL numerati in `migrations/`. Wrangler tiene traccia di quelle già applicate e applica solo le nuove. Regola del progetto: **le migrazioni sono solo additive e retrocompatibili**. Si aggiungono tabelle, colonne e indici, ma non si usano mai `DROP` né rinomine. Così una versione vecchia del Worker funziona ancora con lo schema nuovo, e un rollback non rompe nulla.

```bash
# Database locale (file SQLite in .wrangler/, usato da npm run dev)
npm run db:migrate:local     # = npx wrangler d1 migrations apply auratracker-db --local

# Database in produzione su Cloudflare
npm run db:migrate:remote    # = npx wrangler d1 migrations apply auratracker-db --remote

# Elenco delle migrazioni e del loro stato
npx wrangler d1 migrations list auratracker-db --remote
```

Per crearne una nuova: `npx wrangler d1 migrations create auratracker-db descrizione_breve`. Ad oggi: `0001_init`, `0002_uploads` (registro dei file su R2) `0003_vote_rev` (contatore usato per chiudere le votazioni senza perdere voti) `0004_push_settings` (abbonamenti push e impostazioni) `0005_friendships` (amicizie) `0006_friend_notifications` (notifiche di amicizia, in una tabella a parte per non modificare quella esistente) `0007_social_amici` (passaggio dai gruppi agli amici, vedi sotto) `0008_voti_solo_amici` (nei post vecchi ancora aperti votano gli amici della persona più chi aveva già votato) `0009_aura_diretta` (niente più votazioni: storico `aura_events` con più movimenti per post e colonna `feed_votes.applied`, vedi sotto) `0010_azzeramento_aura` (tutti a 0, post esistenti archiviati come ricordo: colonna `feed_posts.archived_at`, tabella `aura_seasons`) `0011_piu_persone` (post su più persone: le persone oltre la prima in `feed_post_people`, e in `feed_vote_shares` quanto di ogni aggiunta deve arrivare e quanto è già arrivato a ciascuna), `0012`–`0015` (monitoraggio e bacheca del team) e `0016_amici_stretti` (tabella `close_friends` e colonna `feed_posts.audience`, `'friends'` o `'close'`; non più usate dalla 2.12.0) `0017_segnalazioni_blocchi` (tabelle `user_blocks` e `reports`, colonna `users.terms_accepted_at`) e `0018_piu_foto_menzioni` (foto e video oltre il primo in `feed_post_media`; notifiche delle menzioni nei commenti in `mention_notifications`, a parte perché il CHECK sui tipi di `user_notifications` non si può cambiare) e `0019_archivio_segnala_aura` (colonne `feed_posts.hidden_at`, post archiviati dall'autore, e `reports.vote_post_id`, segnalazioni dell'aura data) e `0020_modifica_testo_post` (colonna `feed_posts.edited_at`, quando l'autore ha cambiato il testo) e `0021_mi_piace_commenti` (tabella `feed_comment_likes`, i «mi piace» ai commenti) e `0022_indici_letture` (solo indici, per leggere meno righe dal database) e `0023_consenso_foto` (colonna `feed_posts.awaiting_at` e tabella `post_media_consents`: un post con foto o video di altre persone aspetta il loro sì; `kept_keys` = le foto tenute in un carosello) e `0024_push_app` (tabella `device_push_tokens`: i token delle notifiche dell'app per iPhone e Android, legati alla sessione), `0025_stagioni` (stagioni di 3 mesi: `quarter`, `ends_at`, `closed_at` su `aura_seasons`, `feed_posts.season_closed_at` e la tabella `season_results` con fascia, posizione tra amici e bilancio di ognuno), `0026_verificati_admin` (colonne `users.verified_at`/`verified_by`, badge «verificato», e `users.admin_at`/`admin_by`, admin aggiunti dalla dashboard oltre a quelli di `ADMIN_USERNAMES`), `0027_like_commenti_notifiche` (tabella `comment_like_notifications`: le notifiche dei «mi piace» ai commenti), `0028_descrizione_profilo` (colonna `users.bio`: la descrizione del profilo), `0029_ultimo_accesso` (colonna `users.last_seen_at`: l'ultima volta che una persona ha usato l'app, per la dashboard admin), `0030_strumenti_admin` (tabella `user_days`, i giorni in cui ognuno apre l'app; tabella `admin_actions`, il diario del team; colonne `users.suspended_at`/`suspended_by`/`suspended_reason`, account sospesi), `0031_email_password` (colonna `users.email`, facoltativa e confermata, e tabella `account_tokens`: i link mandati per email), `0032_pulizia_video_controllo_foto` (colonne `uploads.to_clean`, video da ripulire dai metadati, `uploads.check_state`/`check_reason`/`check_tries`, esito del controllo automatico delle foto, e `reports.media_key`, segnalazioni aperte dal controllo), `0033_versione_app_inviti` (`users.app_version`, versione dell'app usata, e `users.invite_code`, codice del link d'invito).

#### La migrazione 0009: aura diretta

Le aggiunte stanno in `feed_votes` (una riga per amico e post). La colonna nuova `applied` dice quanta parte di ogni aggiunta è già sommata all'aura della persona: ogni modifica sposta l'aura di `value − applied` in una transazione con le guardie (`batch_guard`), quindi niente doppioni anche con richieste in parallelo. Lo storico passa in `aura_events` (la 0009 ci copia `aura_ledger`, che ammetteva un solo movimento per post). Al primo giro del cron dopo il deploy, i voti dei post vecchi ancora aperti vengono sommati come aggiunte. Un rollback a una versione precedente ritrova i post vecchi ma non le aggiunte fatte dopo.

#### La migrazione 0007: dai gruppi agli amici

SQLite (e quindi D1) non permette di togliere colonne o vincoli senza ricostruire le tabelle, e la regola del progetto vieta `DROP`. Per questo il modello ad amici vive in **tabelle nuove** e la 0007 ci **copia** i dati esistenti, con gli stessi id (i vecchi link continuano a funzionare):

| Prima (gruppi) | Ora (amici) | Come viene copiato |
|---|---|---|
| `posts` | `feed_posts` | tutti i post, aperti e chiusi; il gruppo resta solo come informazione (`legacy_group_id`) |
| — | `feed_post_voters` | per ogni post, gli aventi diritto del vecchio gruppo (membri presenti alla pubblicazione, tranne l'interessato) più chi aveva già votato |
| `votes`, `comments`, `reactions` | `feed_votes`, `feed_comments`, `feed_reactions` | copia uno a uno |
| `group_members.aura` | `users.aura` (colonna nuova) | **somma** dell'aura di tutti i gruppi |
| `aura_history` | `aura_ledger` | tutte le variazioni, con il totale ricalcolato in ordine di tempo per persona |
| `notifications`, `friend_notifications` | `user_notifications` | copiate come già inviate (niente push doppie) |

Le votazioni aperte al momento del passaggio tengono i voti già dati; con la `0008` gli aventi diritto diventano gli amici della persona più chi aveva già votato (i membri del gruppo non amici escono). Se a quel punto hanno votato tutti, il cron chiude la votazione entro 5 minuti. Le tabelle vecchie **restano intatte**: il Worker nuovo non le usa più (tranne il cron, che per due giorni copia gli eventuali post o voti arrivati dalla versione vecchia durante il deploy).

**Rollback dopo la 0007.** Tornando a una versione precedente alla 1.0.0, il Worker vecchio usa di nuovo le tabelle dei gruppi così come erano al momento della migrazione: funziona, ma non vede i post, i voti e l'aura creati dopo. Tornando poi avanti, la versione nuova ritrova i suoi dati. Prima di un rollback in produzione conviene quindi esportare il database: `npx wrangler d1 export auratracker-db --remote --output backup.sql`.

## Foto e avatar: bucket R2

1. **Attiva R2** sull'account. Nella [dashboard Cloudflare](https://dash.cloudflare.com) apri **Storage & databases → R2 Object Storage** e segui la procedura di attivazione. Cloudflare può chiedere un metodo di pagamento anche per il piano gratuito, che comprende 10 GB.
2. **Crea il bucket**, una volta sola:
   ```bash
   npx wrangler r2 bucket create auratracker-media
   ```

Per un gruppo di amici il piano gratuito basta e avanza: una foto pesa circa 0,2–0,4 MB dopo la compressione, quindi 10 GB sono decine di migliaia di foto. Il traffico in uscita da R2 è gratuito, e l'app limita i caricamenti per utente.

**Video.** Si possono allegare video MP4, MOV o WebM fino a **50 MB**, cioè circa un minuto girato col telefono. I video vengono caricati così come sono e il Worker li passa a R2 in streaming, senza tenerli in memoria. Sono serviti con le richieste parziali (`Range`), che Safari su iPhone richiede per riprodurli.

I video occupano molto più delle foto: 10 GB sono circa 200 video da 50 MB. Per un gruppo di amici resta comunque difficile superare il piano gratuito, e le foto e i video mai pubblicati vengono cancellati dopo 24 ore.

> I video girati con iPhone in formato HEVC si vedono bene su iPhone e Mac, ma alcuni telefoni Android potrebbero non riprodurli. Per la massima compatibilità, imposta **Impostazioni → Fotocamera → Formati → «Più compatibile»**.

Il nome è già impostato in `wrangler.jsonc` (`r2_buckets`, binding `BUCKET`). In locale R2 viene simulato e non serve nulla.

Come vengono gestite le foto:

- **Sul telefono, prima dell'invio.** Il browser ridimensiona la foto (massimo 1600 px; gli avatar 512 px, ritagliati quadrati) e la ricomprime in JPEG. In questo passaggio spariscono anche i metadati EXIF, compresa la posizione GPS.
- **Sul server.** Il formato si riconosce dai byte del file, non dal nome. Sono ammessi JPG, PNG, WebP e GIF, fino a 5 MB; gli SVG sono esclusi.
- **Controllo automatico** (dalla 2.36.0). Workers AI guarda ogni foto prima che venga salvata: quelle chiaramente esplicite sono rifiutate, quelle dubbie arrivano al team tra le segnalazioni.
- **Video.** Il server toglie i metadati (posizione GPS, modello del telefono) da MP4 e MOV.
- **Chi le vede.** Le foto dei post le vedono solo i membri del gruppo. Gli avatar li vede solo chi ha fatto l'accesso.
- **Pulizia.** Le foto caricate ma mai pubblicate vengono eliminate dal cron dopo 24 ore.

## Segreti e notifiche push

L'unico segreto dell'app è la **chiave VAPID**, che serve a firmare le notifiche push. Le sessioni sono token casuali salvati come hash nel database, e il login non richiede chiavi. Nel repository non c'è e non deve esserci alcun segreto.

Senza la chiave l'app funziona lo stesso, solo senza notifiche push: nelle impostazioni compare l'avviso che non sono attive.

### Attivare le notifiche push in produzione (una sola volta)

1. **Genera la coppia di chiavi:**
   ```bash
   npx @pushforge/builder vapid
   ```
   Il comando stampa una chiave pubblica e una **chiave privata in formato JWK** (una riga di JSON che inizia con `{"kty":"EC"`). La pubblica non va copiata da nessuna parte: l'app la ricava da sola.
2. **Salva la privata come segreto del Worker:**
   ```bash
   npx wrangler secret put VAPID_PRIVATE_KEY
   ```
   Quando il comando lo chiede, incolla la riga JSON e premi Invio. Il segreto viene cifrato su Cloudflare e vale anche per i deploy automatici.
3. **(Facoltativo) Contatto per i servizi push.** Apple, Google e Mozilla possono usarlo per segnalare problemi:
   ```bash
   npx wrangler secret put VAPID_SUBJECT   # es. mailto:tuo@indirizzo.it oppure https://il-tuo-sito
   ```

**Non cambiare la chiave dopo il primo uso.** Se la cambi, gli abbonamenti esistenti smettono di funzionare e ognuno deve riattivare le notifiche dalle impostazioni.

In locale la chiave sta in `.dev.vars`, che git ignora. Crealo partendo dall'esempio:

```bash
cp .dev.vars.example .dev.vars   # poi incolla la chiave privata dopo VAPID_PRIVATE_KEY=
```

Come funzionano:

- **Attivazione.** Ognuno le attiva da **Profilo → Notifiche push** e sceglie quali ricevere: post su di sé, nuove votazioni, risultati.
- **iPhone.** Le push arrivano solo se AuraTracker è stato **aggiunto alla schermata Home** (iOS 16.4 o successivo).
- **Invio.** Le notifiche partono subito dopo l'azione che le genera, con un ripasso ogni 5 minuti dal cron. Ogni notifica viene inviata una volta sola.

### Email dell'account (Resend)

Conferma dell'indirizzo e recupero della password partono con [Resend](https://resend.com) (gratis fino a 100 email al giorno e 3.000 al mese): il piano gratis di Cloudflare scrive solo a indirizzi verificati. Mittente `noreply@auratracker.it`, risposte a `support@auratracker.it`.

1. Crea l'account su Resend e aggiungi il dominio `auratracker.it`; copia nel DNS di Cloudflare i record che mostra. Non toccare i record MX e SPF di iCloud sul dominio principale.
2. Crea una chiave API con il solo permesso di invio, limitata al dominio, e salvala:

```bash
npx wrangler secret put RESEND_API_KEY
```

Senza chiave le email sono spente e il resto funziona. In locale, senza chiave, il link compare nel log del server.

### Notifiche dell'app per iPhone e Android (dalla 2.26.0)

L'app mobile non usa VAPID né l'Expo Push Service: il Worker parla direttamente con **APNs** (Apple) e **FCM** (Google). Servono gli account sviluppatore; senza questi segreti l'app funziona lo stesso, senza push (la dashboard admin dice cosa manca).

**Apple** (developer.apple.com → Certificates, Identifiers & Profiles → Keys → nuova chiave con «Apple Push Notifications service»; si scarica una volta sola un file `AuthKey_XXXXXXXXXX.p8`):

```bash
npx wrangler secret put APNS_KEY        # incolla tutto il contenuto del file .p8, righe BEGIN/END comprese
```

```bash
npx wrangler secret put APNS_KEY_ID     # le 10 lettere del nome del file (Key ID)
```

```bash
npx wrangler secret put APNS_TEAM_ID    # il Team ID (in alto a destra su developer.apple.com)
```

`APNS_TOPIC` è facoltativo (predefinito `it.auratracker.app`, il bundle id).

**Google** (console.firebase.google.com → progetto → aggiungi l'app Android `it.auratracker.app`; poi Impostazioni progetto → Account di servizio → «Genera nuova chiave privata», un file JSON):

```bash
npx wrangler secret put FCM_SERVICE_ACCOUNT   # incolla tutto il JSON dell'account di servizio
```

Dallo stesso progetto Firebase si scarica `google-services.json` e si copia in `mobile/` (git lo ignora): serve alla build Android.

Il file `.p8` e il JSON dell'account di servizio non vanno mai nel repository. In locale, per provarle, si mettono in `.dev.vars` con gli stessi nomi.

## Bot Telegram di monitoraggio

Un bot Telegram tiene d'occhio l'app: vive nello stesso Worker (`src/worker/services/telegram.ts`, webhook su `/api/telegram/webhook`), quindi non serve un altro server. Senza i segreti è spento e l'app funziona come sempre.

- **Avvisi:**
  - a ogni nuova registrazione, con i traguardi (10, 25, 50, 100… utenti);
  - quando il Worker o il cron hanno un errore non gestito (al massimo un avviso ogni 10 minuti; gli errori restano 30 giorni nella tabella `monitor_errors`);
  - ogni mattina alle 7:00 UTC, un riepilogo delle ultime 24 ore con quello che c'è da controllare (cron `0 7 * * *`).
- **Comandi**, solo nella chat dell'amministratore (dalle altre risponde solo a `/id`):
  - `/stato`: utenti, attivi, post, aura data, commenti, amicizie, dispositivi con le push, gruppi;
  - `/settimana`: iscritti, post, aura data e attivi giorno per giorno;
  - `/salute`: database, ultimo giro del cron, aggiunte da sommare, push ferme, foto orfane, errori, chiave VAPID;
  - `/errori`: gli ultimi 10 errori;
  - `/utenti [n]`, `/utente @username`, `/cerca testo`;
  - `/attivi` (chi ha fatto più cose in 7 giorni) e `/soli` (iscritti senza amici);
  - `/classifica`, `/post`, `/gruppi`, `/id`, `/aiuto`.
- L'elenco dei comandi che Telegram mostra col «/» il bot lo aggiorna da solo: dalla 2.4.2 al primo messaggio dopo un deploy che li cambia, e poi a ogni `/aiuto` e a ogni riepilogo. Se non compaiono, chiudi e riapri la chat: Telegram tiene in memoria l'elenco vecchio.

### Bacheca del team (dalla 2.3.0)

Per dividersi il lavoro nel team di sviluppo il bot ha una bacheca con tre colonne: 📋 **Da fare**, 🔨 **In corso** e ✅ **Fatto**. È una sola per tutte le chat autorizzate. Chi ci lavora compare col suo nome di Telegram, e il team non deve essere iscritto all'app.

- `/nuovo Sistemare il login su Android`: aggiunge un'attività in «Da fare» (al massimo 200 caratteri).
- `/bacheca`: le tre colonne con numeri e nomi. Le attività finite restano visibili per 7 giorni. Ogni riga comincia con `/a7`: toccandolo il bot mostra la scheda con i pulsanti.
- Sotto ogni scheda ci sono i pulsanti **🙋 Prendo io**, **✅ Fatto**, **↩️ Lascia** e **↩️ Riapri**: premendoli la scheda si aggiorna.
- Gli stessi spostamenti si fanno coi comandi: `/prendo 7`, `/fatto 7`, `/lascio 7`, `/assegna 7 @marco` e `/elimina 7`. Un'attività eliminata sparisce dalla bacheca ma resta nel database.
- Il riepilogo del mattino dice quante attività ci sono da fare e in corso, e quante sono urgenti.

**Priorità ed etichette** (dalla 2.6.0):

- Ogni attività ha una priorità: 🔴 **urgente**, 🟠 **alta**, ⚪ **normale** (quella di partenza) o 🔵 **bassa**. Sulla bacheca ogni colonna parte dalle più urgenti.
- Le **etichette** dicono di che cosa si tratta. Ce ne sono quattro pronte (🐛 bug, ✨ funzione, 🎨 design, 💡 idea) e se ne creano altre: `/etichette nuova android 🤖` (una parola; l'emoji è facoltativa). `/etichette` le elenca con quante attività aperte le usano; `/etichette elimina android` la toglie da tutte.
- Si scelgono già in `/nuovo`: `/nuovo Login rotto su Android #bug #android !urgente`. Le parole con `#` sono etichette, quella con `!` la priorità; non finiscono nel titolo.
- Dopo, con i pulsanti **⚡ Priorità** e **🏷 Etichette** sotto la scheda (le etichette si accendono e spengono con un tocco), oppure con `/priorita 7 alta` e `/etichetta 7 bug` (di nuovo per toglierla).
- Filtri: `/bacheca #bug` mostra solo un'etichetta, `/bacheca urgente` solo una priorità.

I dati stanno nella tabella `kanban_tasks` (migrazione 0013; dalla 0014 anche `priority`, `kanban_labels` e `kanban_task_labels`; dalla 0015 `assignee_username` e `created_by_username` per le persone del team). Perché i pulsanti funzionino, Telegram deve mandare al webhook anche i tocchi (`callback_query`). Il bot sistema da solo il webhook alla prima chiamata dopo il deploy, quindi non serve rilanciare lo script.

### Attivarlo (una sola volta)

1. Su Telegram scrivi a **@BotFather** → `/newbot` e copia il token che ti dà.
2. Salva i segreti del Worker (il terzo è una stringa casuale, generala con `openssl rand -hex 32`):
   ```bash
   npx wrangler secret put TELEGRAM_BOT_TOKEN
   npx wrangler secret put TELEGRAM_WEBHOOK_SECRET
   ```
3. Collega il webhook e i comandi:
   ```bash
   TELEGRAM_BOT_TOKEN=... TELEGRAM_WEBHOOK_SECRET=... node scripts/telegram-webhook.mjs
   ```
4. Scrivi `/id` al bot, copia il numero e salvalo:
   ```bash
   npx wrangler secret put TELEGRAM_CHAT_ID
   ```
   Da quel momento i comandi funzionano e arrivano gli avvisi. Per riceverli in un gruppo, aggiungi il bot al gruppo e usa l'id del gruppo (negativo).

### Quali chat (dalla 2.4.2)

Avvisi e comandi possono valere per una o più chat (più account, un gruppo). Oggi c'è solo il gruppo del team, `-5507165025`.

- **Senza terminale:** l'elenco sta in `TELEGRAM_CHAT_IDS`, dentro `vars` di `wrangler.jsonc` (più id separati da virgola). Si cambia con un commit e un push, e il deploy automatico fa il resto. Se l'elenco non è vuoto, il segreto `TELEGRAM_CHAT_ID` non conta più. Gli id delle chat non sono segreti: da soli non permettono di scrivere in quella chat.
- **Col segreto:** con `TELEGRAM_CHAT_IDS` vuota vale `TELEGRAM_CHAT_ID`, che accetta anche più id separati da virgola.

Nella 2.1.1–2.4.1 c'era `TELEGRAM_EXTRA_CHAT_IDS`, che si sommava al segreto.

L'id di una chat lo dà il bot con `/id`. Se un gruppo diventa supergruppo (per esempio quando si cambiano certe impostazioni), Telegram gli dà un id nuovo che comincia con `-100`: il bot lo dice rispondendo «chat non autorizzata».

## Dashboard admin (dalla 2.8.0)

In `/admin` chi gestisce l'app trova quello che fa il bot Telegram: statistiche e grafico degli ultimi 7 giorni, salute ed errori, utenti, classifica generale, ultimi post e la bacheca del team (modificabile, è la stessa del bot).

È visibile solo agli username elencati in `ADMIN_USERNAMES`, dentro `vars` di `wrangler.jsonc`:

```jsonc
"ADMIN_USERNAMES": "Brae=Braeddyy, simo=Simo7772, Pompiere"
```

Più username dell'app separati da virgola, senza @. Dopo `=` va lo username Telegram della stessa persona (facoltativo): quando scrive nel gruppo del bot, sulla bacheca compare col nome dell'app ed è la stessa persona che agisce dalla dashboard, quindi «Prendo io», «Fatto» e `/assegna 7 @Braeddyy` valgono per tutti e due. Si cambia con un commit e un push: il deploy fa il resto. Con l'elenco vuoto nessuno la vede. Per tutti gli altri gli indirizzi della dashboard rispondono come se non esistessero, e la voce «Dashboard admin» (in Modifica profilo → App) non compare.

In locale basta aggiungere `ADMIN_USERNAMES=tuo_username` a `.dev.vars`.

Dalla 2.29.0 un admin può dare l'accesso anche dalla dashboard (scheda di una persona → interruttore «Admin»), senza commit: questi admin aggiunti si tolgono dallo stesso interruttore, mentre quelli di `ADMIN_USERNAMES` si tolgono solo da `wrangler.jsonc`. Dalla stessa scheda si dà il badge «Verificato» (spunta viola accanto al nome). Gli admin hanno il badge «Team AuraTracker» nel profilo.

## App mobile: aggiornamento obbligatorio e link (dalla 2.36.0)

Si regolano in `vars` di `wrangler.jsonc`, con un commit e un push. Non sono segreti.

- `APP_MIN_VERSION`: sotto questa versione l'app mostra solo «Aggiorna l'app». `0.0.0` lascia passare tutte. Va alzata solo quando la versione nuova si può già scaricare dagli store.
- `APP_STORE_URL` e `PLAY_STORE_URL`: le pagine dell'app negli store. Finché sono vuote il pulsante apre il sito.
- `APPLE_TEAM_ID` (account Apple a pagamento) e `ANDROID_CERT_SHA256` (impronte della firma, separate da virgola): fanno aprire nell'app i link di `auratracker.it` agli inviti, ai post e ai profili. Finché sono vuoti si aprono nel browser.

## Sviluppo in locale

```bash
npm ci
npm run db:migrate:local
npm run dev
```

Apri <http://localhost:5173>. Il server di Vite esegue **anche il Worker vero**, dentro il runtime `workerd` di Cloudflare, con D1 e R2 simulati in locale. Frontend e API rispondono sulla stessa porta.

Per provare l'app dal telefono sulla stessa rete Wi-Fi: `npm run dev -- --host`, poi apri l'indirizzo `Network` che compare nel terminale. Il service worker è attivo solo nella build di produzione.

Per far scattare a mano il cron (chiusura delle votazioni scadute) mentre `npm run dev` è attivo:

```bash
curl -X POST "http://localhost:5173/cdn-cgi/local/explorer/api/local/scheduled?worker=auratracker" \
  -H "content-type: application/json" -d '{"cron":"*/5 * * * *"}'
```

### Controlli e test

```bash
npm run typecheck   # TypeScript, frontend e Worker
npm run lint        # ESLint (vieta anche dangerouslySetInnerHTML)
npm test            # Vitest: i test girano dentro workerd con D1 e R2 veri (simulati)
npm run build       # tutti e tre i controlli + build: se uno fallisce, niente build
```

> I test usano `@cloudflare/vitest-plugin`, il successore del vecchio `@cloudflare/vitest-pool-workers`, ormai deprecato. La configurazione è in `vitest.config.ts`. Le migrazioni vengono applicate al database di test in `test/apply-migrations.ts`.

Tra i test più importanti:

- il calcolo dell'aura con numeri oltre 2⁵³;
- l'arrotondamento a metà, che va lontano da zero;
- la segretezza dei voti mentre la votazione è aperta;
- la chiusura **idempotente**, cioè fatta una volta sola anche se cron, voto e feed provano a chiudere insieme;
- gli aggiornamenti concorrenti dell'aura;
- i controlli sul formato dei file caricati.

Per una prova della versione di produzione in locale, con il service worker attivo: `npm run preview`.

## Pubblicazione manuale

```bash
npm run deploy
```

Il comando esegue controlli e build, applica le migrazioni al D1 remoto e pubblica il Worker. Alla fine Wrangler stampa l'indirizzo, per esempio:

```
https://auratracker.<tuo-sottodominio>.workers.dev
```

Il sottodominio `*.workers.dev` dell'account si vede e si cambia nella dashboard: **Workers & Pages → Panoramica** (colonna a destra, "Sottodominio").

### Dominio personalizzato (facoltativo)

Il dominio deve essere gestito su Cloudflare, cioè avere i DNS su Cloudflare.

1. Nella dashboard apri **Workers & Pages → auratracker → Impostazioni → Domini e route → Aggiungi → Dominio personalizzato**.
2. Inserisci per esempio `aura.tuodominio.it`. Cloudflare crea da solo il record DNS e il certificato HTTPS.

In alternativa, aggiungi a `wrangler.jsonc`:

```jsonc
"routes": [{ "pattern": "aura.tuodominio.it", "custom_domain": true }]
```

---

## Deploy automatico (GitHub → Cloudflare Workers Builds)

Con **Workers Builds** ogni `git push` su GitHub fa partire da solo build, test e pubblicazione su Cloudflare. Non serve installare nulla sul computer per pubblicare.

### 1. Prima pubblicazione

Il Worker deve esistere su Cloudflare prima di poter collegare GitHub. La strada più semplice è pubblicarlo una volta a mano, dopo aver creato il bucket R2:

```bash
npm run deploy
```

In alternativa, nella dashboard: **Workers & Pages → Crea → Importa un repository** e scegli `braeddy/auratracker`. Il nome del Worker deve essere `auratracker`, come in `wrangler.jsonc`.

### 2. Collega il repository GitHub (da fare nella dashboard)

1. Apri la [dashboard Cloudflare](https://dash.cloudflare.com) → **Workers & Pages** → Worker **auratracker**.
2. Vai su **Impostazioni (Settings) → Build → Connetti (Connect)**.
3. Autorizza l'app GitHub di Cloudflare. Se chiede quali repository, scegli `braeddy/auratracker`.
4. Imposta:

   | Campo | Valore |
   |---|---|
   | Repository | `braeddy/auratracker` |
   | Branch di produzione | `main` |
   | Comando di build | `npm ci && npm run build` |
   | Comando di deploy | `npx wrangler d1 migrations apply auratracker-db --remote && npx wrangler deploy` |
   | Directory principale | `/` (lascia vuoto) |
   | Build per i branch diversi da main | **attivo** (crea le anteprime) |

5. Salva. Da questo momento:
   - un push su **`main`** pubblica in **produzione**;
   - un push su **qualsiasi altro branch** crea una **versione di anteprima** con un suo URL, del tipo `https://<branch>-auratracker.<sottodominio>.workers.dev`. La produzione resta com'è. Utile per provare una modifica dal telefono prima di unirla a `main`.

> Attenzione: le anteprime usano lo **stesso database D1 di produzione**. Per questo le migrazioni devono restare solo additive: una migrazione su un branch di prova non deve rompere la produzione.

Il comando di build esegue `npm run build`, cioè typecheck, lint, test e build. **Se un test fallisce, non viene pubblicato nulla.**

Se il passo delle migrazioni fallisce con un errore di permessi, modifica il token API usato dalla build: **Impostazioni → Build → Token API**, aggiungi il permesso **D1: Modifica** (e **R2: Modifica** se richiesto).

### 3. Log delle build e stato della pubblicazione

- **Workers & Pages → auratracker → Deployments (Distribuzioni)**: l'elenco delle build, ognuna con il suo stato (in corso, riuscita, fallita) e il commit che l'ha fatta partire. Cliccandone una si vede il **log completo**: installazione, test, build, migrazioni e deploy.
- Su **GitHub** ogni commit mostra il **segno di spunta** (✓/✗) dello stato della build di Cloudflare, con il link al log.
- Per i log dell'app in funzione: **auratracker → Osservabilità (Observability) / Log**, oppure in tempo reale da terminale con `npx wrangler tail`.

### 4. Tornare indietro (rollback)

Se una versione pubblicata ha un problema:

1. **Workers & Pages → auratracker → Deployments**.
2. Nella lista delle versioni precedenti, apri il menu **⋯** di quella buona → **Rollback / Esegui il rollback a questa versione**.

Il rollback è immediato e riguarda **solo il codice**. Il database resta com'è: per questo le migrazioni sono sempre retrocompatibili. Poi correggi il problema e fai un nuovo push.

Da terminale: `npx wrangler rollback`. Elenco delle versioni: `npx wrangler deployments list`.

### Versione e novità

La versione mostrata nell'app (**Profilo → Versione e novità**) viene dal campo `version` di `package.json`. Le novità stanno in `src/client/changelog.ts`.

Per una nuova versione:

1. alza `version`, per esempio da `0.2.0` a `0.3.0`;
2. aggiungi in cima a `CHANGELOG` le novità, in italiano.

Sulle build di Cloudflare l'app mostra anche il commit da cui è stata costruita.

### 5. Il lavoro di tutti i giorni

```bash
# 1. modifica il codice e prova in locale
npm run dev

# 2. (facoltativo) controlla che sia tutto verde
npm run build

# 3. salva e invia
git add -A
git commit -m "Descrizione della modifica"
git push
```

**Cloudflare fa il resto**: build, test, migrazioni e pubblicazione. In 1–2 minuti la nuova versione è online, e le app installate sui telefoni si aggiornano da sole alla riapertura successiva.

Per provare una modifica senza toccare la produzione:

```bash
git switch -c prova-nuova-funzione
# ...modifiche e commit...
git push -u origin prova-nuova-funzione   # → URL di anteprima nei log di Cloudflare
```

---

## Installare l'app sul telefono

### iPhone (Safari)

1. Apri l'indirizzo dell'app in **Safari**: su iOS l'installazione si fa da Safari.
2. Tocca **Condividi** (il quadrato con la freccia in su), nella barra in basso.
3. Scorri e tocca **«Aggiungi alla schermata Home»**, poi **Aggiungi**.
4. Apri AuraTracker dall'icona sulla Home: si avvia a schermo intero, come un'app.

L'app stessa mostra un banner con queste istruzioni la prima volta che la apri da Safari.

### Android (Chrome)

1. Apri l'indirizzo dell'app in **Chrome**.
2. Tocca **Installa** nel banner dell'app, oppure apri il menu **⋮** → **Installa app** (o **Aggiungi a schermata Home**).
3. L'icona compare tra le app e sulla Home.

---

## Struttura del progetto

```
migrations/          migrazioni D1 (solo additive)
public/              favicon e icone PWA (rigenerabili con npm run icons)
scripts/             generazione delle icone PNG da SVG
src/shared/          codice comune a client e server: aura (BigInt), schemi Zod, tipi
src/common/          logica comune a webapp e app: API, query TanStack, bozze, orologio
src/worker/          Worker Hono: rotte /api (feed, post, amici, gruppi, notifiche…), servizi (voti, post, upload, push), cron
src/client/          app React: pagine, componenti, hook delle API
mobile/              app per iPhone e Android (Expo, dalla 2.13.0): dipendenze e configurazione sue
test/                test Vitest eseguiti in workerd
wrangler.jsonc       configurazione del Worker: D1, R2, cron, asset
```

## App mobile (Expo, dalla 2.13.0)

L'app per iPhone e Android sta in `mobile/` (React Native + Expo SDK 58, Expo Router). Usa le stesse API e il codice di `src/shared/` (non copiato) e ha lo stesso aspetto della webapp: stessi colori, stesso carattere, stessa barra in basso. Oggi c'è la fase 1: accesso, registrazione, il feed della Home in sola lettura e il tuo profilo; le altre schermate arrivano dopo. La PWA resta com'è.

Per provarla nel simulatore di Xcode o nell'emulatore di Android Studio (le build si fanno sempre sul Mac, mai con i servizi cloud di Expo; Expo Go non basta, perché l'app usa moduli nativi suoi):

1. Sul Mac: `cd mobile && npm install` (la prima volta).
2. `LANG=en_US.UTF-8 npx expo run:ios` compila l'app con Xcode e la installa nel simulatore; `npx expo run:android` fa lo stesso con l'emulatore. Con un iPhone o un telefono Android collegato con il cavo si sceglie quello (`--device`).
3. Dopo la prima volta, se cambia solo il codice JavaScript basta `npx expo start` e riaprire l'app: si ricompila solo quando cambiano i moduli nativi.

L'app parla con `https://auratracker.it`. Per usare il worker locale: `EXPO_PUBLIC_API_URL=http://localhost:5173 npx expo run:ios` (con `npm run dev` nella radice; per un telefono vero l'indirizzo del Mac in rete al posto di `localhost` e `npm run dev -- --host`).

## Aspetto

L'interfaccia segue lo stile «Aura»: vetro come in iOS 26 solo su ciò che galleggia (barre, capsula in basso, pulsanti tondi), riquadri pieni per i contenuti e un solo riquadro scuro per pagina. Sono disponibili il tema chiaro, quello scuro e quello automatico, la grandezza del testo regolabile e l'«Effetto vetro», che si spegne da solo con «Riduci trasparenza» ed è spento di partenza su Android.

- **Colore primario:** si cambia in un punto solo, le tre righe `--color-brand*` in `src/client/styles/index.css`, più le tre del tema scuro. Pulsanti, sfondo, riquadro scuro e focus si adeguano da soli.
- **Colori dell'aura:** verde per quella guadagnata, rosso per quella persa (`--color-up*`, `--color-down*`). Il segno + o − c'è sempre, così si distinguono anche senza i colori.
- **Icone:** si rigenerano con `npm run icons`.

## Sicurezza in breve

- **Password**: PBKDF2-SHA256, 100.000 iterazioni, con salt casuale.
- **Limiti contro gli abusi** (reggono anche richieste in parallelo): login 5 tentativi per utente o 20 per IP ogni 15 minuti; registrazioni 10 all'ora per IP; codici invito 20 tentativi ogni 15 minuti; caricamenti di foto limitati per utente.
- **Sessioni**: cookie `HttpOnly`, `Secure` e `SameSite=Lax`. Nel database c'è solo l'hash del token. L'app mobile (dalla 2.13.0) riceve lo stesso token nella risposta (header `X-Aura-Client: app`), lo tiene nel portachiavi del telefono e lo manda in `Authorization: Bearer`.
- **Richieste da altri siti**: le scritture provenienti da altre origini vengono bloccate (CSRF). Non quelle con `Authorization: Bearer` (l'app), che un altro sito non può aggiungere; con quell'header il cookie non conta.
- **Header di sicurezza** su tutte le risposte. Le risposte delle API non vanno mai in cache, né nel browser né nel service worker.
- **Contenuti degli utenti**: lunghezze massime su ogni testo, e i testi vengono mostrati sempre come testo semplice (mai HTML).
- **Errori**: messaggi uniformi, in italiano.
