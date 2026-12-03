import { useState } from "react";
import { Link } from "react-router";
import { CloseIcon } from "./icons";

/** Annuncio dell'ultima versione: compare nella Home finché non lo chiudi con la croce, poi mai più (su questo dispositivo). */
const KEY = "aura:annuncio:1.4.0";

function seen() {
  try {
    return localStorage.getItem(KEY) === "1";
  } catch {
    return false;
  }
}

export function Announcement() {
  const [hidden, setHidden] = useState(seen);
  if (hidden) return null;
  const close = () => {
    try {
      localStorage.setItem(KEY, "1");
    } catch {
      // senza localStorage l'annuncio torna alla prossima apertura: pazienza
    }
    setHidden(true);
  };
  return (
    <section aria-label="Novità della versione 1.4" className="animate-rise-in relative mb-6 rounded-2xl bg-brand-soft p-4 pr-14">
      <button
        type="button"
        onClick={close}
        aria-label="Chiudi l'annuncio"
        className="absolute top-2 right-2 grid size-11 place-items-center rounded-full text-brand-ink transition-transform duration-300 ease-spring active:scale-90"
      >
        <CloseIcon className="size-5" />
      </button>
      <p className="text-sm font-semibold text-brand-ink">Novità · versione 1.4 ✨</p>
      <h2 className="mt-1 text-lg leading-snug font-bold">Nuovo profilo, aura più preziosa</h2>
      <ul className="mt-2 space-y-1 text-base leading-snug">
        <li>🎯 Su ogni post ora puoi dare da −1.000 a +1.000 aura: ogni punto conta di più.</li>
        <li>👤 Il profilo è tutto nuovo: amici, post su di te, post che hai scritto e la tua aura nel tempo.</li>
        <li>⚙️ Foto, nome e impostazioni li trovi in «Modifica profilo».</li>
      </ul>
      <Link to="/profilo" className="mt-3 inline-flex min-h-11 items-center font-semibold text-brand-ink">
        Guarda il tuo profilo →
      </Link>
    </section>
  );
}
