import { useState } from "react";
import { Link } from "react-router";
import { CloseIcon } from "./icons";

/** Annuncio dell'ultima versione: compare nella Home finché non lo chiudi con la croce, poi mai più (su questo dispositivo). */
const KEY = "aura:annuncio:2.27.0";

function seen() {
  try {
    return localStorage.getItem(KEY) === "1";
  } catch {
    return false;
  }
}

/** Chi si è appena registrato vede già il tutorial: l'annuncio per lui non serve. */
export function markAnnouncementSeen() {
  try {
    localStorage.setItem(KEY, "1");
  } catch {
    // pazienza
  }
}

export function Announcement() {
  const [hidden, setHidden] = useState(seen);
  if (hidden) return null;
  const close = () => {
    markAnnouncementSeen();
    setHidden(true);
  };
  return (
    <section
      aria-label="Novità della versione 2.27"
      className="animate-rise-in relative mb-6 rounded-2xl bg-brand-soft p-4 pr-14"
    >
      <button
        type="button"
        onClick={close}
        aria-label="Chiudi l'annuncio"
        className="absolute top-2 right-2 grid size-11 place-items-center rounded-full text-brand-ink transition-transform duration-300 ease-spring active:scale-90"
      >
        <CloseIcon className="size-5" />
      </button>
      <p className="text-sm font-semibold text-brand-ink">
        Novità · versione 2.27 ✨
      </p>
      <h2 className="mt-1 text-lg leading-snug font-bold">
        Arrivano le stagioni dell'aura
      </h2>
      <ul className="mt-2 space-y-1 text-base leading-snug">
        <li>
          🍂 Ogni 3 mesi l'aura di tutti riparte da zero: Autunno 2026 finisce
          a Capodanno, a mezzanotte.
        </li>
        <li>
          🏆 Chi chiude con tanta aura vince una fascia (🥉 🥈 🥇 💎): trofeo
          nel profilo e cornice intorno alla foto.
        </li>
        <li>
          🎁 A fine stagione arriva il tuo bilancio, a schermate come le storie.
        </li>
      </ul>
      <Link
        to="/classifica"
        onClick={close}
        className="mt-3 inline-flex min-h-11 items-center font-semibold text-brand-ink"
      >
        Vedi quanto manca →
      </Link>
    </section>
  );
}
