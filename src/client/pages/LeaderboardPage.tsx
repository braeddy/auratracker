import { Link } from "react-router";
import type { LeaderboardEntry } from "../../shared/types";
import { useLeaderboard } from "../api/stats";
import { AuraNumber } from "../components/AuraNumber";
import { Avatar } from "../components/Avatar";
import { ArrowDownIcon, ArrowUpIcon } from "../components/icons";
import { Card, EmptyState, ErrorBox, Spinner, cx } from "../components/ui";
import { useCurrentUser } from "../lib/currentUser";
import { GroupHeader, useGroupContext } from "./GroupLayout";

function Trend({ e }: { e: LeaderboardEntry }) {
  if (e.weekAgoRank === null) return <span className="text-[10px] font-bold text-aura-300">NUOVO</span>;
  const diff = e.weekAgoRank - e.rank;
  if (diff === 0) return <span className="text-xs text-ink-400" aria-label="Posizione invariata">–</span>;
  const up = diff > 0;
  return (
    <span className={cx("flex items-center text-xs font-bold", up ? "text-plus" : "text-minus")} aria-label={up ? `Salito di ${diff}` : `Sceso di ${-diff}`}>
      {up ? <ArrowUpIcon className="size-3.5" strokeWidth={3} /> : <ArrowDownIcon className="size-3.5" strokeWidth={3} />}
      {Math.abs(diff)}
    </span>
  );
}

const PODIUM = [
  { place: 2, height: "h-20", medal: "🥈", ring: "ring-zinc-300/60" },
  { place: 1, height: "h-28", medal: "👑", ring: "ring-gold-400" },
  { place: 3, height: "h-14", medal: "🥉", ring: "ring-amber-700/70" },
];

export function LeaderboardPage() {
  const { group } = useGroupContext();
  const me = useCurrentUser();
  const lb = useLeaderboard(group.id);

  return (
    <>
      <GroupHeader group={group} />
      <main className="px-safe space-y-4 py-3">
        {lb.isPending && (
          <div className="grid place-items-center py-10 text-aura-400">
            <Spinner />
          </div>
        )}
        {lb.isError && <ErrorBox error={lb.error} onRetry={() => void lb.refetch()} />}
        {lb.data && lb.data.length === 0 && <EmptyState emoji="🏆" title="Nessun membro" />}
        {lb.data && lb.data.length > 0 && (
          <>
            <div className="grid grid-cols-3 items-end gap-2 pt-4">
              {PODIUM.map(({ place, height, medal, ring }) => {
                const e = lb.data[place - 1];
                if (!e) return <div key={place} />;
                return (
                  <Link key={place} to={`/g/${group.id}/m/${e.user.id}`} className="animate-rise flex min-w-0 flex-col items-center" style={{ animationDelay: `${place * 80}ms`, animationFillMode: "backwards" }}>
                    <span className="text-2xl">{medal}</span>
                    <Avatar user={e.user} size={place === 1 ? 72 : 56} className={cx("ring-4", ring)} />
                    <span className="mt-1.5 w-full truncate text-center text-sm font-black">{e.user.displayName.split(" ")[0]}</span>
                    <AuraNumber value={e.aura} colored compact className={cx("w-full text-center", place === 1 ? "text-lg" : "text-sm")} />
                    <div className={cx("mt-2 grid w-full place-items-center rounded-t-2xl bg-gradient-to-b from-ink-700 to-ink-900 text-2xl font-black text-ink-300", height)}>{place}</div>
                  </Link>
                );
              })}
            </div>

            <Card className="divide-y divide-white/5">
              {lb.data.map((e) => (
                <Link
                  key={e.user.id}
                  to={`/g/${group.id}/m/${e.user.id}`}
                  className={cx("flex items-center gap-3 px-4 py-3", e.user.id === me.id && "bg-aura-500/10")}
                >
                  <span className="w-6 text-center font-black text-ink-400 tabular-nums">{e.rank}</span>
                  <Avatar user={e.user} size={36} />
                  <div className="min-w-0 flex-1">
                    <p className="truncate font-bold">
                      {e.user.displayName} {e.user.id === me.id && <span className="text-xs text-ink-400">(tu)</span>}
                    </p>
                    <Trend e={e} />
                  </div>
                  <AuraNumber value={e.aura} colored className="max-w-[45%] text-right" />
                </Link>
              ))}
            </Card>
            <p className="text-center text-xs text-ink-400">Le frecce indicano la posizione rispetto a 7 giorni fa.</p>
          </>
        )}
      </main>
    </>
  );
}
