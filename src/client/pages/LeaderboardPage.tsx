import { Link } from "react-router";
import type { LeaderboardEntry } from "../../shared/types";
import { useLeaderboard } from "../api/stats";
import { AuraNumber } from "../components/AuraNumber";
import { Avatar } from "../components/Avatar";
import { Hero, HeroLabel } from "../components/Hero";
import { ArrowDownIcon, ArrowUpIcon } from "../components/icons";
import { EmptyState, ErrorBox, Page, Section, Spinner, TopBar, cx } from "../components/ui";
import { useCurrentUser } from "../lib/currentUser";

/** Andamento rispetto a 7 giorni fa: sempre icona + parola, mai solo il colore. */
function Trend({ e }: { e: LeaderboardEntry }) {
  if (e.weekAgoRank === null) return <span className="text-sm text-muted">Nuovo</span>;
  const diff = e.weekAgoRank - e.rank;
  if (diff === 0) return <span className="text-sm text-muted">Stesso posto</span>;
  const up = diff > 0;
  return (
    <span className={cx("inline-flex items-center gap-0.5 text-sm font-semibold", up ? "text-up-ink" : "text-down-ink")}>
      {up ? <ArrowUpIcon className="size-4" strokeWidth={2.6} /> : <ArrowDownIcon className="size-4" strokeWidth={2.6} />}
      {up ? `Sale di ${diff}` : `Scende di ${-diff}`}
    </span>
  );
}

const PODIUM = [
  { place: 2, height: "h-16", medal: "🥈", avatar: 56 },
  { place: 1, height: "h-24", medal: "👑", avatar: 72 },
  { place: 3, height: "h-10", medal: "🥉", avatar: 56 },
];

/** Classifica tra te e i tuoi amici (dalla 2.0.0, al posto dei gruppi). */
export function LeaderboardPage() {
  const me = useCurrentUser();
  const lb = useLeaderboard();
  const alone = lb.data !== undefined && lb.data.length <= 1;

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
        {lb.data && !alone && (
          <>
            <Hero className="pb-0">
              <HeroLabel>Il podio</HeroLabel>
              <div className="mt-4 grid grid-cols-3 items-end gap-2">
                {PODIUM.map(({ place, height, medal, avatar }) => {
                  const e = lb.data[place - 1];
                  if (!e) return <div key={place} />;
                  return (
                    <Link key={place} to={`/u/${e.user.id}`} className="flex min-w-0 flex-col items-center text-center">
                      <span className="text-[1.5rem] leading-none">{medal}</span>
                      <Avatar user={e.user} size={avatar} className={cx("mt-1 ring-4", place === 1 ? "ring-hero-accent" : "ring-white/20")} />
                      <span className="mt-2 w-full truncate font-semibold">{e.user.displayName.split(" ")[0]}</span>
                      <AuraNumber value={e.aura} colored compact className={cx("w-full", place === 1 ? "text-[1.25rem]" : "text-base")} />
                      <div className={cx("mt-2 grid w-full place-items-center rounded-t-2xl bg-white/10 text-[1.75rem] font-extrabold text-white/80", height)}>{place}</div>
                    </Link>
                  );
                })}
              </div>
            </Hero>

            <Section title="Classifica completa">
              <div className="divide-y divide-line overflow-hidden rounded-2xl bg-card">
                {lb.data.map((e) => (
                  <Link
                    key={e.user.id}
                    to={`/u/${e.user.id}`}
                    className={cx("flex min-h-16 items-center gap-3 px-4 py-3 hover:bg-fill/60 active:bg-fill", e.user.id === me.id && "bg-brand-soft/60")}
                  >
                    <span className="w-6 shrink-0 text-center text-lg font-extrabold text-muted tabular-nums">{e.rank}</span>
                    <Avatar user={e.user} size={40} />
                    <span className="min-w-0 flex-1">
                      <span className="block font-semibold break-words">
                        {e.user.displayName} {e.user.id === me.id && <span className="font-normal text-muted">(tu)</span>}
                      </span>
                      <Trend e={e} />
                    </span>
                    <AuraNumber value={e.aura} colored className="max-w-[45%] text-right text-lg" />
                  </Link>
                ))}
              </div>
              <p className="mt-2 px-1 text-sm text-muted">Tu e tutti i tuoi amici, per aura totale. Le frecce confrontano con 7 giorni fa.</p>
            </Section>
          </>
        )}
      </Page>
    </>
  );
}
