import type { ReactNode } from "react";
import { Link, useLocation, useNavigate } from "react-router";
import { BackIcon } from "../components/icons";
import { Wordmark } from "../components/Wordmark";
import { DELETED_ITEMS } from "./DeleteAccountPage";

/** Titolare e contatto (scelti dall'utente, 2.15.0). Se cambiano, aggiorna anche l'app (link a /privacy). */
export const PRIVACY_OWNER = "Francesco Frediani";
/** Contatto per privacy, termini e supporto: support@auratracker.it dalla 2.25.0 (prima la mail personale). */
export const PRIVACY_EMAIL = "support@auratracker.it";
export const UPDATED = "22 dicembre 2026";

export function Block({ title, children }: { title: string; children: ReactNode }) {
  return (
    <section className="space-y-2 rounded-2xl bg-card p-4">
      <h2 className="text-lg font-bold">{title}</h2>
      <div className="space-y-2 text-base text-ink/85">{children}</div>
    </section>
  );
}

/** Freccia indietro, nome dell'app, titolo e data: uguale per privacy e termini. */
export function LegalHeader({ title }: { title: string }) {
  const navigate = useNavigate();
  // aperta da un link esterno non c'è una pagina «prima» nell'app: si va alla Home (o alla landing)
  const canGoBack = useLocation().key !== "default";
  return (
    <>
      <div className="mb-6 flex items-center gap-2">
        <button
          type="button"
          onClick={() => (canGoBack ? navigate(-1) : navigate("/"))}
          aria-label="Indietro"
          className="-ml-2 grid size-11 place-items-center rounded-full hover:bg-ink/[.05]"
        >
          <BackIcon className="size-6" strokeWidth={2.4} />
        </button>
        <Link to="/" aria-label="AuraTracker">
          <Wordmark className="text-2xl" />
        </Link>
      </div>
      <h1 className="text-[2rem] leading-tight font-extrabold">{title}</h1>
      <p className="mt-1 mb-6 text-sm text-muted">Ultimo aggiornamento: {UPDATED}</p>
    </>
  );
}

/** Piede delle pagine legali, con il link all'altra. */
export function LegalFooter() {
  return (
    <footer className="mt-8 flex flex-col items-center gap-1 text-center">
      <Wordmark className="text-xl" />
      <p className="text-sm text-muted">Il gioco dell'aura tra amici.</p>
      <p className="mt-2 flex gap-4 text-sm font-semibold">
        <Link to="/termini" className="text-brand-ink">
          Termini d'uso
        </Link>
        <Link to="/privacy" className="text-brand-ink">
          Privacy
        </Link>
        <Link to="/supporto" className="text-brand-ink">
          Supporto
        </Link>
      </p>
    </footer>
  );
}

/**
 * /privacy — informativa sulla privacy (dalla 2.15.0), pubblica: la leggono anche gli ospiti e la chiedono
 * gli store. L'app la apre dall'indirizzo https://auratracker.it/privacy. Se cambia cosa si raccoglie, aggiornala.
 */
export function PrivacyPage() {
  return (
    <main className="pt-safe pb-safe mx-auto w-full max-w-2xl px-4 py-6">
      <LegalHeader title="Informativa sulla privacy" />
      <div className="space-y-3">
        <Block title="Chi tratta i tuoi dati">
          <p>
            AuraTracker (sito auratracker.it e app per iPhone e Android) è gestito da <strong>{PRIVACY_OWNER}</strong>, titolare del
            trattamento. Per qualsiasi domanda o richiesta scrivi a{" "}
            <a href={`mailto:${PRIVACY_EMAIL}`} className="font-semibold text-brand-ink">
              {PRIVACY_EMAIL}
            </a>
            .
          </p>
        </Block>

        <Block title="Quali dati raccogliamo">
          <ul className="list-disc space-y-1 pl-5">
            <li>
              <strong>Account:</strong> username, nome visualizzato, foto profilo (se la metti) e la password, salvata solo in forma
              cifrata (non leggibile nemmeno da noi).
            </li>
            <li>
              <strong>Email (facoltativa):</strong> solo se la aggiungi, per confermarla e per mandarti il link quando dimentichi la
              password. Non la vedono gli altri utenti, non la usiamo per pubblicità e la togli quando vuoi dalle Impostazioni.
            </li>
            <li>
              <strong>Quello che pubblichi:</strong> post, foto e video, l'aura che dai, commenti e reazioni.
            </li>
            <li>
              <strong>Amicizie:</strong> richieste inviate e ricevute, amici.
            </li>
            <li>
              <strong>Notifiche:</strong> le notifiche dell'app e, se le attivi, l'indirizzo tecnico che il browser o il telefono ci
              dà per inviarti le notifiche push.
            </li>
            <li>
              <strong>Dati tecnici:</strong> la sessione di accesso (un cookie tecnico nel browser, un codice nel portachiavi del
              telefono), l'indirizzo IP usato solo per limitare i tentativi e gli abusi, l'ultima
              versione dell'app che hai usato e i registri degli errori. Se l'app o il sito si rompono ci arriva da solo l'errore, con
              la schermata, la versione e il sistema: non diciamo chi sei né salviamo il tuo indirizzo IP insieme all'errore.
            </li>
            <li>
              <strong>Sul tuo dispositivo:</strong> le preferenze (tema, grandezza del testo…) restano lì e non ci vengono inviate.
            </li>
          </ul>
          <p>
            Dalle foto e dai video togliamo i metadati nascosti che il telefono scrive nel file, come la posizione GPS e il modello
            (nei video in formato WebM possono restare).
          </p>
          <p>Le foto e i video della galleria del telefono li vede solo l'app: ci arrivano soltanto quelli che scegli di pubblicare.</p>
        </Block>

        <Block title="Perché li usiamo">
          <p>
            Solo per far funzionare AuraTracker: mostrarti il feed, i profili, la classifica tra amici e le notifiche (esecuzione del
            servizio che chiedi iscrivendoti), e per tenerlo sicuro e senza abusi (legittimo interesse).
          </p>
          <p>
            <strong>Niente pubblicità, niente profilazione, niente cookie di tracciamento.</strong> I tuoi dati non vengono venduti né
            ceduti a nessuno.
          </p>
        </Block>

        <Block title="Chi li vede">
          <p>
            Il tuo profilo (nome, username, foto, aura) lo vede chi usa AuraTracker; i post li vedono l'autore, le persone del post e
            i loro amici. Chi non è tuo amico vede il tuo profilo come privato, senza i post.
          </p>
          <p>
            Il piccolo team che gestisce l'app vede statistiche d'uso e, per assistenza e sicurezza, gli elenchi degli iscritti; riceve
            un avviso con nome e username quando qualcuno si iscrive.
          </p>
          <p>
            Quando segnali un post, un commento o una persona, il team vede la segnalazione, chi l'ha fatta e una copia del testo
            segnalato, con le foto e i video del post, per decidere se toglierlo. Chi è segnalato non sa chi l'ha segnalato. Le persone che blocchi lo sai solo tu.
          </p>
        </Block>

        <Block title="Controllo automatico delle foto">
          <p>
            Prima che escano, le foto dei post e le foto profilo le guarda un programma di intelligenza artificiale che gira sui server
            di Cloudflare: cerca solo nudità e violenza esplicite, non riconosce le persone. Una foto chiaramente esplicita non si
            carica; se il programma ha un dubbio la foto esce, ma il team la riceve da controllare. Cloudflare non conserva le foto
            dopo il controllo e non le usa per addestrare i modelli. Se pensi che si sia sbagliato, scrivici.
          </p>
        </Block>

        <Block title="A chi ci appoggiamo">
          <ul className="list-disc space-y-1 pl-5">
            <li>
              <strong>Cloudflare</strong>: ospita il sito, il database e i file, e fa il controllo automatico delle foto (responsabile del trattamento).
            </li>
            <li>
              <strong>Resend</strong>: spedisce le email dell'account, quindi riceve il tuo indirizzo e lo username, solo se aggiungi l'email.
            </li>
            <li>
              <strong>Apple e Google</strong> (e i servizi push dei browser): consegnano le notifiche push, se le attivi.
            </li>
            <li>
              <strong>Telegram</strong>: lo usa il team per gli avvisi interni (iscrizioni, errori, statistiche).
            </li>
          </ul>
          <p>Alcuni di questi servizi possono trattare i dati anche fuori dall'Unione europea, con le garanzie previste dal GDPR.</p>
        </Block>

        <Block title="Per quanto tempo">
          <p>
            Finché hai l'account. La sessione scade dopo 30 giorni senza uso, i registri degli errori si cancellano dopo 30 giorni e
            le foto caricate ma mai pubblicate vengono tolte da sole. I link mandati per email scadono dopo un'ora (password) o 24 ore (conferma).
          </p>
        </Block>

        <Block title="Eliminare l'account">
          <p>
            Puoi eliminare l'account quando vuoi, dal sito o dall'app: <strong>Modifica profilo → Account → Elimina account</strong>,
            confermando con la password. Spariscono subito e per sempre:
          </p>
          <ul className="list-disc space-y-1 pl-5">
            {DELETED_ITEMS.map((item) => (
              <li key={item}>{item}</li>
            ))}
          </ul>
          <p>
            Se non riesci ad accedere, scrivi a{" "}
            <a href={`mailto:${PRIVACY_EMAIL}`} className="font-semibold text-brand-ink">
              {PRIVACY_EMAIL}
            </a>{" "}
            dall'indirizzo che preferisci indicando il tuo username.
          </p>
        </Block>

        <Block title="I tuoi diritti">
          <p>
            Puoi chiedere di accedere ai tuoi dati, correggerli, cancellarli, averne una copia, limitarne l'uso o opporti, scrivendo a{" "}
            <a href={`mailto:${PRIVACY_EMAIL}`} className="font-semibold text-brand-ink">
              {PRIVACY_EMAIL}
            </a>
            . Nome, username e foto li cambi da solo in «Modifica profilo». Puoi anche presentare reclamo al Garante per la
            protezione dei dati personali (garanteprivacy.it).
          </p>
          <p>Per iscriversi bisogna avere almeno 14 anni: alla registrazione lo si conferma con una casella. Se scopriamo che un account è di una persona più giovane, lo eliminiamo.</p>
        </Block>
      </div>

      <LegalFooter />
    </main>
  );
}
