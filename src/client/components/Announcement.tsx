import { useState } from "react";
import { Link } from "react-router";
import { CloseIcon } from "./icons";

/** Annuncio di una nuova versione: compare nella Home finché non lo chiudi con la croce, poi mai più (su questo dispositivo). */
const KEY = "aura:annuncio:1.0.0";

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
    <section aria-label="Novità della versione 1.0" className="animate-rise-in relative mb-6 rounded-2xl bg-brand-soft p-4 pr-14">
      <button
        type="button"
        onClick={close}
        aria-label="Chiudi l'annuncio"
        className="absolute top-2 right-2 grid size-11 place-items-center rounded-full text-brand-ink transition-transform duration-300 ease-spring active:scale-90"
      >
        <CloseIcon className="size-5" />
      </button>
      <p className="text-sm font-semibold text-brand-ink">Novità · versione 1.0 🎉</p>
      <h2 className="mt-1 text-lg leading-snug font-bold">AuraTracker ora è il social dell'aura tra amici</h2>
      <ul className="mt-2 space-y-1 text-base leading-snug">
        <li>🏠 Qui nella Home trovi i post scritti dai tuoi amici o su di loro.</li>
        <li>➕ Col «+» scegli un amico, proponi l'aura e racconta cosa è successo.</li>
        <li>🗳️ Votano in segreto gli amici della persona.</li>
        <li>✨ Hai un'aura sola: i punti dei tuoi gruppi sono stati sommati.</li>
        <li>🏆 I gruppi restano, come classifiche.</li>
      </ul>
      <Link to="/amici" className="mt-3 inline-flex min-h-11 items-center font-semibold text-brand-ink">
        Trova i tuoi amici →
      </Link>
    </section>
  );
}
