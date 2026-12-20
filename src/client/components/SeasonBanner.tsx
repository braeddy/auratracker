import { Link } from "react-router";
import { endsInLabel } from "../../shared/seasons";
import { useSeasonStatus } from "../../common/seasons";
import { useNow } from "../lib/time";
import { ChevronRightIcon } from "./icons";

/**
 * Stagioni nella Home (dalla 2.27.0): a fine stagione l'invito ad aprire il bilancio, finché non lo apri;
 * nell'ultima settimana il conto alla rovescia. Il resto del tempo niente.
 */
export function SeasonBanner() {
  const status = useSeasonStatus();
  const now = useNow();
  const s = status.data;
  if (!s) return null;
  if (s.unseenRecap) {
    const r = s.unseenRecap;
    return (
      <Link
        to={`/stagione/${r.id}`}
        className="hero-surface animate-rise-in mb-4 flex items-center gap-3 rounded-2xl p-4 transition-transform duration-300 ease-spring active:scale-[.98]"
      >
        <span className="text-[2rem] leading-none" aria-hidden>
          {r.emoji}
        </span>
        <span className="min-w-0 flex-1">
          <span className="block font-bold text-white">{r.name} è finita!</span>
          <span className="block text-sm text-white/80">Guarda com'è andata: la tua aura, il tuo posto, i tuoi momenti.</span>
        </span>
        <ChevronRightIcon className="size-5 shrink-0 text-white/75" />
      </Link>
    );
  }
  if (s.finalWeek && s.season.endsAt !== null) {
    return (
      <Link to="/classifica" className="glass mb-4 flex items-center gap-3 rounded-2xl p-4 transition-transform duration-300 ease-spring active:scale-[.98]">
        <span className="text-[1.75rem] leading-none" aria-hidden>
          🔥
        </span>
        <span className="min-w-0 flex-1">
          <span className="block font-bold">Settimana finale di {s.season.name}</span>
          <span className="block text-sm text-muted">{endsInLabel(s.season.endsAt, now)}: poi l'aura riparte da zero e arrivano i premi.</span>
        </span>
        <ChevronRightIcon className="size-5 shrink-0 text-muted" />
      </Link>
    );
  }
  return null;
}
