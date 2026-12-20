import { Link } from "react-router";
import type { LeaderboardEntry, SeasonStatus } from "../../shared/types";
import { splitLeaderboard } from "../../shared/leaderboard";
import { endsInLabel } from "../../shared/seasons";
import { useSeasonStatus } from "../../common/seasons";
import { useLeaderboard } from "../../common/stats";
import { AuraNumber } from "../components/AuraNumber";
import { Avatar } from "../components/Avatar";
import { Hero, HeroLabel } from "../components/Hero";
import { ArrowDownIcon, ArrowUpIcon } from "../components/icons";
import { EmptyState, ErrorBox, Page, Section, Spinner, TopBar, cx } from "../components/ui";
import { useCurrentUser } from "../lib/currentUser";
import { useNow } from "../lib/time";
import { UserName } from "../components/Badges";

/**
 * Andamento rispetto a 7 giorni fa, piccolo sotto l'aura: solo la freccia col numero (mai solo il colore),
 * con la frase intera per chi usa il lettore di schermo. Niente se è allo stesso posto o se 7 giorni fa
 * non era in classifica (dalla 2.17.1: «Nuovo» e «stesso posto» non piacevano all'utente).
 */
function Trend({ e }: { e: LeaderboardEntry }) {
  if (e.weekAgoRank === null) return null;
  const diff = e.weekAgoRank - e.rank;
  if (diff === 0) return null;
  const up = diff > 0;
  const n = Math.abs(diff);
  return (
    <span className={cx("inline-flex items-center gap-0.5 text-xs font-bold tabular-nums", up ? "text-up-ink" : "text-down-ink")} aria-label={up ? `Sale di ${n}` : `Scende di ${n}`}>
      {up ? <ArrowUpIcon className="size-3.5" strokeWidth={2.8} /> : <ArrowDownIcon className="size-3.5" strokeWidth={2.8} />}
      {n}
    </span>
  );
}

/** Una riga della classifica: posizione (o emoji), foto, nome, aura e andamento. */
function Row({ e, mine, badge }: { e: LeaderboardEntry; mine: boolean; badge?: { emoji: string; label: string } }) {
  return (
    <Link
      to={`/u/${e.user.id}`}
      className={cx("flex min-h-16 items-center gap-3 px-4 py-3 hover:bg-fill/60 active:bg-fill", mine && "bg-brand-soft/60")}
    >
      <span className="w-7 shrink-0 text-center text-lg font-extrabold text-muted tabular-nums">{badge ? <span aria-hidden>{badge.emoji}</span> : e.rank}</span>
      <Avatar user={e.user} size={40} frame={e.frame} />
      <span className="min-w-0 flex-1">
        <span className="block truncate font-semibold">
          <UserName user={e.user} /> {mine && <span className="font-normal text-muted">(tu)</span>}
        </span>
        {badge && (
          <span className="block text-sm text-muted">
            {badge.label} · {e.rank}°
          </span>
        )}
      </span>
      <span className="flex max-w-[45%] shrink-0 flex-col items-end">
        <AuraNumber value={e.aura} colored compact className="text-lg" />
        <Trend e={e} />
      </span>
    </Link>
  );
}

/**
 * La stagione in corso in cima al podio (dalla 2.27.0): nome e quanto manca alla fine. Nell'ultima settimana
 * il conto alla rovescia si colora.
 */
function SeasonLine({ status }: { status: SeasonStatus }) {
  const { season, finalWeek } = status;
  const now = useNow();
  return (
    <p className="mb-3 flex items-center justify-between gap-3 text-sm font-semibold">
      <span className="text-white">
        {season.emoji} {season.name}
      </span>
      {season.endsAt !== null && (
        <span className={finalWeek ? "rounded-full bg-hero-warn px-2.5 py-0.5 text-white" : "text-white/75"}>
          {finalWeek && "🔥 "}
          {endsInLabel(season.endsAt, now)}
        </span>
      )}
    </p>
  );
}

const PODIUM = [
  { place: 2, medal: "🥈", avatar: 52 },
  { place: 1, medal: "👑", avatar: 68 },
  { place: 3, medal: "🥉", avatar: 52 },
];

/** Nell'ordine della classifica (dalla 2.18.1): l'ultimo in fondo. Con meno di 3 peggiori si parte dalla fine. */
const WORST = [
  { emoji: "😬", label: "Terzultimo" },
  { emoji: "🤡", label: "Penultimo" },
  { emoji: "💀", label: "Ultimo posto" },
];

/**
 * Classifica tra te e i tuoi amici (dalla 2.0.0; rifatta nella 2.17.0, «troppo confusionaria»):
 * il podio, poi chi sta in mezzo e in fondo i tre peggiori, ognuno una volta sola.
 */
export function LeaderboardPage() {
  const me = useCurrentUser();
  const lb = useLeaderboard();
  const alone = lb.data !== undefined && lb.data.length <= 1;
  const parts = lb.data ? splitLeaderboard(lb.data) : null;
  const myRank = lb.data?.find((e) => e.user.id === me.id)?.rank;
  const status = useSeasonStatus();

  return (
    <>
      <TopBar large title="Classifica" />
      <Page className="pt-0">
        {lb.isPending && (
          <div className="grid place-items-center py-10 text-brand-ink">
            <Spinner />
          </div>
        )}
        {lb.isError && <ErrorBox error={lb.error} onRetry={() => void lb.refetch()} />}
        {alone && (
          <EmptyState emoji="🏆" title="Ancora nessun amico">
            Qui gareggi con i tuoi amici: chi ha più aura sale sul podio.{" "}
            <Link to="/amici" className="font-semibold text-brand-ink">
              Trova amici
            </Link>
          </EmptyState>
        )}
        {lb.data && parts && !alone && (
          <>
            <Hero>
              {status.data && <SeasonLine status={status.data} />}
              <div className="flex items-baseline justify-between gap-3">
                <HeroLabel>Il podio</HeroLabel>
                {myRank !== undefined && (
                  <span className="text-sm font-semibold text-white/75">
                    Tu sei {myRank}° su {lb.data.length}
                  </span>
                )}
              </div>
              <div className="mt-4 grid grid-cols-3 items-end gap-2">
                {PODIUM.map(({ place, medal, avatar }) => {
                  const e = parts.podium[place - 1];
                  if (!e) return <div key={place} />;
                  const first = place === 1;
                  return (
                    <Link
                      key={place}
                      to={`/u/${e.user.id}`}
                      aria-label={`${place}° posto, ${e.user.displayName}`}
                      className={cx("flex min-w-0 flex-col items-center rounded-2xl px-1.5 text-center", first ? "bg-white/14 py-4" : "bg-white/8 py-3")}
                    >
                      <span className={cx("leading-none", first ? "text-[1.75rem]" : "text-[1.375rem]")} aria-hidden>
                        {medal}
                      </span>
                      <Avatar user={e.user} size={avatar} frame={e.frame} className={cx("mt-2 ring-4", first ? "ring-hero-accent" : "ring-white/20")} />
                      <span className="mt-2 w-full truncate font-semibold">
                        {e.user.id === me.id ? "Tu" : e.user.displayName.split(" ")[0]}
                      </span>
                      <AuraNumber value={e.aura} colored compact className={cx("w-full font-bold", first ? "text-[1.25rem]" : "text-base")} />
                    </Link>
                  );
                })}
              </div>
            </Hero>

            {parts.middle.length > 0 && (
              <Section title="Classifica">
                <div className="divide-y divide-line overflow-hidden rounded-2xl bg-card">
                  {parts.middle.map((e) => (
                    <Row key={e.user.id} e={e} mine={e.user.id === me.id} />
                  ))}
                </div>
              </Section>
            )}

            {parts.worst.length > 0 && (
              <Section title="I peggiori">
                <div className="divide-y divide-line overflow-hidden rounded-2xl bg-card ring-1 ring-down-ink/25">
                  {parts.worst.map((e, i) => (
                    <Row key={e.user.id} e={e} mine={e.user.id === me.id} badge={WORST[WORST.length - parts.worst.length + i]} />
                  ))}
                </div>
              </Section>
            )}

            <p className="px-1 text-sm text-muted">
              Tu e tutti i tuoi amici, per l'aura di questa stagione. Le frecce confrontano con 7 giorni fa; la cornice intorno alla
              foto è la fascia della stagione scorsa.
            </p>
          </>
        )}
      </Page>
    </>
  );
}
