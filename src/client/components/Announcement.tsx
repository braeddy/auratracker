import { useState } from "react";
import { Link } from "react-router";
import { CloseIcon } from "./icons";

/** Annuncio dell'ultima versione: compare nella Home finché non lo chiudi con la croce, poi mai più (su questo dispositivo). */
const KEY = "aura:annuncio:1.2.0";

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
    <section aria-label="Novità della versione 1.2" className="animate-rise-in relative mb-6 rounded-2xl bg-brand-soft p-4 pr-14">
      <button
        type="button"
        onClick={close}
        aria-label="Chiudi l'annuncio"
        className="absolute top-2 right-2 grid size-11 place-items-center rounded-full text-brand-ink transition-transform duration-300 ease-spring active:scale-90"
      >
        <CloseIcon className="size-5" />
      </button>
      <p className="text-sm font-semibold text-brand-ink">Novità · versione 1.2 🔄</p>
      <h2 className="mt-1 text-lg leading-snug font-bold">Si riparte tutti da zero!</h2>
      <ul className="mt-2 space-y-1 text-base leading-snug">
        <li>🔄 L'aura di tutti è tornata a 0: nuova stagione, stesse possibilità per tutti.</li>
        <li>📦 I post di prima restano come ricordo, con l'aura che avevano, ma non contano più.</li>
        <li>🎯 Su ogni post puoi dare da −10.000 a +10.000 aura.</li>
        <li>✨ Sui post dei tuoi amici l'aura la dai direttamente, e puoi cambiarla quando vuoi.</li>
      </ul>
      <Link to="/amici" className="mt-3 inline-flex min-h-11 items-center font-semibold text-brand-ink">
        Trova i tuoi amici →
      </Link>
    </section>
  );
}
