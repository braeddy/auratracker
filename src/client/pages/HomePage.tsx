import { Link } from "react-router";
import { useGroups } from "../api/groups";
import { AuraNumber } from "../components/AuraNumber";
import { PlusIcon } from "../components/icons";
import { Card, EmptyState, ErrorBox, Spinner, TopBar } from "../components/ui";
import { useCurrentUser } from "../lib/currentUser";

export function HomePage() {
  const me = useCurrentUser();
  const groups = useGroups();

  return (
    <>
      <TopBar title={`Ciao, ${me.displayName.split(" ")[0]} 👋`} subtitle="I tuoi gruppi" />
      <main className="px-safe space-y-3 py-4">
        <div className="grid grid-cols-2 gap-3">
          <Link to="/gruppi/nuovo" className="flex min-h-12 items-center justify-center gap-2 rounded-2xl bg-aura-500 font-bold text-white shadow-lg shadow-aura-500/25 active:scale-[0.97]">
            <PlusIcon className="size-5" /> Crea gruppo
          </Link>
          <Link to="/unisciti" className="flex min-h-12 items-center justify-center rounded-2xl bg-ink-800 font-bold ring-1 ring-ink-700 active:scale-[0.97]">
            Unisciti
          </Link>
        </div>

        {groups.isPending && (
          <div className="grid place-items-center py-10 text-aura-400">
            <Spinner />
          </div>
        )}
        {groups.isError && <ErrorBox error={groups.error} onRetry={() => void groups.refetch()} />}
        {groups.data?.length === 0 && (
          <EmptyState emoji="🫥" title="Ancora nessun gruppo">
            Crea un gruppo e invita i tuoi amici con il codice, oppure unisciti con il codice che ti hanno mandato.
          </EmptyState>
        )}

        <ul className="space-y-3">
          {groups.data?.map((g, i) => (
            <li key={g.id} className="animate-rise" style={{ animationDelay: `${i * 40}ms`, animationFillMode: "backwards" }}>
              <Link to={`/g/${g.id}`} className="block active:scale-[0.98] transition">
                <Card className="flex items-center gap-3 p-4">
                  <span className="grid size-14 shrink-0 place-items-center rounded-2xl bg-ink-800 text-3xl">{g.emoji}</span>
                  <div className="min-w-0 flex-1">
                    <h2 className="truncate font-black">{g.name}</h2>
                    <p className="text-xs text-ink-400">
                      {g.memberCount} {g.memberCount === 1 ? "membro" : "membri"}
                      {g.role === "admin" && " · admin"}
                    </p>
                    {g.pendingVotes > 0 && (
                      <span className="mt-1.5 inline-block rounded-full bg-gold-400/15 px-2 py-0.5 text-xs font-bold text-gold-400 ring-1 ring-gold-400/30">
                        {g.pendingVotes === 1 ? "1 votazione ti aspetta" : `${g.pendingVotes} votazioni ti aspettano`}
                      </span>
                    )}
                  </div>
                  <div className="max-w-[40%] text-right">
                    <AuraNumber value={g.myAura} colored className="text-xl" />
                    <p className="text-[10px] font-bold tracking-wider text-ink-400 uppercase">la tua aura</p>
                  </div>
                </Card>
              </Link>
            </li>
          ))}
        </ul>
      </main>
    </>
  );
}
