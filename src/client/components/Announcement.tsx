import { useState } from "react";
import { Link } from "react-router";
import { CloseIcon } from "./icons";

/** Annuncio dell'ultima versione: compare nella Home finché non lo chiudi con la croce, poi mai più (su questo dispositivo). */
const KEY = "aura:annuncio:1.1.0";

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
    <section aria-label="Novità della versione 1.1" className="animate-rise-in relative mb-6 rounded-2xl bg-brand-soft p-4 pr-14">
      <button
        type="button"
        onClick={close}
        aria-label="Chiudi l'annuncio"
        className="absolute top-2 right-2 grid size-11 place-items-center rounded-full text-brand-ink transition-transform duration-300 ease-spring active:scale-90"
      >
        <CloseIcon className="size-5" />
      </button>
      <p className="text-sm font-semibold text-brand-ink">Novità · versione 1.1 ✨</p>
      <h2 className="mt-1 text-lg leading-snug font-bold">Addio votazioni: l'aura la dai tu, subito</h2>
      <ul className="mt-2 space-y-1 text-base leading-snug">
        <li>✨ Su ogni post sui tuoi amici aggiungi (o togli) aura direttamente: si somma subito al loro totale.</li>
        <li>✏️ La tua aura su un post puoi cambiarla o toglierla quando vuoi.</li>
        <li>👀 Si vede tutto: chi ha dato quanta aura.</li>
        <li>🏠 Nella Home i post dei tuoi amici, col «+» ne scrivi uno nuovo.</li>
        <li>🏆 Un'aura sola per persona e le classifiche dei gruppi.</li>
      </ul>
      <Link to="/amici" className="mt-3 inline-flex min-h-11 items-center font-semibold text-brand-ink">
        Trova i tuoi amici →
      </Link>
    </section>
  );
}
