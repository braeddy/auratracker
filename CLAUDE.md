# AuraTracker: contesto per lavorare al progetto

Istruzioni per Claude Code (e per chi riprende il progetto su un altro computer). Questo file resta breve: i dettagli stanno nei file qui sotto, da leggere **prima di toccare la parte corrispondente**.

| Quando lavori a… | Leggi |
|---|---|
| Regole del gioco, post, aura, amici, profili, classifica, notifiche, account, moderazione | [docs/regole-del-gioco.md](docs/regole-del-gioco.md) |
| App mobile (`mobile/`), build sul Mac e pulizia dopo le build | [docs/app-mobile.md](docs/app-mobile.md) |
| Worker, tabelle, meccanismi (batch, landing, tutorial, admin, bot Telegram, iOS/PWA, push, scroll) | [docs/architettura.md](docs/architettura.md) |
| Grafica e stile | [STILE-AURA.md](STILE-AURA.md) |
| Installazione, deploy, bot Telegram | [README.md](README.md) |

## Come lavorare

- **Rispondi sempre in italiano.** Anche l'interfaccia dell'app è tutta in italiano.
- **Design:** segui [STILE-AURA.md](STILE-AURA.md) (stile «Liquid Glass»: token in `src/client/styles/index.css`, classi `glass`, `glass-strong`, `glass-tint`, `hero-surface`). Viola del marchio `#6b4fd8`; aura positiva in verde, negativa in rosso.
- **Prove nel browser:** plugin Chrome DevTools MCP, telefono emulato (390×844×3, user agent iPhone). Server: `npx vite --port 5173 --strictPort --host 127.0.0.1`.
- **Prima di iniziare:** `git pull` (si lavora da più PC). Mai `git reset --hard` o force push: `git pull --rebase` e si sistemano i conflitti (di solito `package.json` e `changelog.ts`: tieni le voci di tutti e dai alla tua la versione successiva).
- **Prima di dire che è finito:** `npm run build` (typecheck + lint + test + build) deve passare.
- **Prima di ogni commit chiedi sempre all'utente** (dalla 1.7.1): mostra cosa cambia e aspetta il sì, anche per i rilasci piccoli.
- **Dopo il sì, prima di committare, controlla GitHub** (dalla 2.8.0): `git fetch` e `git log HEAD..origin/main`. Se ci sono commit nuovi: `git pull --rebase` (con `git stash` se serve), conflitti tenendo il lavoro di tutti, e se il tuo numero di versione è già usato passa al successivo (`package.json`, `package-lock.json`, `changelog.ts`, titolo di [docs/regole-del-gioco.md](docs/regole-del-gioco.md), «dalla x.y.z» nei commenti). Poi di nuovo `npm run build`, e solo allora commit e push.
- **Alla fine di ogni cambiamento mostra uno screenshot** (Chrome DevTools, telefono emulato; tema scuro se serve) insieme alla domanda sul commit. Se il cambiamento non si vede (worker, test, documentazione) dillo e spiega perché.
- **Pubblicare:** commit e push su `main`. Il deploy è automatico (Cloudflare Workers Builds: migrazioni remote, poi il Worker). Non serve `npm run deploy`.
- **Mai** force push, mai un nuovo repository. Se il push fallisce per l'autenticazione GitHub, fermati e chiedi.
- Se serve un'azione dell'utente (login a Cloudflare, risorse nuove, segreti), fermati e scrivi il comando esatto.
- **App mobile: mai il cloud di Expo** (dal 2026-12-06): niente EAS Build/Submit/Update né account Expo; build solo sul Mac, push dirette ad APNs e FCM. **Dopo ogni build cancella i file vecchi** (dal 2026-12-07). Le regole complete sono in [docs/app-mobile.md](docs/app-mobile.md).

## Regole che non si toccano

- **Nessun segreto nel repository.** La chiave privata VAPID sta nel secret del Worker `VAPID_PRIVATE_KEY` e, in locale, in `.dev.vars` (ignorato da git: va copiato a mano su ogni PC). `prompt-auratracker.md` resta fuori da git.
- **Migrazioni solo additive e retrocompatibili:** tabelle, colonne e indici nuovi, mai `DROP` o rinomine. Vengono applicate da sole a ogni deploy. Per cambiare il significato dei dati si aggiungono tabelle o colonne e si copia (vedi 0007, 0009, 0010).
- **Aura sempre esatta:** stringa decimale (JSON e database), calcoli con `BigInt` (`src/shared/aura.ts`). `aura_sort REAL` serve solo agli indici; l'ordinamento vero si fa con `compareAura`.
- **Mai `dangerouslySetInnerHTML`.**
- **Ogni campo nuovo** (`<input>`, `<textarea>`) ha `{...noAutofill}` (vedi [docs/architettura.md](docs/architettura.md)).
- **`src/shared` resta TypeScript puro** (lo importa anche l'app mobile): niente API del browser né di Workers.

## Architettura in breve

Un solo Cloudflare Worker serve l'API (Hono, `basePath /api`) e la SPA React.

| Parte | Dove |
|---|---|
| Worker e rotte | `src/worker/index.ts`, `src/worker/routes/*` |
| Servizi | `src/worker/services/*` |
| Condiviso client/server | `src/shared/` (aura BigInt, schemi Zod, tipi) |
| Logica comune ai client | `src/common/` (API, query, bozze, orologio: niente DOM né React Native) |
| Client | `src/client/` (React, React Router, TanStack Query, Tailwind) |
| App mobile | `mobile/` (Expo) |
| Database | D1 `auratracker-db`, migrazioni in `migrations/` (0001…0030) |
| File | R2 `auratracker-media`, serviti da `/api/files/*` con controllo di visibilità |

Versione della webapp oggi: **2.33.0**; app mobile: **0.28.0**.

## Comandi

```bash
npm ci                       # dipendenze
npm run db:migrate:local     # migrazioni sul database locale (.wrangler/)
npm run dev                  # sviluppo (Vite + Worker)
npm test                     # test Vitest dentro workerd (database isolato per file)
npm run build                # typecheck + lint + test + build: deve passare prima di ogni push
npx wrangler d1 migrations list auratracker-db --remote   # stato delle migrazioni in produzione
```

Produzione: `https://auratracker.it` (anche `https://auratracker.fredduzinthahouse.workers.dev`). Si controlla con `curl …/api/version`.

## Versioni

A ogni rilascio:

- aggiorna `version` in `package.json`, scegliendo il numero **dopo** l'ultimo `git pull` (l'altro PC pubblica spesso; ricontrolla anche prima del commit);
- aggiungi la voce in cima a `src/client/changelog.ts`; **ogni voce comincia con un'emoji** (anche `APP_CHANGELOG` dell'app; dal 2026-12-08);
- **a ogni aggiornamento importante manda il banner delle novità nel feed** (dalla 2.31.1): `src/shared/announcement.ts` (vale anche per l'app), nuova `key`, titolo e voci con le modifiche fatte;
- **aggiorna la documentazione nello stesso commit**, anche per i rilasci piccoli: la versione qui sopra e nel titolo di [docs/regole-del-gioco.md](docs/regole-del-gioco.md), e regole, meccanismi e file nuovi (con «dalla x.y.z») nel file `docs/` giusto. Questo CLAUDE.md cambia solo per regole di lavoro e indice: **tienilo sotto le 100 righe**;
- l'app mobile ha versioni sue (vedi [docs/app-mobile.md](docs/app-mobile.md));
- tieni il README allineato quando cambiano regole o migrazioni.

## Test

- Helper in `test/helpers.ts`: `newUser()`, `circle(n)` (n utenti già amici), `befriend(...)`, `createPost(autore, targetId, valore)`, `auraOf(userId)`.
- `test/migration.test.ts` simula dati vecchi e riesegue le query delle migrazioni 0007–0010.
- Niente `test.only` o `test.skip` nei commit.
