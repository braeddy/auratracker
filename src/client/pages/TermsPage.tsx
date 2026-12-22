import { Link } from "react-router";
import { Block, LegalFooter, LegalHeader, PRIVACY_EMAIL, PRIVACY_OWNER } from "./PrivacyPage";

/**
 * /termini — termini d'uso (dalla 2.16.0), pubblici come la privacy. Gli store chiedono, per le app in cui
 * gli utenti pubblicano contenuti, regole chiare con «tolleranza zero» per i contenuti offensivi, un modo per
 * segnalare e bloccare e l'impegno a intervenire entro 24 ore. L'app li apre da https://auratracker.it/termini.
 */
export function TermsPage() {
  const mail = (
    <a href={`mailto:${PRIVACY_EMAIL}`} className="font-semibold text-brand-ink">
      {PRIVACY_EMAIL}
    </a>
  );
  return (
    <main className="pt-safe pb-safe mx-auto w-full max-w-2xl px-4 py-6">
      <LegalHeader title="Termini d'uso" />

      <div className="space-y-3">
        <Block title="Cos'è AuraTracker">
          <p>
            Un gioco tra amici: racconti cosa ha combinato qualcuno e gli amici gli danno o tolgono aura. Il servizio (sito
            auratracker.it e app per iPhone e Android) è gestito da <strong>{PRIVACY_OWNER}</strong> ed è gratuito. Creando
            l'account (spuntando la casella) confermi di avere almeno 14 anni e accetti questi termini e l'
            <Link to="/privacy" className="font-semibold text-brand-ink">
              informativa privacy
            </Link>
            .
          </p>
          <p>Per iscriversi bisogna avere almeno 14 anni (dalla registrazione lo si conferma con una casella).</p>
        </Block>

        <Block title="Le regole: tolleranza zero">
          <p>AuraTracker è uno scherzo tra amici, non un posto per ferire qualcuno. Non sono ammessi, in post, commenti, foto, video e profili:</p>
          <ul className="list-disc space-y-1 pl-5">
            <li>bullismo, umiliazioni, minacce o molestie, anche «per scherzo» se la persona non è d'accordo;</li>
            <li>insulti, odio o discriminazione (origine, religione, genere, orientamento, disabilità…);</li>
            <li>nudità, contenuti sessuali, violenza o autolesionismo;</li>
            <li>foto, video o dati personali di qualcuno senza il suo permesso;</li>
            <li>spam, truffe, account falsi o che si spacciano per altri, contenuti illegali.</li>
          </ul>
          <p>
            Un <strong>filtro automatico</strong> controlla i testi prima che escano (post, commenti, nomi e username) e blocca insulti
            d'odio, insulti sessuali, minacce e bestemmie. Anche le <strong>foto</strong> passano da un controllo automatico: quelle
            chiaramente esplicite (nudità o violenza) non si caricano, quelle dubbie le controlla il team.
          </p>
          <p>Chi non rispetta queste regole si vede togliere il contenuto e, nei casi gravi o ripetuti, eliminare l'account.</p>
        </Block>

        <Block title="Segnalare e bloccare">
          <p>
            Ogni post, commento e profilo ha <strong>«Segnala»</strong>: il team riceve subito la segnalazione e la controlla{" "}
            <strong>entro 24 ore</strong>, togliendo il contenuto se va contro le regole. Chi è segnalato non sa chi l'ha segnalato.
          </p>
          <p>
            Dal profilo di una persona puoi anche <strong>bloccarla</strong>: non sarete più amici, non vedrà i tuoi post né il tuo
            profilo, non potrà commentare né chiederti l'amicizia, e tu non vedrai i suoi. Puoi sbloccarla quando vuoi da Modifica
            profilo → Persone bloccate.
          </p>
          <p>Per qualcosa di urgente scrivi anche a {mail}.</p>
        </Block>

        <Block title="I tuoi contenuti">
          <p>
            Quello che pubblichi resta tuo. Pubblicandolo ci permetti di mostrarlo alle persone che possono vederlo (le persone del post
            e i loro amici) finché resta sull'app. Puoi eliminare i tuoi post e commenti quando vuoi; eliminando l'account sparisce tutto.
          </p>
          <p>Pubblica solo foto e video che puoi condividere, e pensa a come li vivrà chi c'è dentro.</p>
        </Block>

        <Block title="L'aura">
          <p>L'aura è un punteggio per gioco: non vale denaro, non si compra e non si vende.</p>
        </Block>

        <Block title="Il servizio">
          <p>
            Facciamo il possibile perché AuraTracker funzioni sempre, ma può avere interruzioni o errori e può cambiare nel tempo.
            Possiamo aggiornare questi termini: se le modifiche sono importanti lo diciamo nell'app.
          </p>
          <p>Per domande o problemi scrivi a {mail}.</p>
        </Block>
      </div>

      <LegalFooter />
    </main>
  );
}
