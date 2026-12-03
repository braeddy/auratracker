import { useState } from "react";
import { openTutorial } from "../lib/tutorial";
import { CloseIcon } from "./icons";

/** Annuncio dell'ultima versione: compare nella Home finché non lo chiudi con la croce, poi mai più (su questo dispositivo). */
const KEY = "aura:annuncio:1.5.0";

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
      aria-label="Novità della versione 1.5"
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
        Novità · versione 1.5 ✨
      </p>
      <h2 className="mt-1 text-lg leading-snug font-bold">
        Come funziona AuraTracker
      </h2>
      <ul className="mt-2 space-y-1 text-base leading-snug">
        <li>
          🧭 Un tutorial di pochi passi spiega amici, post, aura, profilo e
          gruppi.
        </li>
        <li>
          ⚙️ Puoi rivederlo quando vuoi da «Modifica profilo» → «Come funziona».
        </li>
        <li>
          🖼️ Nel profilo i post sono in griglia, e la Home ora è solo il feed.
        </li>
      </ul>
      <button
        type="button"
        onClick={() => {
          close();
          openTutorial();
        }}
        className="mt-3 inline-flex min-h-11 items-center font-semibold text-brand-ink"
      >
        Guarda il tutorial →
      </button>
    </section>
  );
}
