import { Link } from "react-router";
import { Block, LegalFooter, LegalHeader, PRIVACY_EMAIL as SUPPORT_EMAIL } from "./PrivacyPage";

/**
 * /supporto — aiuto e contatti (dalla 2.25.0), pubblica come privacy e termini. App Store Connect chiede un
 * «URL di supporto» con un modo per contattare chi gestisce l'app: è questa pagina (https://auratracker.it/supporto).
 */
export function SupportPage() {
  const mail = (
    <a href={`mailto:${SUPPORT_EMAIL}`} className="font-semibold text-brand-ink">
      {SUPPORT_EMAIL}
    </a>
  );
  return (
    <main className="pt-safe pb-safe mx-auto w-full max-w-2xl px-4 py-6">
      <LegalHeader title="Supporto" />

      <div className="space-y-3">
        <Block title="Scrivici">
          <p>
            Per domande, problemi o segnalazioni urgenti scrivi a {mail}. Indica il tuo username e, se puoi, il telefono e la versione
            dell'app (la trovi in Modifica profilo → Versione e novità). Rispondiamo di solito entro un giorno.
          </p>
        </Block>

        <Block title="Come si gioca">
          <p>
            Racconti cosa ha combinato un amico (o tu) e gli dai o togli aura. Gli altri amici possono aggiungere la loro, reagire e
            commentare. Vedi solo i post delle persone di cui sei amico, e la classifica è solo tra amici.
          </p>
        </Block>

        <Block title="Qualcosa non va bene">
          <p>
            Ogni post, commento e profilo ha <strong>«Segnala»</strong>: lo controlliamo entro 24 ore. Dal profilo di una persona puoi
            anche <strong>bloccarla</strong>. Se sei in una foto o in un video di un post, il post aspetta il tuo sì prima di uscire, e
            puoi togliere le foto anche dopo. Le regole sono nei{" "}
            <Link to="/termini" className="font-semibold text-brand-ink">
              Termini d'uso
            </Link>
            .
          </p>
        </Block>

        <Block title="Ho dimenticato la password">
          <p>
            Se avevi confermato un'email,{" "}
            <Link to="/password-dimenticata" className="font-semibold text-brand-ink">
              chiedi il link per sceglierne una nuova
            </Link>
            . Se sei ancora dentro, aggiungila adesso da Impostazioni → Email. Altrimenti scrivici con il tuo username: dopo un controllo ti
            aiutiamo a rientrare.
          </p>
        </Block>

        <Block title="Eliminare l'account">
          <p>
            Dall'app o dal sito: Profilo → Modifica profilo → <strong>Elimina account</strong>, con la password per conferma. Spariscono
            subito profilo, post, commenti, foto e video. Se non riesci ad accedere, scrivici e lo eliminiamo noi. Cosa teniamo e
            perché è spiegato nell'
            <Link to="/privacy" className="font-semibold text-brand-ink">
              informativa privacy
            </Link>
            .
          </p>
        </Block>
      </div>

      <LegalFooter />
    </main>
  );
}
